import { createAnimation, trackPointer } from "../../animation";
import type { BackgroundEffect } from "../../types";
import "./gradient.css";

export default function createGradientEffect(): BackgroundEffect {
	const events = new AbortController();
	const layers = ["sky", "mint", "iris"].map((color) => {
		const layer = document.createElement("div");
		layer.className = "mesh-gradient-layer mesh-gradient-" + color;
		return layer;
	});
	let pointer = { x: 0, y: 0 };
	let x = 0;
	let y = 0;
	let drift = 0;

	const animation = createAnimation((seconds) => {
		x += (pointer.x - x) * 0.07;
		y += (pointer.y - y) * 0.07;
		for (const [index, layer] of layers.entries()) {
			const phase = seconds * 0.19 + index * 2.1;
			const offsetX = (Math.cos(phase) + x * 0.85) * drift;
			const offsetY = (Math.sin(phase * 1.2) + y * 0.75) * drift;
			layer.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${1 + 0.1 * Math.sin(phase)})`;
			layer.style.opacity = String(0.78 + 0.17 * Math.sin(phase));
		}
	});

	return {
		mount(container) {
			pointer = trackPointer(events.signal);
			container.append(...layers);
		},
		resize(width, height) {
			drift = Math.min(width, height) * 0.11;
		},
		pause: animation.pause,
		resume: animation.resume,
		destroy() {
			animation.pause();
			events.abort();
			for (const layer of layers) layer.remove();
		},
	};
}
