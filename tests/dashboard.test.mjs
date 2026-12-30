import assert from "node:assert/strict";
import { test } from "node:test";
import { readActivity } from "../src/lib/dashboard/server/cache.ts";
import { dashboardResponse } from "../src/lib/dashboard/server/dashboard.ts";
import { loadGitHub } from "../src/lib/dashboard/server/github.ts";
import { loadListenBrainz } from "../src/lib/dashboard/server/listenbrainz.ts";
import { UpstreamError } from "../src/lib/dashboard/server/upstream.ts";

const githubKey = "github:recent-commits";
const musicKey = "listenbrainz:recent-tracks";
const nintendoKey = "nintendo:recent-games";

function mockKV() {
	const entries = new Map();
	return {
		entries,
		async get(key, type) {
			const value = entries.get(key) ?? null;
			return typeof value === "string" && type === "json" ? JSON.parse(value) : value;
		},
		async put(key, value) { entries.set(key, value); },
		seed(key, items, age, scope) { entries.set(key, JSON.stringify({ items, updatedAt: Date.now() - age, refreshAfter: 0, scope })); },
	};
}

function lifetime() {
	const jobs = [];
	return { jobs, waitUntil: (job) => jobs.push(job), flush: () => Promise.all(jobs.splice(0)) };
}

test("a cold cache is populated; hits skip upstream; stale results return before a single refresh finishes", async () => {
	const kv = mockKV();
	const ctx = lifetime();
	let calls = 0;
	const key = "test-cache";
	const options = { key, enabled: true, cacheOnly: false, ttl: 600_000, maxAge: 1200_000,
		load: async () => { calls++; return ["original"]; } };
	const cold = await readActivity(kv, ctx, options);
	assert.equal(cold.snapshot.status, "fresh");
	assert.deepEqual((await readActivity(kv, ctx, options)).snapshot.items, ["original"]);
	assert.equal(calls, 1);
	kv.seed(key, ["original"], 700_000);
	const gate = Promise.withResolvers();
	const delayed = { ...options, load: () => { calls++; return gate.promise; } };
	const [first, second] = await Promise.all([readActivity(kv, ctx, delayed), readActivity(kv, ctx, delayed)]);
	assert.equal(first.snapshot.status, "stale");
	assert.deepEqual(second.snapshot.items, ["original"]);
	assert.equal(ctx.jobs.length, 1);
	assert.equal(calls, 2);
	gate.resolve(["updated"]);
	await ctx.flush();
	assert.deepEqual((await readActivity(kv, ctx, options)).snapshot.items, ["updated"]);
});

test("rate limits retain stale data and suppress retries, and aged records are withheld", async () => {
	const kv = mockKV();
	const ctx = lifetime();
	const key = "test-backoff";
	kv.seed(key, ["previous"], 700_000);
	let calls = 0;
	const until = Date.now() + 300_000;
	const options = { key, enabled: true, cacheOnly: false, ttl: 600_000, maxAge: 1200_000,
		load: async () => { calls++; throw new UpstreamError("http_error", until, 429); } };
	assert.equal((await readActivity(kv, ctx, options)).snapshot.status, "stale");
	await ctx.flush();
	assert.equal(await kv.get(`${key}:retry`, "json"), until);
	assert.deepEqual((await readActivity(kv, ctx, options)).snapshot.items, ["previous"]);
	assert.equal(calls, 1);
	kv.seed(key, ["previous"], 1300_000);
	assert.equal((await readActivity(kv, ctx, options)).snapshot.status, "unavailable");
});

const username = "Megane14916";
const event = (id, path, branch = "main", created = "2026-11-29T10:00:00Z", isPublic = true) => ({
	type: "PushEvent", public: isPublic, actor: { login: username }, repo: { id, name: path }, created_at: created,
	payload: { ref: `refs/heads/${branch}`, head: "f".repeat(40) },
});
const commit = (hex, date, login = username) => ({
	sha: hex.repeat(40), author: { login }, commit: { committer: { date }, message: `revision ${hex}\nprivate marker in body` },
});
const repository = (id, owner, name, visibility = "public") => ({
	id, owner: { login: owner }, name, visibility, private: visibility === "private", default_branch: "main",
});
const musicUsername = "Portfolio Listener";
const trackTime = "2026-11-30T12:00:00.000Z";
const releaseMbid = "f1418001-7f1e-46af-bfdb-95faeded8841";
const recordingMbid = "30d08f4c-d825-4ae1-b79c-44242cddd7c0";
const playback = () => ({
	listened_at: Date.parse(trackTime) / 1000,
	recording_msid: "a92955d0-1424-4f75-913b-c0826bddcecf",
	track_metadata: {
		track_name: "Track",
		artist_name: "Artist",
		release_name: "Album",
		additional_info: { origin_url: "https://music.youtube.com/watch?v=ZjrCNlMoeSo" },
		mbid_mapping: { recording_mbid: recordingMbid, caa_id: 32916450708, caa_release_mbid: releaseMbid },
	},
});
const history = (listens) => Response.json({ payload: { listens } });

test("GitHub groups branches by repository and checks public visibility and author attribution", async (t) => {
	const events = [event(1, `${username}/one`, "feature/special"), event(1, `${username}/one`, "main"),
		event(2, "External/two"), event(3, `${username}/private`), event(4, `${username}/internal`),
		event(5, `${username}/unknown`), event(6, `${username}/three`), event(7, `${username}/ignored`, "main", "2026-11-30T00:00:00Z", false)];
	t.mock.method(globalThis, "fetch", async (input, init) => {
		const url = new URL(input);
		assert.equal(url.hostname, "api.github.com");
		const auth = new Headers(init.headers).get("authorization");
		if (url.pathname.endsWith("/events/public")) {
			assert.equal(auth, "Bearer optional-events-token");
			return Response.json(events, { headers: { "X-Poll-Interval": "720" } });
		}
		assert.equal(auth, null, "repository and history checks are anonymous");
		const [,, owner, name, child] = url.pathname.split("/");
		const id = { one: 1, two: 2, private: 3, internal: 4, unknown: 5, three: 6 }[name];
		assert.ok(id, "ignored private events are never fetched");
		if (!child) {
			if (name === "unknown") return new Response(null, { status: 404 });
			return Response.json(repository(id, owner, name, ["private", "internal"].includes(name) ? name : "public"));
		}
		assert.ok(["one", "two", "three"].includes(name));
		assert.equal(url.searchParams.get("author"), username.toLowerCase());
		if (name === "one" && url.searchParams.get("sha") === "feature/special") return Response.json([
			commit("f", "2026-11-30T17:00:00Z", "Other"), commit("a", "2026-11-30T16:00:00Z"),
		]);
		if (name === "one") return Response.json([commit("b", "2026-11-29T12:00:00Z")]);
		if (name === "two") return Response.json([commit("c", "2026-11-30T15:00:00Z")]);
		return Response.json([commit("d", "2026-11-29T13:00:00Z")]);
	});
	let deferred;
	const items = await loadGitHub(username, "optional-events-token", [], (at) => { deferred = at; });
	assert.deepEqual(items.map(({ repository }) => repository), ["one", "two", "three"]);
	assert.equal(items[0].sha, "a".repeat(40));
	assert.equal(items[0].branch, "feature/special");
	assert.equal(items[0].message, "revision a");
	assert.equal(items[1].repositoryUrl, "https://github.com/External/two");
	assert.notEqual(items[1].commitUrl, items[1].repositoryUrl);
	assert.ok(deferred > Date.now() + 700_000);
});

test("revalidation removes a repository that became private even when Events is rate limited", async (t) => {
	const kv = mockKV();
	const ctx = lifetime();
	const stored = { repositoryId: 1, owner: username, repository: "became-private", message: "formerly public" };
	kv.seed(githubKey, [stored], 700_000, username.toLowerCase());
	kv.seed(nintendoKey, [], 0);
	t.mock.method(globalThis, "fetch", async (input) => new URL(input).pathname.endsWith("/events/public")
		? new Response(null, { status: 429, headers: { "Retry-After": "180" } })
		: new Response(null, { status: 404 }));
	const env = { ACTIVITY_KV: kv, GITHUB_USERNAME: username };
	assert.equal((await (await dashboardResponse(new Request("https://example.test/api/dashboard"), env, ctx)).json()).github.status, "stale");
	await ctx.flush();
	const later = await dashboardResponse(new Request("https://example.test/api/dashboard"), env, ctx);
	assert.equal(later.headers.get("X-Dashboard-Discard"), "github,music");
	assert.equal((await later.json()).github.status, "unavailable");
	assert.deepEqual((await kv.get(githubKey, "json")).items, []);
});

test("ListenBrainz reads three public listens and handles optional covers and links", async (t) => {
	const matched = playback();
	const minimal = { listened_at: matched.listened_at - 1, track_metadata: { track_name: "Unmatched", artist_name: "Artist" } };
	const unsafe = { ...playback(), track_metadata: {
		...matched.track_metadata,
		additional_info: { origin_url: "javascript:alert(1)", spotify_id: "https://open.spotify.com.other.test/" },
		mbid_mapping: { recording_mbid: recordingMbid, caa_release_mbid: "../bad", caa_id: 1 },
	} };
	let listens = [matched, minimal, unsafe, playback()];
	const fetchMock = t.mock.method(globalThis, "fetch", async (input, init) => {
		assert.equal(input, "https://api.listenbrainz.org/1/user/Portfolio%20Listener/listens?count=3");
		const headers = new Headers(init.headers);
		assert.equal(headers.has("Authorization"), false);
		assert.match(headers.get("User-Agent"), /my-portfolio-v2/);
		return history(listens);
	});
	const items = await loadListenBrainz(musicUsername);
	assert.equal(fetchMock.mock.callCount(), 1);
	assert.equal(items.length, 3);
	assert.deepEqual(items[0], {
		id: matched.recording_msid, title: "Track", artists: ["Artist"], album: "Album", playedAt: trackTime,
		trackUrl: matched.track_metadata.additional_info.origin_url,
		imageUrl: `https://coverartarchive.org/release/${releaseMbid}/32916450708-250.jpg`,
	});
	assert.equal(items[1].title, "Unmatched");
	assert.equal(items[1].imageUrl, null);
	assert.equal(items[1].trackUrl, null);
	assert.equal(items[2].imageUrl, null);
	assert.equal(items[2].trackUrl, `https://musicbrainz.org/recording/${recordingMbid}`);
	listens = [];
	assert.deepEqual(await loadListenBrainz(musicUsername), []);
	listens = [{ listened_at: 1e20 }];
	await assert.rejects(loadListenBrainz(musicUsername), { code: "invalid_listenbrainz_listen" });
});

test("the combined cache view returns ready data without waiting for the other service", async (t) => {
	const kv = mockKV();
	const ctx = lifetime();
	kv.seed(githubKey, [], 0, username.toLowerCase());
	kv.seed(nintendoKey, [], 0);
	const env = { ACTIVITY_KV: kv, GITHUB_USERNAME: username, LISTENBRAINZ_USERNAME: musicUsername };
	const gate = Promise.withResolvers();
	const fetchMock = t.mock.method(globalThis, "fetch", async (input) => {
		assert.equal(new URL(input).hostname, "api.listenbrainz.org");
		return gate.promise;
	});
	const request = (query) => new Request(`https://example.test/api/dashboard${query}`);
	const peek = await dashboardResponse(request("?view=cache"), env, ctx);
	assert.equal(peek.headers.get("X-Dashboard-Pending"), "music");
	assert.equal(peek.headers.get("X-Dashboard-Discard"), null);
	assert.deepEqual((await peek.json()).github.items, []);
	assert.equal((await dashboardResponse(request("?service=not-allowed"), env, ctx)).status, 400);
	assert.equal(fetchMock.mock.callCount(), 0);
	const pending = dashboardResponse(request("?service=music"), env, ctx);
	gate.resolve(history([playback()]));
	const snapshot = await (await pending).json();
	assert.deepEqual(Object.keys(snapshot), ["music"]);
	assert.equal(snapshot.music.items[0].title, "Track");
	await dashboardResponse(request("?service=music"), env, ctx);
	assert.equal(fetchMock.mock.callCount(), 1);
});

test("a ListenBrainz failure keeps its previous snapshot only for the configured account", async (t) => {
	const kv = mockKV();
	const ctx = lifetime();
	kv.seed(githubKey, [], 0, username.toLowerCase());
	kv.seed(nintendoKey, [], 0);
	kv.seed(musicKey, [{ title: "Previous audio" }], 360_000, musicUsername);
	t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
	const env = { ACTIVITY_KV: kv, GITHUB_USERNAME: username, LISTENBRAINZ_USERNAME: musicUsername };
	const response = await dashboardResponse(new Request("https://example.test/api/dashboard"), env, ctx);
	const result = await response.json();
	assert.equal(result.github.status, "fresh");
	assert.equal(result.music.status, "stale");
	assert.equal(result.music.items[0].title, "Previous audio");
	await ctx.flush();
	assert.equal((await kv.get(musicKey, "json")).items[0].title, "Previous audio");
	const changedAccount = { ...env, LISTENBRAINZ_USERNAME: "Another Listener" };
	const peek = await dashboardResponse(new Request("https://example.test/api/dashboard?view=cache"), changedAccount, ctx);
	assert.equal(peek.headers.get("X-Dashboard-Pending"), "music");
	assert.equal(peek.headers.get("X-Dashboard-Discard"), "music");
	assert.equal((await peek.json()).music.status, "unavailable");
});

test("Nintendo uses the bound Worker when available", async () => {
	const env = {
		ACTIVITY_KV: mockKV(), GITHUB_USERNAME: username,
		NINTENDO: {
			async fetch(url) {
				assert.equal(this, env.NINTENDO);
				assert.equal(new URL(url).pathname, "/api/recent-games");
				return Response.json({ items: [] });
			},
		},
	};
	const request = new Request("https://example.test/api/dashboard?service=nintendo");
	const result = await dashboardResponse(request, env, lifetime());
	assert.equal((await result.json()).nintendo.status, "fresh");
});

test("Nintendo history uses the public endpoint, resolves covers, and keeps missing covers optional", async (t) => {
	const kv = mockKV();
	const ctx = lifetime();
	const date = "2026-12-02T03:00:00.000Z";
	const origin = "https://nintendo-github-presence.yoanz.workers.dev";
	const cover = "/api/games/0100000000000000/image";
	let games = [
		{ titleId: "0100000000000000", title: "First game", totalPlayTimeMinutes: 125, lastObservedAt: date, imageUrl: cover },
		{ titleId: "0100000000000001", title: "Second game", totalPlayTimeMinutes: null, lastObservedAt: date, imageUrl: null },
		{ titleId: "0100000000000002", title: "Third game", totalPlayTimeMinutes: 0, lastObservedAt: date, imageUrl: "//other.example/cover.png" },
	];
	const upstream = t.mock.method(globalThis, "fetch", async (input, init) => {
		assert.equal(input, `${origin}/api/recent-games?limit=3`);
		assert.equal(new Headers(init.headers).has("Authorization"), false);
		return Response.json({ items: games });
	});
	const env = { ACTIVITY_KV: kv, GITHUB_USERNAME: username };
	const req = new Request("https://example.test/api/dashboard?service=nintendo");
	const result = await (await dashboardResponse(req, env, ctx)).json();
	assert.deepEqual(Object.keys(result), ["nintendo"]);
	assert.equal(result.nintendo.status, "fresh");
	assert.deepEqual(result.nintendo.items.map(({ imageUrl }) => imageUrl), [`${origin}${cover}`, null, null]);
	assert.equal(result.nintendo.items[0].totalPlayTimeMinutes, 125);
	await dashboardResponse(req, env, ctx);
	assert.equal(upstream.mock.callCount(), 1);
	const stale = result.nintendo.items;
	kv.seed(nintendoKey, stale, 121_000);
	games = [];
	assert.equal((await (await dashboardResponse(req, env, ctx)).json()).nintendo.status, "stale");
	await ctx.flush();
	const empty = (await (await dashboardResponse(req, env, ctx)).json()).nintendo;
	assert.equal(empty.status, "fresh");
	assert.deepEqual(empty.items, []);
});

test("client shares a request across routes, drops old listeners, and reuses the 60-second cache", async (t) => {
	const { watchDashboard, refreshDashboard } = await import("../src/lib/dashboard/client.ts");
	let now = Date.now();
	t.mock.method(Date, "now", () => now);
	const gate = Promise.withResolvers();
	let reply = gate.promise;
	const upstream = t.mock.method(globalThis, "fetch", async () => reply);
	const previous = new AbortController();
	const current = new AbortController();
	const back = new AbortController();
	const oldUpdates = [];
	const newUpdates = [];
	watchDashboard((data) => oldUpdates.push(data.github?.status), previous.signal);
	const inFlight = refreshDashboard();
	previous.abort();
	watchDashboard((data) => newUpdates.push(data.github?.status), current.signal);
	assert.equal(upstream.mock.callCount(), 1);
	gate.resolve(Response.json({ github: { items: [], updatedAt: new Date().toISOString(), status: "fresh" },
		music: { items: [], updatedAt: null, status: "unavailable" } }));
	await inFlight;
	current.abort();
	watchDashboard((data) => newUpdates.push(data.github?.status), back.signal);
	back.abort();
	assert.equal(upstream.mock.callCount(), 1);
	assert.deepEqual(oldUpdates, [undefined]);
	assert.deepEqual(newUpdates, [undefined, "fresh", "fresh"]);

	const unavailable = { items: [], status: "unavailable", updatedAt: null };
	now += 61_000;
	reply = Promise.resolve(Response.json({ github: unavailable, music: unavailable }));
	const last = new AbortController();
	watchDashboard((data) => newUpdates.push(data.github?.status), last.signal);
	await refreshDashboard();
	assert.equal(newUpdates.at(-1), "stale");
	now += 61_000;
	reply = Promise.resolve(Response.json({ github: unavailable, music: unavailable }, { headers: { "X-Dashboard-Discard": "github" } }));
	await refreshDashboard();
	assert.equal(newUpdates.at(-1), "unavailable");
	now += 61_000;
	reply = Promise.resolve(Response.json({ github: unavailable }, { headers: {
		"X-Dashboard-Discard": "github", "X-Dashboard-Pending": "github",
	} }));
	const fresh = { items: [], updatedAt: new Date(now).toISOString(), status: "fresh" };
	upstream.mock.mockImplementationOnce(async () => Response.json({ github: fresh }), upstream.mock.callCount() + 1);
	const start = newUpdates.length;
	await refreshDashboard();
	assert.deepEqual(newUpdates.slice(start), [undefined, undefined, "fresh"]);
	last.abort();
});
