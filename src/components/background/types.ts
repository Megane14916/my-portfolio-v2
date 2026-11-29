export interface BackgroundEffect {
	mount(container: HTMLElement): void | Promise<void>;
	resize(width: number, height: number): void;
	pause(): void;
	resume(): void;
	destroy(): void;
}

export type BackgroundLoader = () => Promise<{ default: () => BackgroundEffect }>;
