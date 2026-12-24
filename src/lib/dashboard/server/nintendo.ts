import type { RecentGame } from "../types.ts";
import { requestJson, UpstreamError } from "./upstream.ts";

const origin = "https://nintendo-github-presence.yoanz.workers.dev";
const limit = 3;

function normalizeGame(value: unknown): RecentGame {
	if (!value || typeof value !== "object") throw new UpstreamError("invalid_nintendo_game");
	const { titleId, title, totalPlayTimeMinutes, lastObservedAt, imageUrl } = value as Record<string, unknown>;
	if (typeof titleId !== "string" || !/^[a-f0-9]{16}$/.test(titleId) ||
		typeof title !== "string" || !title.trim() ||
		typeof lastObservedAt !== "string" || !Number.isFinite(Date.parse(lastObservedAt)) ||
		!(totalPlayTimeMinutes === null || (typeof totalPlayTimeMinutes === "number" &&
			Number.isSafeInteger(totalPlayTimeMinutes) && totalPlayTimeMinutes >= 0))) {
		throw new UpstreamError("invalid_nintendo_game");
	}
	const cover = `/api/games/${titleId}/image`;
	return {
		titleId, title: title.trim(), totalPlayTimeMinutes, lastObservedAt,
		imageUrl: imageUrl === cover ? origin + cover : null,
	};
}

export async function loadNintendo(service?: { fetch: typeof fetch }): Promise<RecentGame[]> {
	const data = await requestJson<{ items?: unknown }>(`${origin}/api/recent-games?limit=${limit}`, {
		transport: service?.fetch.bind(service),
	});
	if (!Array.isArray(data?.items)) throw new UpstreamError("invalid_nintendo_history");
	return data.items.slice(0, limit).map(normalizeGame);
}
