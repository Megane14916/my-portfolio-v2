import { createAnimation } from "../../animation";
import { disposeResources } from "../../cleanup";
import type { BackgroundEffect, BackgroundErrorHandler } from "../../types";
import { drawAsciiShape, type Vector } from "./renderer";
import { createAsciiScene, maxParallax } from "./scene";

const desktopScale = 228;
const maxCanvasPixels = 6_000_000;
const maxTileResolution = 1024;

interface Tile {
	canvas: HTMLCanvasElement;
	context: CanvasRenderingContext2D;
	rate: number;
}

function releaseTile({ canvas }: Tile) {
	canvas.width = 0;
	canvas.height = 0;
	canvas.remove();
}

export default function createAsciiEffect(onError: BackgroundErrorHandler): BackgroundEffect {
	const getShapes = createAsciiScene();
	const nativeTimeline = CSS.supports("animation-timeline", "scroll(root block)") &&
		CSS.supports("animation-range", "0px 1px");
	const events = new AbortController();
	const tiles = new Map<string, Tile>();
	let host: HTMLElement | undefined;
	let width = 0;
	let height = 0;
	let pixelRatio = 1;
	let seconds = 0;
	let paintedScroll = 0;
	let running = false;

	const animation = createAnimation((elapsed) => {
		seconds = elapsed;
		paint(window.scrollY);
	}, onError);

	function refreshTimeline() {
		const root = document.scrollingElement ?? document.documentElement;
		const distance = Math.max(1, root.scrollHeight - root.clientHeight);
		host?.style.setProperty("--ascii-scroll-distance", `${distance}px`);
	}

	function safely(action: () => void) {
		try {
			action();
		} catch (error) {
			onError(error);
		}
	}

	const observer = nativeTimeline ? new ResizeObserver(() => safely(refreshTimeline)) : undefined;

	function addTile(id: string, rate: number) {
		const canvas = document.createElement("canvas");
		const context = canvas.getContext("2d");
		if (!context) throw new Error("Could not initialize an ASCII background canvas.");
		canvas.className = "ascii-shape";
		canvas.style.setProperty("--ascii-scroll-rate", String(rate));
		host?.append(canvas);
		const tile = { canvas, context, rate };
		tiles.set(id, tile);
		return tile;
	}

	function translateForScroll(tile: Tile, scroll: number) {
		tile.canvas.style.translate = `0 ${-scroll * tile.rate}px`;
	}

	function paint(scroll: number) {
		if (!host || !width || !height) return;
		paintedScroll = Math.max(0, scroll);
		// One point above the upper-left of the viewport lights the entire scene.
		const light: Vector = [width * 0.18, -height * 0.24, Math.max(width, height) * 0.65];
		// Keep the next visible strip ready to translate while the animation is between frames.
		const shapes = getShapes(width, height, paintedScroll, seconds, height * 0.3).filter(({ opacity }) => opacity > 0);
		const ids = new Set(shapes.map(({ id }) => id));
		for (const [id, tile] of tiles) {
			if (ids.has(id)) continue;
			releaseTile(tile);
			tiles.delete(id);
		}

		for (const { id, centerX, centerY, viewY, bound, parallaxRate, scale, opacity, ...shape } of shapes) {
			const tile = tiles.get(id) ?? addTile(id, parallaxRate);
			const { canvas, context } = tile;
			const side = Math.ceil(2 * bound + 12);
			const pixels = Math.min(Math.round(side * pixelRatio), maxTileResolution);
			const resized = canvas.width !== pixels || canvas.height !== pixels || canvas.style.width !== `${side}px`;
			if (resized) {
				canvas.width = canvas.height = pixels;
				canvas.style.width = canvas.style.height = `${side}px`;
				context.setTransform(pixels / side, 0, 0, pixels / side, 0, 0);
			}
			canvas.style.transform = `translate3d(${centerX - side / 2}px, ${centerY - side / 2}px, 0)`;
			canvas.style.opacity = String(opacity);
			if (!nativeTimeline) translateForScroll(tile, paintedScroll);
			// Cached glyphs are enough for the figures waiting beyond the viewport.
			if (!resized && (viewY + bound < 0 || viewY - bound > height)) continue;

			const glyphScale = scale / desktopScale;
			context.clearRect(0, 0, side, side);
			context.textAlign = "center";
			context.textBaseline = "middle";
			context.fillStyle = "#005bff";
			context.font = `${12 * glyphScale}px ui-monospace, monospace`;
			drawAsciiShape(context, { ...shape, centerX: side / 2, centerY: side / 2, opacity: 1 },
				side, side, [10 * glyphScale, 13 * glyphScale], [light[0] - centerX, light[1] - viewY, light[2]]);
		}
	}

	return {
		mount(container) {
			host = container;
			container.classList.toggle("ascii-native-scroll", nativeTimeline);
			observer?.observe(document.body);
			document.addEventListener("astro:after-swap", () => safely(() => {
				observer?.disconnect();
				observer?.observe(document.body);
				if (nativeTimeline) refreshTimeline();
				if (running) paint(window.scrollY);
			}), { signal: events.signal });
			window.addEventListener("scroll", () => safely(() => {
				if (!running) return;
				const scroll = Math.max(0, window.scrollY);
				if (!nativeTimeline) for (const tile of tiles.values()) translateForScroll(tile, scroll);
				if (Math.abs(scroll - paintedScroll) * maxParallax > height * 0.2) paint(scroll);
			}), { passive: true, signal: events.signal });
		},
		resize(nextWidth, nextHeight) {
			width = nextWidth;
			height = nextHeight;
			pixelRatio = Math.min(devicePixelRatio, Math.sqrt(maxCanvasPixels / (width * height)));
			if (nativeTimeline) refreshTimeline();
			paint(window.scrollY);
		},
		pause() {
			running = false;
			animation.pause();
		},
		resume() {
			if (running) return;
			running = true;
			if (window.scrollY !== paintedScroll) paint(window.scrollY);
			animation.resume();
		},
		destroy() {
			running = false;
			host = undefined;
			disposeResources(animation.pause, () => events.abort(), () => observer?.disconnect(),
				...[...tiles.values()].map((tile) => () => releaseTile(tile)));
			tiles.clear();
		},
	};
}
