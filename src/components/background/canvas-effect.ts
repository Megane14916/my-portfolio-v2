import { createAnimation, pixelRatio, trackPointer } from "./animation";
import { disposeResources } from "./cleanup";
import type { BackgroundEffect, BackgroundErrorHandler } from "./types";

interface Frame {
	context: CanvasRenderingContext2D;
	width: number;
	height: number;
	seconds: number;
	pointer: { x: number; y: number };
}

export function createCanvasEffect(
	draw: (frame: Frame) => void,
	onError: BackgroundErrorHandler,
	getPixelRatio = pixelRatio,
): BackgroundEffect {
	const canvas = document.createElement("canvas");
	const events = new AbortController();
	let state: Frame | undefined;
	const animation = createAnimation((seconds) => {
		if (!state) return;
		state.seconds = seconds;
		state.context.clearRect(0, 0, state.width, state.height);
		draw(state);
	}, onError);

	return {
		mount(container) {
			const context = canvas.getContext("2d");
			if (!context) return;
			state = { context, width: 0, height: 0, seconds: 0, pointer: trackPointer(events.signal) };
			container.append(canvas);
		},
		resize(width, height) {
			if (!state) return;
			const ratio = getPixelRatio(width, height);
			canvas.width = Math.round(width * ratio);
			canvas.height = Math.round(height * ratio);
			state.width = width;
			state.height = height;
			state.context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
			draw(state);
		},
		pause: animation.pause,
		resume() {
			if (state) animation.resume();
		},
		destroy() {
			state = undefined;
			disposeResources(
				animation.pause,
				() => events.abort(),
				() => { canvas.width = 0; },
				() => { canvas.height = 0; },
				() => canvas.remove(),
			);
		},
	};
}
