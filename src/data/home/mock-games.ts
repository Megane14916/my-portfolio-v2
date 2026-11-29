export interface MockRecentGame {
	title: string;
	playTime: string;
	image?: string;
}

export const mockGames: readonly MockRecentGame[] = [
	{ title: "スプラトゥーン3", playTime: "42時間" },
	{ title: "マリオカート8 デラックス", playTime: "18時間" },
	{ title: "ゼルダの伝説 ティアーズ オブ ザ キングダム", playTime: "36時間" },
];
