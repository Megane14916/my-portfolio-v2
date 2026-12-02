export interface RecentCommit {
	repositoryId: number;
	repository: string;
	repositoryUrl: string;
	owner: string;
	sha: string;
	message: string;
	branch: string | null;
	committedAt: string;
	commitUrl: string;
}

export interface RecentTrack {
	id: string;
	title: string;
	artists: string[];
	album: string;
	imageUrl: string | null;
	spotifyUrl: string;
	playedAt: string;
}

export interface RecentGame {
	titleId: string;
	title: string;
	totalPlayTimeMinutes: number | null;
	lastObservedAt: string;
	imageUrl: string | null;
}

export interface ActivitySnapshot<T> {
	items: T[];
	updatedAt: string | null;
	status: "fresh" | "stale" | "unavailable";
}

export interface DashboardData {
	github: ActivitySnapshot<RecentCommit>;
	spotify: ActivitySnapshot<RecentTrack>;
	nintendo: ActivitySnapshot<RecentGame>;
}

export type Service = keyof DashboardData;
export const dashboardServices = ["github", "spotify", "nintendo"] as const;
export const activityMaxAge = { github: 30 * 60_000, spotify: 60 * 60_000, nintendo: 60 * 60_000 };
