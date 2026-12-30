import { activityMaxAge, dashboardServices, type DashboardData, type Service } from "./types.ts";

type Listener = (data: Partial<DashboardData>, retry: boolean) => void;

const ttl = 60_000;
const data: Partial<DashboardData> = {};
const listeners = new Set<Listener>();
const pending = new Set<Service>();
let checkedAt = -Infinity;
let lastRetry = -Infinity;
let inFlight: Promise<void> | undefined;

function notify() {
	const retry = pending.size > 0 || dashboardServices.some((service) => data[service]?.status === "stale");
	for (const listener of listeners) listener(data, retry);
}

async function request(query: string) {
	const response = await fetch(`/api/dashboard?${query}`, { signal: AbortSignal.timeout(9000), cache: "no-store" });
	if (!response.ok) throw new Error("dashboard_unavailable");
	const snapshots = await response.json() as Partial<DashboardData>;
	const waiting = (response.headers.get("X-Dashboard-Pending") ?? "").split(",");
	const discard = (response.headers.get("X-Dashboard-Discard") ?? "").split(",");
	return { snapshots, waiting, discard };
}

function failed(service: Service) {
	const snapshot = data[service];
	Object.assign(data, { [service]: snapshot?.updatedAt && Date.now() - Date.parse(snapshot.updatedAt) < activityMaxAge[service]
		? { ...snapshot, status: "stale" }
		: { items: [], status: "unavailable", updatedAt: null } });
}

function apply(service: Service, result: Awaited<ReturnType<typeof request>>) {
	const discard = result.discard.includes(service);
	if (discard) delete data[service];
	if (result.waiting.includes(service)) {
		if (data[service]?.status === "unavailable") delete data[service];
		pending.add(service);
		return;
	}
	pending.delete(service);
	const snapshot = result.snapshots?.[service];
	if (snapshot && Array.isArray(snapshot.items) && (snapshot.status === "fresh" || snapshot.status === "stale")) {
		Object.assign(data, { [service]: snapshot });
	} else {
		failed(service);
	}
}

export function refreshDashboard(retry = false) {
	if (inFlight) return inFlight;
	const now = Date.now();
	if (retry ? now - lastRetry < ttl : now - checkedAt < ttl) return;
	if (retry) lastRetry = now;
	const retrying = dashboardServices.filter(service => data[service]?.status === "unavailable");
	for (const service of retrying) delete data[service];
	inFlight = (async () => {
		try {
			const result = await request("view=cache");
			for (const service of dashboardServices) apply(service, result);
			notify();
			await Promise.all([...pending].map(async (service) => {
				try {
					apply(service, await request(`service=${service}`));
					if (retry && pending.delete(service)) failed(service);
				} catch {
					pending.delete(service);
					failed(service);
				}
				notify();
			}));
		} catch {
			pending.clear();
			for (const service of dashboardServices) failed(service);
			notify();
		} finally {
			checkedAt = Date.now();
			inFlight = undefined;
		}
	})();
	if (retrying.length) notify();
	return inFlight;
}

export function watchDashboard(listener: Listener, signal: AbortSignal) {
	if (signal.aborted) return;
	for (const service of dashboardServices) {
		const updatedAt = data[service]?.updatedAt;
		if (updatedAt && Date.now() - Date.parse(updatedAt) >= activityMaxAge[service]) failed(service);
	}
	void refreshDashboard();
	listeners.add(listener);
	signal.addEventListener("abort", () => listeners.delete(listener), { once: true });
	listener(data, pending.size > 0 || dashboardServices.some((service) => data[service]?.status === "stale"));
}
