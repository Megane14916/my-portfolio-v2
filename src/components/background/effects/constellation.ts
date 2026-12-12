import { createAnimation } from "../animation";
import type { BackgroundEffect, BackgroundErrorHandler } from "../types";

type Point = [number, number, number];
type Sample = [Point, Point];

const tau = Math.PI * 2;

// Unit surfaces sampled once. Each sample carries its outward normal for lighting.
function roundSurface(ring: boolean): Sample[] {
	const samples: Sample[] = [];
	for (let i = 0; i < 144; i++) {
		const u = tau * i / 144;
		for (let j = 0; j < 72; j++) {
			const v = ring ? tau * j / 72 : Math.PI * (j / 71 - 0.5);
			const radius = ring ? 0.65 + 0.35 * Math.cos(v) : Math.cos(v);
			samples.push([
				[radius * Math.cos(u), radius * Math.sin(u), (ring ? 0.35 : 1) * Math.sin(v)],
				[Math.cos(v) * Math.cos(u), Math.cos(v) * Math.sin(u), Math.sin(v)],
			]);
		}
	}
	return samples;
}

function cube(): Sample[] {
	const samples: Sample[] = [];
	for (const sign of [-1, 1]) {
		for (let i = -24; i <= 24; i++) {
			for (let j = -24; j <= 24; j++) {
				const a = i / 36, b = j / 36, c = sign * 2 / 3;
				samples.push([[c, a, b], [sign, 0, 0]], [[a, c, b], [0, sign, 0]], [[a, b, c], [0, 0, sign]]);
			}
		}
	}
	return samples;
}

const ring = roundSurface(true);
const ball = roundSurface(false);
const box = cube();

const perspectiveFactor = 0.14;
const ramp = ".:i+*xo8#@";

function render(ctx: CanvasRenderingContext2D, surface: Sample[], x: number, y: number,
	radius: number, tilt: number, spin: number, roll: number) {
	const step = Math.max(3.6, radius / 17);
	const side = Math.ceil(radius * 3 / step);
	const depths = new Float32Array(side * side).fill(-Infinity);
	const tones = new Uint8Array(side * side);
	const a = Math.cos(tilt), b = Math.sin(tilt);
	const c = Math.cos(spin), d = Math.sin(spin);
	const e = Math.cos(roll), f = Math.sin(roll);

	// Rotate around Y, X, then Z. Only the closest sample in each character cell is visible.
	for (const [[px, py, pz], [nx, ny, nz]] of surface) {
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
		const stripe = surface === ball && Math.abs(nx + ny * 0.5) < 0.2;
		tones[index] = Math.max(1, Math.min(ramp.length, Math.round(7.8 - light * 6 - (stripe ? 3 : 0))));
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

interface Figure {
	mesh: Sample[] | "plus";
	x: number;
	y: number;
	radius: number;
	rate: number;
	phase: number;
	repeat?: number;
}

function scene(width: number, height: number, home: boolean): Figure[] {
	const compact = width <= 704;
	const hero = compact ? 464 : Math.min(528, Math.max(416, height * 0.52));
	const gutter = Math.max(width * 0.025, (width - 1024) / 4);
	const figures: Figure[] = [];

	if (home) {
		const radius = compact ? Math.min(47, width * 0.11) : Math.min(117, width * 0.087);
		const inset = width * 0.15;
		figures.push(
			{ mesh: ring, x: inset, y: compact ? 126 : 74 + hero * 0.37, radius, rate: 0.86, phase: 0 },
			{ mesh: box, x: width - inset, y: compact ? 487 : 74 + hero * 0.49, radius: radius * 0.87, rate: 0.56, phase: 1 },
			{ mesh: ball, x: width * 0.78, y: compact ? 102 : 120, radius: radius * 0.39, rate: 0.36, phase: 2 },
			{ mesh: ball, x: width * 0.23, y: compact ? 486 : hero + 6, radius: radius * 0.45, rate: 0.29, phase: 4 },
			{ mesh: "plus", x: width * 0.32, y: 116, radius: 7, rate: 0.35, phase: 2 },
			{ mesh: "plus", x: width * 0.72, y: hero + 6, radius: 7, rate: 0.39, phase: 1 },
		);
	}

	// Each vertical lane loops independently, even on very long articles.
	const gap = Math.max(300, height * 0.42);
	const size = Math.min(92, width * 0.077, gap / 4);
	const start = home ? hero + 190 : 170;
	const repeat = gap * 4;
	for (let i = 0; i < 4; i++) {
		const left = home ? i % 2 === 1 : i % 2 === 0;
		figures.push({
			mesh: [ring, box, ball, ring][i],
			x: left ? gutter : width - gutter,
			y: start + i * gap,
			radius: size * [1, 0.91, 0.56, 0.73][i],
			rate: left ? 0.48 : 0.78,
			phase: i * 1.5,
			repeat,
		});
		figures.push({
			mesh: "plus", x: width * (left ? 0.93 : 0.07), y: start - (home ? 210 : 70) + i * gap,
			radius: 7, rate: 0.32, phase: i, repeat,
		});
	}
	return figures;
}

function createTile(figure: Figure) {
	const canvas = document.createElement("canvas");
	const context = canvas.getContext("2d");
	if (!context) throw new Error("Could not create the ASCII canvas.");
	const side = Math.ceil(figure.radius * 3 + 32);
	const pixels = Math.round(side * Math.min(2, devicePixelRatio));
	canvas.width = canvas.height = pixels;
	canvas.style.position = "absolute";
	canvas.style.width = canvas.style.height = `${side}px`;
	canvas.style.left = `${figure.x - side / 2}px`;
	canvas.style.top = "0";
	context.scale(pixels / side, pixels / side);
	return { figure, canvas, context, side, visible: false };
}

function draw({ figure, context, side }: ReturnType<typeof createTile>, seconds: number) {
	const { mesh, radius, phase } = figure;
	const center = side / 2;
	const y = center + Math.sin(seconds * 0.94 + phase) * Math.min(12, radius * 0.15);
	context.clearRect(0, 0, side, side);
	if (mesh === "plus") {
		context.fillStyle = "#2457ff";
		context.fillRect(center - radius, y - 1, radius * 2, 2);
		context.fillRect(center - 1, y - radius, 2, radius * 2);
		return;
	}

	const angle = seconds * 0.48 + phase;
	if (mesh === ring) {
		render(context, mesh, center, y, radius, 0.69 + Math.sin(angle) * 0.35, 0.35 * Math.sin(angle * 0.8), -0.65 - angle * 0.64);
	} else {
		render(context, mesh, center, y, radius, -0.55 + Math.sin(angle * 0.74) * 0.3, angle - 0.33, angle * 0.24 - 0.25);
	}
}

export default function constellation(onError: BackgroundErrorHandler): BackgroundEffect {
	const events = new AbortController();
	let host: HTMLElement;
	let tiles: ReturnType<typeof createTile>[] = [];
	let width = 0;
	let height = 0;
	let running = false;
	let elapsed = 0;

	// Scroll only changes vertical placement. Rotation runs on a separate clock.
	function position() {
		const scroll = Math.max(0, window.scrollY);
		host.parentElement?.style.setProperty("--dot-offset", `${-(scroll * 0.1 % 24)}px`);
		for (const tile of tiles) {
			const { figure, canvas, side } = tile;
			const { repeat, rate } = figure;
			let y = figure.y - scroll * rate;
			if (repeat && y < -side / 2) y += Math.ceil((-side / 2 - y) / repeat) * repeat;
			const visible = y + side / 2 >= 0 && y - side / 2 <= height;
			canvas.style.transform = `translate3d(0, ${y - side / 2}px, 0)`;
			// On phones the top pair would otherwise pass behind the profile.
			const fade = !repeat && width <= 704 && figure.y < 160 ? Math.max(0, 1 - scroll / 90) : 1;
			canvas.style.opacity = String((0.61 + rate * 0.45) * fade);
			const active = visible && fade > 0;
			if (active && !tile.visible) draw(tile, elapsed);
			tile.visible = active;
		}
	}

	const animation = createAnimation((seconds) => {
		elapsed = seconds;
		for (const tile of tiles) if (tile.visible) draw(tile, seconds);
	}, onError);

	function layout() {
		const home = location.pathname === "/";
		host.classList.toggle("reading-field", !home);
		tiles = scene(width, height, home).map(createTile);
		host.replaceChildren(...tiles.map(({ canvas }) => canvas));
		position();
	}

	return {
		mount(container) {
			host = container;
			window.addEventListener("scroll", () => {
				if (!running) return;
				try { position(); } catch (error) { onError(error); }
			}, { passive: true, signal: events.signal });
			document.addEventListener("astro:after-swap", () => {
				try { layout(); } catch (error) { onError(error); }
			}, { signal: events.signal });
		},
		resize(nextWidth, nextHeight) {
			width = nextWidth;
			height = nextHeight;
			layout();
		},
		pause() {
			running = false;
			animation.pause();
		},
		resume() {
			running = true;
			position();
			animation.resume();
		},
		destroy() {
			animation.pause();
			events.abort();
			tiles = [];
			host.replaceChildren();
		},
	};
}
