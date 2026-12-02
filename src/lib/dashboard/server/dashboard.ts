import { activityMaxAge, dashboardServices, type DashboardData, type RecentCommit, type RecentGame, type RecentTrack, type Service } from "../types.ts";
import { readActivity, type ActivityKV, type Lifetime } from "./cache.ts";
import { loadGitHub } from "./github.ts";
import { loadNintendo } from "./nintendo.ts";
import { loadSpotify, spotifyScope } from "./spotify.ts";

export interface DashboardEnv {
	ACTIVITY_KV: ActivityKV;
	GITHUB_USERNAME: string;
	GITHUB_TOKEN?: string;
	SPOTIFY_CLIENT_ID?: string;
	SPOTIFY_CLIENT_SECRET?: string;
	SPOTIFY_REFRESH_TOKEN?: string;
}

const minute = 60_000;

export async function dashboardResponse(request: Request, env: DashboardEnv, lifetime: Lifetime) {
	const query = new URL(request.url).searchParams;
	const service = query.get("service");
	const cacheOnly = query.get("view") === "cache";
	const headers = new Headers({ "Cache-Control": "no-store" });
	if (service && !dashboardServices.some((key) => key === service)) {
		return Response.json({ error: "invalid_service" }, { status: 400, headers });
	}
	const kv = env.ACTIVITY_KV;
	const credentials = {
		clientId: env.SPOTIFY_CLIENT_ID?.trim() ?? "",
		clientSecret: env.SPOTIFY_CLIENT_SECRET?.trim() ?? "",
		refreshToken: env.SPOTIFY_REFRESH_TOKEN?.trim() ?? "",
	};
	const username = env.GITHUB_USERNAME?.trim();
	const spotifyEnabled = Object.values(credentials).every(Boolean);
	const readSpotify = async () => readActivity<RecentTrack>(kv, lifetime, {
		key: "spotify:recent-tracks", ttl: 5 * minute, maxAge: activityMaxAge.spotify,
		enabled: spotifyEnabled, cacheOnly, scope: spotifyEnabled ? await spotifyScope(credentials) : undefined,
		load: () => loadSpotify(kv, credentials),
	});
	const [github, spotify, nintendo] = await Promise.allSettled([
		service && service !== "github" ? undefined : readActivity<RecentCommit>(kv, lifetime, {
			key: "github:recent-commits", ttl: 10 * minute, maxAge: activityMaxAge.github,
			enabled: Boolean(username), cacheOnly, scope: username?.toLowerCase(),
			load: (previous, defer) => loadGitHub(username, env.GITHUB_TOKEN?.trim(), previous, defer),
		}),
		service && service !== "spotify" ? undefined : readSpotify(),
		service && service !== "nintendo" ? undefined : readActivity<RecentGame>(kv, lifetime, {
			key: "nintendo:recent-games", ttl: 2 * minute, maxAge: activityMaxAge.nintendo,
			enabled: true, cacheOnly,
			load: loadNintendo,
		}),
	]);
	const responses = { github, spotify, nintendo };
	const data: Partial<DashboardData> = {};
	const pending: Service[] = [];
	const discard: Service[] = [];
	for (const key of dashboardServices) {
		if (service && service !== key) continue;
		const result = responses[key];
		if (result.status === "rejected") console.warn("Dashboard cache unavailable", { service: key });
		const value = result.status === "fulfilled" ? result.value : undefined;
		if (value?.pending) pending.push(key);
		if (value?.discard) discard.push(key);
		Object.assign(data, { [key]: value?.snapshot ?? { items: [], updatedAt: null, status: "unavailable" } });
	}
	if (pending.length) headers.set("X-Dashboard-Pending", pending.join(","));
	if (discard.length) headers.set("X-Dashboard-Discard", discard.join(","));
	return Response.json(data, { headers });
}
