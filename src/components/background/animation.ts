const frameInterval = 1000 / 30;

export function createAnimation(draw: (seconds: number) => void) {
	let frame: number | undefined;
	let previous: number | undefined;
	let seconds = 0;

	function tick(now: number) {
		frame = requestAnimationFrame(tick);
		previous ??= now - frameInterval;
		const elapsed = now - previous;
		if (elapsed < frameInterval - 1) return;

		seconds += Math.min(frameInterval * 2, elapsed) / 1000;
		previous = now;
		draw(seconds);
	}

	return {
		resume() {
			frame ??= requestAnimationFrame(tick);
		},
		pause() {
			if (frame !== undefined) cancelAnimationFrame(frame);
			frame = previous = undefined;
		},
	};
}

export function trackPointer(signal: AbortSignal) {
	const position = { x: 0, y: 0 };
	window.addEventListener("pointermove", (event) => {
		if (event.pointerType === "touch") return;
		position.x = (event.clientX / window.innerWidth - 0.5) * 2;
		position.y = (event.clientY / window.innerHeight - 0.5) * 2;
	}, { passive: true, signal });
	return position;
}

export function pixelRatio(width: number, height: number) {
	const maxScale = width < 640 ? 1.25 : 1.5;
	return Math.min(devicePixelRatio, maxScale, Math.sqrt(1_500_000 / (width * height)));
}
