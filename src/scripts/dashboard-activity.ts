import { refreshDashboard, watchDashboard } from "../lib/dashboard/client";
import { dashboardServices, type ActivitySnapshot, type RecentCommit, type RecentGame, type RecentTrack } from "../lib/dashboard/types";
import { onPageLoad } from "./page-lifecycle";

const dateFormat = new Intl.DateTimeFormat("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tokyo" });

function text(row: ParentNode, field: string, value: string) {
	const element = row.querySelector<HTMLElement>(`[data-${field}]`);
	if (!element) return;
	element.textContent = value;
	element.title = value;
}

function link(row: ParentNode, field: string, value: string, host: string) {
	try {
		const url = new URL(value);
		if (url.protocol === "https:" && url.host === host && !url.username && !url.password) {
			row.querySelector(`[data-${field}]`)?.setAttribute("href", url.href);
		}
	} catch {
		// Invalid URLs leave the link without a destination.
	}
}

function time(row: ParentNode, value: string) {
	const element = row.querySelector("time");
	const instant = Date.parse(value);
	if (!element || !Number.isFinite(instant)) return;
	element.dateTime = value;
	element.textContent = dateFormat.format(instant);
}

function commitRow(row: DocumentFragment, item: RecentCommit) {
	text(row, "repository", `${item.owner}/${item.repository}`);
	text(row, "message", item.message);
	text(row, "revision", [item.sha.slice(0, 7), item.branch].filter(Boolean).join(" · "));
	row.querySelector("[data-revision]")?.setAttribute("title", [item.sha, item.branch].filter(Boolean).join(" · "));
	link(row, "repository", item.repositoryUrl, "github.com");
	link(row, "message", item.commitUrl, "github.com");
	time(row, item.committedAt);
}

function trackRow(row: DocumentFragment, item: RecentTrack) {
	text(row, "title", item.title);
	text(row, "artists", item.artists.join(", "));
	text(row, "album", item.album);
	if (item.trackUrl) row.querySelector("[data-track-link]")?.setAttribute("href", item.trackUrl);
	time(row, item.playedAt);
	const image = row.querySelector("img");
	if (image && item.imageUrl) {
		image.addEventListener("error", () => { image.hidden = true; }, { once: true });
		image.src = item.imageUrl;
		image.hidden = false;
	}
}

function gameRow(row: DocumentFragment, item: RecentGame) {
	text(row, "game-title", item.title);
	const minutes = item.totalPlayTimeMinutes;
	const playTime = minutes === null ? "プレイ時間不明" : minutes < 60 ? `${minutes}分` :
		`${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ""}`;
	text(row, "game-time", playTime);
	const cover = row.querySelector<HTMLImageElement>("[data-game-cover]");
	if (cover && item.imageUrl) {
		cover.addEventListener("error", () => { cover.hidden = true; }, { once: true });
		cover.src = item.imageUrl;
		cover.hidden = false;
	}
}

function card<T>(root: HTMLElement, drawRow: (row: DocumentFragment, item: T) => void) {
	const template = root.querySelector<HTMLTemplateElement>("template[data-activity-row]");
	const list = root.querySelector<HTMLElement>("[data-activity-items]");
	const skeleton = root.querySelector<HTMLElement>("[data-activity-skeleton]");
	const status = root.querySelector("[data-activity-status]");
	const loadingLabel = status?.firstElementChild;
	let rendered: ActivitySnapshot<T> | undefined;
	return (snapshot: ActivitySnapshot<T> | undefined) => {
		if (rendered === snapshot || !template || !list || !skeleton || !status) return;
		if (!snapshot) {
			root.setAttribute("aria-busy", "true");
			if (loadingLabel) status.replaceChildren(loadingLabel);
			list.replaceChildren();
			list.hidden = true;
			skeleton.hidden = false;
			rendered = undefined;
			return;
		}
		const rows = document.createDocumentFragment();
		for (const item of snapshot.items.slice(0, 3)) {
			const row = document.importNode(template.content, true);
			drawRow(row, item);
			rows.append(row);
		}
		list.replaceChildren(rows);
		list.hidden = snapshot.items.length === 0;
		skeleton.hidden = true;
		root.removeAttribute("aria-busy");
		if (snapshot.status === "unavailable") status.textContent = "現在取得できません";
		else status.textContent = snapshot.items.length ? "" : "最近の記録はありません";
		rendered = snapshot;
	};
}

onPageLoad((signal) => {
	const github = document.querySelector<HTMLElement>('[data-activity="github"]');
	const music = document.querySelector<HTMLElement>('[data-activity="music"]');
	const nintendo = document.querySelector<HTMLElement>('[data-activity="nintendo"]');
	if (!github || !music || !nintendo) return;
	const updateGithub = card(github, commitRow);
	const updateMusic = card(music, trackRow);
	const updateNintendo = card(nintendo, gameRow);
	let retryId: ReturnType<typeof setTimeout> | undefined;
	signal.addEventListener("abort", () => clearTimeout(retryId), { once: true });
	watchDashboard((data, retry) => {
		updateGithub(data.github);
		updateMusic(data.music);
		updateNintendo(data.nintendo);
		if (retry && retryId === undefined) {
			retryId = setTimeout(async () => {
				await refreshDashboard();
				if (!signal.aborted && dashboardServices.some((service) => data[service]?.status !== "fresh")) void refreshDashboard(true);
			}, 8_000);
		}
	}, signal);
});
