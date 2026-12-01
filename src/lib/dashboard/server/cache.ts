import type { KVNamespace } from "@cloudflare/workers-types/index.ts";
import type { ActivitySnapshot } from "../types.ts";
import { UpstreamError } from "./upstream.ts";

export type ActivityKV = Pick<KVNamespace, "get" | "put">;
export type Lifetime = { waitUntil(promise: Promise<unknown>): void };

interface Stored<T> {
	items: T[];
	updatedAt: number;
	refreshAfter: number;
	scope?: string;
	failed?: boolean;
}

export class ActivityRefreshError extends Error {
	readonly reason: unknown;
	readonly verifiedPrevious: readonly unknown[];

	constructor(reason: unknown, verifiedPrevious: readonly unknown[]) {
		super("partial_refresh");
		this.reason = reason;
		this.verifiedPrevious = verifiedPrevious;
	}
}

interface Options<T> {
	key: string;
	ttl: number;
	maxAge: number;
	enabled: boolean;
	cacheOnly: boolean;
	scope?: string;
	load(previous: T[], deferRefreshUntil: (time: number) => void): Promise<T[]>;
}

const updating = new Set<string>();
const retryByKey = new Map<string, number>();
const retryDelay = 90_000;
const maxRetryDelay = 7 * 86400_000;

const unavailable = { items: [], updatedAt: null, status: "unavailable" } as const;

export async function readActivity<T>(kv: ActivityKV, lifetime: Lifetime, options: Options<T>): Promise<{
	snapshot: ActivitySnapshot<T>;
	pending: boolean;
	discard?: boolean;
}> {
	const { key, ttl, maxAge, enabled, cacheOnly, scope, load } = options;
	if (!enabled) return { snapshot: { ...unavailable, items: [] }, pending: false, discard: true };

	const now = Date.now();
	const cached = await kv.get<Stored<T>>(key, "json").catch(() => null);
	const valid = cached && cached.scope === scope && Array.isArray(cached.items) && Number.isFinite(cached.updatedAt) ? cached : null;
	const held = valid && now - valid.updatedAt < maxAge && (!valid.failed || valid.items.length) ? valid : null;
	let discard = Boolean(cached && !held);
	const snapshot: ActivitySnapshot<T> = held
		? { items: held.items, updatedAt: new Date(held.updatedAt).toISOString(), status: "stale" }
		: { ...unavailable, items: [] };
	if (held && !held.failed && now - held.updatedAt < ttl) {
		return { snapshot: { ...snapshot, status: "fresh" }, pending: false };
	}

	const retryKey = scope ? `${key}:retry:${scope}` : `${key}:retry`;
	const retryAt = Math.max(valid?.refreshAfter ?? 0, retryByKey.get(retryKey) ?? 0,
		await kv.get<number>(retryKey, "json").catch(() => null) ?? 0);
	if (retryAt > now || updating.has(retryKey)) return { snapshot, pending: !held && retryAt <= now, discard };
	if (!held && cacheOnly) return { snapshot, pending: true, discard };

	async function refresh() {
		updating.add(retryKey);
		let refreshAfter = 0;
		try {
			const items = await load(valid?.items ?? [], (time) => { refreshAfter = Math.max(time, refreshAfter); });
			const updatedAt = Date.now();
			await kv.put(key, JSON.stringify({ items, updatedAt, refreshAfter, scope } satisfies Stored<T>)).catch(() => {
				console.warn("Dashboard cache write failed", { key });
			});
			retryByKey.delete(retryKey);
			return { items, updatedAt: new Date(updatedAt).toISOString(), status: "fresh" } as const;
		} catch (failure) {
			const reason = failure instanceof ActivityRefreshError ? failure.reason : failure;
			const now = Date.now();
			const retryAt = Math.min(now + maxRetryDelay,
				Math.max(now + retryDelay, refreshAfter, reason instanceof UpstreamError ? reason.retryAt : 0));
			retryByKey.set(retryKey, retryAt);
			console.warn("Dashboard refresh failed", {
				key, code: reason instanceof UpstreamError ? reason.code : "storage_or_payload",
				status: reason instanceof UpstreamError ? reason.status : undefined,
			});
			const writes = [kv.put(retryKey, JSON.stringify(retryAt), { expirationTtl: Math.ceil((retryAt - now) / 1000) })];
			if (failure instanceof ActivityRefreshError) {
				const safe = (valid?.items ?? []).filter((item) => failure.verifiedPrevious.includes(item));
				if (valid) writes.push(kv.put(key, JSON.stringify({ ...valid, items: safe, refreshAfter: retryAt, failed: true })));
				discard = !held || !safe.length;
				await Promise.allSettled(writes);
				return held && safe.length ? { ...snapshot, items: safe } : { ...unavailable, items: [] };
			}
			await Promise.allSettled(writes);
			return snapshot;
		} finally {
			updating.delete(retryKey);
		}
	}

	if (held) {
		lifetime.waitUntil(refresh());
		return { snapshot, pending: false };
	}
	const refreshed = await refresh();
	return { snapshot: refreshed, pending: false, discard: discard && refreshed.status === "unavailable" };
}
