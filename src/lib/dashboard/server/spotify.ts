import type { RecentTrack } from "../types.ts";
import { ActivityRefreshError, type ActivityKV } from "./cache.ts";
import { requestJson, UpstreamError } from "./upstream.ts";

export interface SpotifyCredentials {
	clientId: string;
	clientSecret: string;
	refreshToken: string;
}

interface TokenState {
	refreshToken: string;
	accessToken: string;
	expiresAt: number;
}

interface TokenReply {
	access_token?: string;
	expires_in?: number;
	refresh_token?: string;
}

interface Playback {
	played_at?: string;
	track?: {
		id?: string;
		name?: string;
		artists?: { name?: string }[];
		album?: { name?: string; images?: { url?: string; width?: number }[] };
	};
}

const tokenUrl = "https://accounts.spotify.com/api/token";
const historyUrl = "https://api.spotify.com/v1/me/player/recently-played?limit=3";
const encoder = new TextEncoder();
const credentialTtl = 186 * 86400;
let memory: { id: string; state: TokenState; persisted: boolean } | undefined;

function toBase64(value: Uint8Array) {
	return btoa(String.fromCharCode(...value));
}

function fromBase64(value: string) {
	return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function fingerprint(value: string) {
	const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function spotifyScope(credentials: SpotifyCredentials) {
	return fingerprint(`portfolio:spotify:identity\0${credentials.clientId}\0${credentials.clientSecret}\0${credentials.refreshToken}`);
}

async function tokenStore(kv: ActivityKV, credentials: SpotifyCredentials) {
	const id = await spotifyScope(credentials);
	const rawKey = await crypto.subtle.digest("SHA-256", encoder.encode(`portfolio:spotify:encryption\0${credentials.clientSecret}\0${credentials.refreshToken}`));
	const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
	const storageKey = `spotify:credentials:${id}`;
	return {
		id,
		async read() {
			const encrypted = await kv.get<{ iv: string; ciphertext: string }>(storageKey, "json");
			if (!encrypted) return undefined;
			const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(encrypted.iv) }, key, fromBase64(encrypted.ciphertext));
			return JSON.parse(new TextDecoder().decode(plain)) as TokenState;
		},
		async write(state: TokenState) {
			const iv = crypto.getRandomValues(new Uint8Array(12));
			const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(state)));
			await kv.put(storageKey, JSON.stringify({ iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) }),
				{ expirationTtl: credentialTtl });
		},
	};
}

const authorizationRequired = () => new UpstreamError("spotify_reauthorization_required", Date.now() + 3600_000);

async function accessToken(kv: ActivityKV, credentials: SpotifyCredentials, signal: AbortSignal, rejectedToken?: string) {
	const store = await tokenStore(kv, credentials);
	async function remember(state: TokenState) {
		memory = { id: store.id, state, persisted: false };
		await store.write(state);
		memory = { id: store.id, state, persisted: true };
	}

	if (memory?.id === store.id && !memory.persisted) await remember(memory.state);
	const usable = (state: TokenState) => state.accessToken !== rejectedToken && state.expiresAt > Date.now() + 60_000;
	if (memory?.id === store.id && usable(memory.state)) return memory.state.accessToken;

	const saved = await store.read();
	if (saved && usable(saved)) {
		memory = { id: store.id, state: saved, persisted: true };
		return saved.accessToken;
	}
	const refreshToken = saved?.refreshToken ?? credentials.refreshToken;
	const revokedKey = `spotify:revoked:${await fingerprint(`${store.id}\0${refreshToken}`)}`;
	if (await kv.get(revokedKey) !== null) throw authorizationRequired();

	let result: TokenReply;
	try {
		result = await requestJson<TokenReply>(tokenUrl, {
			method: "POST", signal,
			headers: {
				Authorization: `Basic ${btoa(`${credentials.clientId}:${credentials.clientSecret}`)}`,
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
		});
	} catch (error) {
		if (!(error instanceof UpstreamError) || error.code !== "invalid_grant") throw error;
		// A refresh on another isolate can rotate the token before its KV write is visible here.
		const latest = await store.read();
		if (latest && latest.refreshToken !== refreshToken && usable(latest)) return latest.accessToken;
		if (memory?.id === store.id) memory = undefined;
		await kv.put(revokedKey, "1", { expirationTtl: credentialTtl }).catch(() => {});
		throw authorizationRequired();
	}
	if (typeof result?.access_token !== "string" || !result.access_token || typeof result.expires_in !== "number" ||
		!Number.isFinite(result.expires_in) || result.expires_in <= 0) throw new UpstreamError("invalid_spotify_token");
	const next = {
		refreshToken: typeof result.refresh_token === "string" && result.refresh_token ? result.refresh_token : refreshToken,
		accessToken: result.access_token,
		expiresAt: Date.now() + result.expires_in * 1000,
	};
	await remember(next);
	return next.accessToken;
}

function artwork(url: string | undefined) {
	return url && /^https:\/\/(?:i|image-cdn-[a-z0-9-]+)\.scdn\.co\/[a-z0-9/_-]+$/i.test(url) ? url : null;
}

function trackItem({ track, played_at }: Playback): RecentTrack | undefined {
	if (!track?.id || !/^[a-zA-Z0-9]{22}$/.test(track.id) || typeof track.name !== "string" ||
		typeof track.album?.name !== "string" || !Number.isFinite(Date.parse(played_at ?? ""))) return;
	const artists = track.artists?.flatMap(({ name }) => typeof name === "string" ? [name] : []) ?? [];
	const images = [...(track.album.images ?? [])].sort((a, b) => Math.abs((a.width ?? 0) - 128) - Math.abs((b.width ?? 0) - 128));
	return {
		id: track.id, title: track.name, artists, album: track.album.name,
		imageUrl: images.map(({ url }) => artwork(url)).find((url) => url !== null) ?? null,
		spotifyUrl: `https://open.spotify.com/track/${track.id}`,
		playedAt: new Date(Date.parse(played_at!)).toISOString(),
	};
}

export async function loadSpotify(kv: ActivityKV, credentials: SpotifyCredentials): Promise<RecentTrack[]> {
	const signal = AbortSignal.timeout(7000);
	const history = (token: string) => requestJson<{ items?: Playback[] }>(historyUrl, {
		signal, headers: { Authorization: `Bearer ${token}` },
	});
	try {
		const token = await accessToken(kv, credentials, signal);
		const response = await history(token).catch(async (error) => {
			if (!(error instanceof UpstreamError) || error.status !== 401) throw error;
			return history(await accessToken(kv, credentials, signal, token));
		});
		if (!Array.isArray(response?.items)) throw new UpstreamError("invalid_spotify_history");
		return response.items.flatMap((item) => {
			const track = trackItem(item);
			return track ? [track] : [];
		}).sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)).slice(0, 3);
	} catch (error) {
		if (error instanceof UpstreamError && error.code === "spotify_reauthorization_required") {
			throw new ActivityRefreshError(error, []);
		}
		throw error;
	}
}
