import { createAnimation } from "../animation";
import type { BackgroundEffect, BackgroundErrorHandler } from "../types";
import { scene, type Figure } from "./flow";

type Point = [number, number, number];
type Sample = [Point, Point, number?];

const tau = Math.PI * 2;

// Unit surfaces sampled once. Each sample carries its outward normal for lighting.
function roundSurface(ring: boolean, steps: number): Sample[] {
	const samples: Sample[] = [];
	for (let i = 0; i < steps * 2; i++) {
		const u = tau * i / (steps * 2);
		for (let j = 0; j < steps; j++) {
			const v = ring ? tau * j / steps : Math.PI * (j / (steps - 1) - 0.5);
			const radius = ring ? 0.65 + 0.35 * Math.cos(v) : Math.cos(v);
			samples.push([
				[radius * Math.cos(u), radius * Math.sin(u), (ring ? 0.35 : 1) * Math.sin(v)],
				[Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)],
			]);
		}
	}
	return samples;
}

function cube(steps: number): Sample[] {
	const samples: Sample[] = [];
	for (const sign of [-1, 1]) {
		for (let i = -steps; i <= steps; i++) {
			for (let j = -steps; j <= steps; j++) {
				const a = i / (steps * 1.5), b = j / (steps * 1.5), c = sign * 2 / 3;
				samples.push([[c, a, b], [sign, 0, 0]], [[a, c, b], [0, sign, 0]], [[a, b, c], [0, 0, sign]]);
			}
		}
	}
	return samples;
}

function saturn(globe: Sample[], steps: number): Sample[] {
	// The globe and both equatorial bands share the same depth buffer.
	const samples: Sample[] = globe.map(([[x, y, z], normal]) => [
		[x * 0.56, y * 0.56, z * 0.56], normal, Math.sin(y * 18) * 1.3,
	]);
	for (let i = 0; i < steps * 3; i++) {
		const angle = tau * i / (steps * 3);
		for (const radius of [0.75, 0.79, 0.83, 0.98, 1.02, 1.06]) {
			samples.push([[radius * Math.cos(angle), 0, radius * Math.sin(angle)], [0, -1, 0], radius < 0.9 ? 6 : 3]);
		}
	}
	return samples;
}

function surfaces(steps: number) {
	const ball = roundSurface(false, steps);
	return { ring: roundSurface(true, steps), ball, box: cube(steps / 3), saturn: saturn(ball, steps) };
}

const meshes = surfaces(66);
const smallMeshes = surfaces(45);

const perspectiveFactor = 0.14;
const ramp = ".:i+*xo8#@";

function render(ctx: CanvasRenderingContext2D, surface: Sample[], x: number, y: number,
	radius: number, tilt: number, spin: number, roll: number) {
	const step = Math.max(3.6, radius / (surface === meshes.saturn || surface === smallMeshes.saturn ? 21 : 17));
	const side = Math.ceil(radius * 3 / step);
	const depths = new Float32Array(side * side).fill(-Infinity);
	const tones = new Uint8Array(side * side);
	const sphere = surface === meshes.ball || surface === smallMeshes.ball;
	const a = Math.cos(tilt), b = Math.sin(tilt);
	const c = Math.cos(spin), d = Math.sin(spin);
	const e = Math.cos(roll), f = Math.sin(roll);

	// Rotate around Y, X, then Z. Only the closest sample in each character cell is visible.
	for (const [[px, py, pz], [nx, ny, nz], band = 0] of surface) {
		const u = c * px + d * pz, v = c * pz - d * px;
		const h = a * py - b * v, z = b * py + a * v;
		const perspective = radius / (1 - z * perspectiveFactor);
		const col = Math.floor(side / 2 + (e * u - f * h) * perspective / step);
		const row = Math.floor(side / 2 + (f * u + e * h) * perspective / (step * 1.27));
		const index = row * side + col;
		if (z <= depths[index]) continue;
		const normalX = c * nx + d * nz, normalZ = c * nz - d * nx;
		const normalY = a * ny - b * normalZ;
		const facing = b * ny + a * normalZ;
		// Reject rear faces at the silhouette, where the point samples can leave gaps.
		if (facing <= perspectiveFactor * (px * nx + py * ny + pz * nz)) continue;
		depths[index] = z;
		const light = -0.42 * (e * normalX - f * normalY) - 0.8 * (f * normalX + e * normalY)
			+ 0.42 * facing;
		// A band in object space makes the spin of an otherwise uniform sphere visible.
		const stripe = sphere && Math.abs(nx + ny * 0.5) < 0.2;
		tones[index] = Math.max(1, Math.min(ramp.length, Math.round(7.8 - light * 6 + band - (stripe ? 3 : 0))));
	}

	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#2457ff";
	ctx.font = `${step * 1.54}px Consolas, monospace`;
	for (let i = 0; i < tones.length; i++) {
		if (!tones[i]) continue;
		ctx.globalAlpha = 0.4 + 0.06 * tones[i];
		ctx.fillText(ramp[tones[i] - 1], x + (i % side - side / 2) * step,
			y + (Math.floor(i / side) - side / 2) * step * 1.27);
	}
}

function createTile(figure: Figure) {
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not create the ASCII canvas.");
	const side = Math.ceil(figure.radius * 3 + 6);
	const pixels = Math.round(side * Math.min(2, devicePixelRatio));
	canvas.width = canvas.height = pixels;
	canvas.className = "ascii-shape";
	canvas.style.setProperty("--ascii-scroll-rate", String(figure.rate));
	canvas.style.width = canvas.style.height = `${side}px`;
	canvas.style.zIndex = String(Math.round(figure.rate * 100));
	context.scale(pixels / side, pixels / side);
	return { canvas, context, side, rate: figure.rate };
}

function draw({ context, side }: ReturnType<typeof createTile>, figure: Figure, seconds: number) {
	const { form, radius, phase } = figure;
	const center = side / 2;
	context.clearRect(0, 0, side, side);
	if (form === "plus") {
		context.fillStyle = "#2457ff";
		context.fillRect(center - radius, center - 1, radius * 2, 2);
		context.fillRect(center - 1, center - radius, 2, radius * 2);
		return;
	}

	const mesh = (radius < 42 ? smallMeshes : meshes)[form];
	const angle = seconds * 0.48 + phase;
	if (form === "saturn") {
		render(context, mesh, center, center, radius, -0.42 + Math.sin(angle) * 0.12, angle, -0.4 + Math.sin(angle * 0.6) * 0.22);
	} else if (form === "ring") {
		render(context, mesh, center, center, radius, 0.69 + Math.sin(angle) * 0.35, 0.35 * Math.sin(angle * 0.8), -0.65 - angle * 0.64);
	} else {
		render(context, mesh, center, center, radius, -0.55 + Math.sin(angle * 0.74) * 0.3, angle - 0.33, angle * 0.24 - 0.25);
	}
}

export default function constellation(onError: BackgroundErrorHandler): BackgroundEffect {
	const events = new AbortController();
	let host: HTMLElement;
	const tiles = new Map<string, ReturnType<typeof createTile>>();
	let width = 0;
	let height = 0;
	let running = false;
	let elapsed = 0;
	let lastScroll = 0;
	let frame = 0;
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

	function paint() {
		const scroll = Math.max(0, window.scrollY);
		const scrolling = scroll !== lastScroll;
		lastScroll = scroll;
		frame++;
		const figures = scene(width, height, elapsed, scroll, Math.min(height * 0.3, 240));
		const active = new Set(figures.map(({ id }) => id));
		for (const [id, tile] of tiles) {
			if (active.has(id)) continue;
			tile.canvas.remove();
			tiles.delete(id);
		}

		for (const [index, figure] of figures.entries()) {
			const { id, x, y, opacity } = figure;
			let tile = tiles.get(id);
			if (!tile) {
				tile = createTile(figure);
				tiles.set(id, tile);
				host.append(tile.canvas);
				if (!nativeScroll) tile.canvas.style.translate = `0 ${-scroll * tile.rate}px`;
				draw(tile, figure, elapsed);
			} else if (figure.form !== "plus" && y + tile.side / 2 >= 0 && y - tile.side / 2 <= height) {
				// Stagger rotation work during scroll. Every tile still moves on every frame.
				if (!scrolling || (frame + index) % 2 === 0) draw(tile, figure, elapsed);
			}
			const { canvas, side } = tile;
			// CSS applies the vertical scroll offset separately from the time-driven path.
			const worldY = y + scroll * figure.rate;
			canvas.style.transform = `translate3d(${x - side / 2}px, ${worldY - side / 2}px, 0)`;
			canvas.style.opacity = String(opacity);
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
			observer?.disconnect();
			host.parentElement?.style.removeProperty("--ascii-scroll-distance");
			host.parentElement?.style.removeProperty("--dot-offset");
			tiles.clear();
			host.replaceChildren();
		},
	};
}
