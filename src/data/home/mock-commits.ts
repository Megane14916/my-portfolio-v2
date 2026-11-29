export interface MockCommit {
	repository: string;
	message: string;
	time: string;
}

export const mockCommits: readonly MockCommit[] = [
	{ repository: "my-portfolio-v2", message: "トップページのカードを追加", time: "2026-11-28" },
	{ repository: "walk-city", message: "散歩コースの表示を改善", time: "2026-11-26" },
	{ repository: "life-timeline", message: "年表の日付フォーマットを整理", time: "2026-11-24" },
];
