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

export interface ActivitySnapshot<T> {
	items: T[];
	updatedAt: string | null;
	status: "fresh" | "stale" | "unavailable";
}

export interface DashboardData {
	github: ActivitySnapshot<RecentCommit>;
	spotify: ActivitySnapshot<RecentTrack>;
}

export type Service = keyof DashboardData;
export const dashboardServices = ["github", "spotify"] as const;
export const activityMaxAge = { github: 30 * 60_000, spotify: 60 * 60_000 };
