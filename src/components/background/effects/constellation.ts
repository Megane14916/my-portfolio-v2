import { createAnimation } from "../animation";
import type { BackgroundEffect, BackgroundErrorHandler } from "../types";
import { scene, type Figure } from "./flow";
import { cellsPerRadius, createFrames, frameIndex } from "./frames";
import { createRenderer } from "./glyphs";

function createTile(figure: Figure, renderers: Map<string, ReturnType<typeof createRenderer>>) {
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not create the ASCII canvas.");
	const { form, radius, rate } = figure;
	let width = radius * 2;
	let height = width;
	let renderer;
	if (form === "plus") {
		canvas.width = canvas.height = width;
		context.fillStyle = "#2457ff";
		context.fillRect(0, radius - 1, width, 2);
		context.fillRect(radius - 1, 0, 2, height);
	} else {
		const cells = cellsPerRadius(form);
		const key = `${radius}:${cells}`;
		renderer = renderers.get(key);
		if (!renderer) {
			renderer = createRenderer(radius, cells);
			renderers.set(key, renderer);
		}
		width = renderer.width;
		height = renderer.height;
		canvas.width = renderer.image.width;
		canvas.height = renderer.image.height;
	}
	canvas.className = "ascii-shape";
	canvas.style.setProperty("--ascii-scroll-rate", String(rate));
	canvas.style.width = `${width}px`;
	canvas.style.height = `${height}px`;
	canvas.style.zIndex = String(Math.round(rate * 100));
	return { canvas, context, width, height, rate, renderer, lastFrame: -1 };
}

export default function constellation(onError: BackgroundErrorHandler): BackgroundEffect {
	const events = new AbortController();
	let host: HTMLElement;
	const tiles = new Map<string, ReturnType<typeof createTile>>();
	const renderers = new Map<string, ReturnType<typeof createRenderer>>();
	const getFrame = createFrames();
	let width = 0;
	let height = 0;
	let running = false;
	let elapsed = 0;
	const nativeScroll = CSS.supports("animation-timeline", "scroll(root block)") &&
		CSS.supports("animation-range", "0px 1px");

	function measureScroll() {
		const root = document.documentElement;
		const distance = Math.max(0, root.scrollHeight - root.clientHeight);
		host.parentElement?.style.setProperty("--ascii-scroll-distance", `${distance}px`);
	}

	const observer = nativeScroll ? new ResizeObserver(measureScroll) : undefined;

	// Keep the scroll handler independent from mesh projection and glyph rendering.
	function fallbackScroll() {
		const scroll = Math.max(0, window.scrollY);
		host.parentElement?.style.setProperty("--dot-offset", `${-(scroll * 0.1 % 24)}px`);
		for (const tile of tiles.values()) tile.canvas.style.translate = `0 ${-scroll * tile.rate}px`;
	}

	// Reuse the current glyph frames for the part outside the reveal circle.
	// A second simulation would start at a different position and phase.
	let previous: CanvasRenderingContext2D | null = null;
	const reveal = new MutationObserver(() => {
		previous?.canvas.remove();
		previous = null;
		if (!document.documentElement.hasAttribute("data-theme-reveal")) return;
		const canvas = document.createElement("canvas");
		previous = canvas.getContext("2d");
		if (!previous) return;
		const source = host.querySelector("canvas");
		if (source) canvas.style.setProperty("--previous-filter", getComputedStyle(source).filter);
		canvas.className = "previous-constellation";
		canvas.classList.toggle("reading-field", host.classList.contains("reading-field"));
		host.after(canvas);
		paint();
	});

	function paint() {
		if (previous) {
			const { canvas } = previous;
			if (canvas.width !== width || canvas.height !== height) {
				canvas.width = width;
				canvas.height = height;
			}
			previous.clearRect(0, 0, width, height);
		}
		const scroll = Math.max(0, window.scrollY);
		const figures = scene(width, height, elapsed, scroll, Math.min(height * 0.3, 240));
		const active = new Set(figures.map(({ id }) => id));
		for (const [id, tile] of tiles) {
			if (active.has(id)) continue;
			tile.canvas.remove();
			tiles.delete(id);
		}

		for (const figure of figures) {
			const { id, x, y, opacity } = figure;
			let tile = tiles.get(id);
			if (!tile) {
				tile = createTile(figure, renderers);
				tiles.set(id, tile);
				host.append(tile.canvas);
				if (!nativeScroll) tile.canvas.style.translate = `0 ${-scroll * tile.rate}px`;
			}
			const { canvas, renderer } = tile;
			const visible = y + tile.height / 2 >= 0 && y - tile.height / 2 <= height;
			if (renderer && figure.form !== "plus" && (tile.lastFrame < 0 || visible)) {
				const index = frameIndex(elapsed, figure.phase);
				if (index !== tile.lastFrame) {
					renderer.draw(tile.context, getFrame(figure.form, index));
					tile.lastFrame = index;
				}
			}
			// CSS applies the vertical scroll offset separately from the time-driven path.
			const worldY = y + scroll * figure.rate;
			canvas.style.transform = `translate3d(${x - tile.width / 2}px, ${worldY - tile.height / 2}px, 0)`;
			canvas.style.opacity = String(opacity);
			if (previous && visible) {
				previous.globalAlpha = opacity;
				previous.drawImage(canvas, x - tile.width / 2, y - tile.height / 2, tile.width, tile.height);
			}
		}
	}

	const animation = createAnimation((seconds) => {
		elapsed = seconds;
		paint();
	}, onError);

	function layout() {
		host.classList.toggle("reading-field", !document.querySelector(".home-main"));
		observer?.disconnect();
		observer?.observe(document.body);
		if (nativeScroll) measureScroll();
		else fallbackScroll();
	}

	return {
		mount(container) {
			host = container;
			reveal.observe(document.documentElement, { attributeFilter: ["data-theme-reveal"] });
			host.classList.toggle("ascii-native-scroll", nativeScroll);
			if (!nativeScroll) window.addEventListener("scroll", () => {
				if (running) fallbackScroll();
			}, { passive: true, signal: events.signal });
			document.addEventListener("astro:after-swap", () => {
				try { layout(); } catch (error) { onError(error); }
			}, { signal: events.signal });
		},
		resize(nextWidth, nextHeight) {
			width = nextWidth;
			height = nextHeight;
			tiles.clear();
			renderers.clear();
			host.replaceChildren();
			layout();
		},
		pause() {
			running = false;
			animation.pause();
		},
		resume() {
			if (running) return;
			running = true;
			if (!nativeScroll) fallbackScroll();
			animation.resume();
		},
		destroy() {
			animation.pause();
			events.abort();
			reveal.disconnect();
			previous?.canvas.remove();
			previous = null;
			observer?.disconnect();
			host.parentElement?.style.removeProperty("--ascii-scroll-distance");
			host.parentElement?.style.removeProperty("--dot-offset");
			tiles.clear();
			renderers.clear();
			host.replaceChildren();
		},
	};
}
