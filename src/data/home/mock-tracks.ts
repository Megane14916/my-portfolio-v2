export interface MockTrack {
	title: string;
	artist: string;
	playedAt: string;
}

export const mockTracks: readonly MockTrack[] = [
	{ title: "Feather", artist: "Nujabes", playedAt: "2026-11-28" },
	{ title: "グッドバイ", artist: "toe", playedAt: "2026-11-27" },
	{ title: "Awake", artist: "Tycho", playedAt: "2026-11-27" },
];
