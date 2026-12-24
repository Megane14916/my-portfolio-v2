import type { RecentTrack } from "../types.ts";
import { requestJson, UpstreamError } from "./upstream.ts";

interface Listen {
	listened_at?: number;
	recording_msid?: string;
	track_metadata?: {
		track_name?: string;
		artist_name?: string;
		release_name?: string;
		additional_info?: { origin_url?: string; spotify_id?: string };
		mbid_mapping?: { recording_mbid?: string; caa_id?: number; caa_release_mbid?: string };
	};
}

const limit = 3;
const mbidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const playerHosts = new Set(["open.spotify.com", "www.youtube.com", "music.youtube.com", "youtu.be"]);

function playerUrl(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const url = URL.parse(value);
	if (!url || !playerHosts.has(url.host) || url.username || url.password) return null;
	if (url.protocol === "http:" && url.host === "open.spotify.com") url.protocol = "https:";
	return url.protocol === "https:" ? url.href : null;
}

function normalizeListen(listen: Listen): RecentTrack {
	const metadata = listen?.track_metadata;
	const title = typeof metadata?.track_name === "string" ? metadata.track_name.trim() : "";
	const artist = typeof metadata?.artist_name === "string" ? metadata.artist_name.trim() : "";
	const timestamp = listen?.listened_at;
	const playedAt = new Date(typeof timestamp === "number" && Number.isSafeInteger(timestamp) ? timestamp * 1000 : NaN);
	if (!title || !artist || !Number.isFinite(playedAt.getTime())) throw new UpstreamError("invalid_listenbrainz_listen");

	const { recording_mbid: recording, caa_id: cover, caa_release_mbid: release } = metadata?.mbid_mapping ?? {};
	const imageUrl = typeof cover === "number" && Number.isSafeInteger(cover) && cover > 0 &&
		typeof release === "string" && mbidPattern.test(release)
		? `https://coverartarchive.org/release/${release}/${cover}-250.jpg` : null;
	const trackUrl = playerUrl(metadata?.additional_info?.origin_url) ?? playerUrl(metadata?.additional_info?.spotify_id) ??
		(typeof recording === "string" && mbidPattern.test(recording) ? `https://musicbrainz.org/recording/${recording}` : null);
	return {
		id: typeof listen.recording_msid === "string" ? listen.recording_msid : `${timestamp}:${artist}:${title}`,
		title,
		artists: [artist],
		album: typeof metadata?.release_name === "string" ? metadata.release_name.trim() : "",
		imageUrl,
		trackUrl,
		playedAt: playedAt.toISOString(),
	};
}

export async function loadListenBrainz(username: string): Promise<RecentTrack[]> {
	const url = `https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/listens?count=${limit}`;
	const data = await requestJson<{ payload?: { listens?: Listen[] } }>(url, {
		timeoutMs: 7000,
		headers: { "User-Agent": "my-portfolio-v2/1.0 (https://github.com/Megane14916)" },
	});
	if (!Array.isArray(data?.payload?.listens)) throw new UpstreamError("invalid_listenbrainz_history");
	return data.payload.listens.slice(0, limit).map(normalizeListen);
}
