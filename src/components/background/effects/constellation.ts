import { createCanvasEffect } from "../canvas-effect";
import type { BackgroundErrorHandler } from "../types";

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
const shapes = [ring, box, ball];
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
		const perspective = radius / (1 - z * 0.14);
		const col = Math.floor(side / 2 + (e * u - f * h) * perspective / step);
		const row = Math.floor(side / 2 + (f * u + e * h) * perspective / (step * 1.27));
		const index = row * side + col;
		if (z <= depths[index]) continue;
		depths[index] = z;
		const normalX = c * nx + d * nz, normalZ = c * nz - d * nx;
		const normalY = a * ny - b * normalZ;
		const light = -0.42 * (e * normalX - f * normalY) - 0.8 * (f * normalX + e * normalY)
			+ 0.42 * (b * ny + a * normalZ);
		tones[index] = Math.max(1, Math.min(ramp.length, Math.round(7.8 - light * 6)));
	}

	ctx.font = `${step * 1.54}px Consolas, monospace`;
	for (let i = 0; i < tones.length; i++) {
		if (!tones[i]) continue;
		ctx.globalAlpha = 0.4 + 0.06 * tones[i];
		ctx.fillText(ramp[tones[i] - 1], x + (i % side - side / 2) * step,
			y + (Math.floor(i / side) - side / 2) * step * 1.27);
	}
}

export default function constellation(onError: BackgroundErrorHandler) {
	return createCanvasEffect(({ context, width, height, seconds }) => {
		const compact = width <= 704;
		const scroll = Math.max(0, window.scrollY);
		const hero = compact ? 464 : Math.min(528, Math.max(416, height * 0.52));
		const margin = Math.max(0, (width - 1104) / 2);
		const radius = compact ? Math.min(49, width * 0.11) : Math.min(117, width * 0.087);
		const inset = compact ? width * 0.15 : Math.min(width * 0.155, (width - 610) / 2 + 48);
		const t = seconds * 0.28;
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#2457ff";

		function shape(mesh: Sample[], x: number, start: number, size: number, rate: number, phase: number) {
			const y = start - scroll * rate;
			const bound = size * 1.5;
			if (y < -bound || y > height + bound || x < -bound || x > width + bound) return;
			const angle = t + phase + scroll * rate / 190;
			const tilt = mesh === ring ? 0.68 + Math.sin(angle) * 0.17 : -0.55 + Math.sin(angle) * 0.16;
			const spin = mesh === box ? 0.78 + Math.sin(angle) * 0.32 : 0;
			render(context, mesh, x, y, size, tilt, spin,
				mesh === ring ? -0.65 + Math.sin(angle * 0.7) * 0.32 : Math.sin(angle) * 0.16);
		}

		// On narrow screens the upper pair exits sideways before it can cross the text.
		const drift = compact ? scroll * 0.7 : 0;
		const foregroundDrift = compact ? drift : scroll * 0.17;
		shape(ring, inset - foregroundDrift, compact ? 126 : 74 + hero * 0.37, radius, 0.55, 0);
		shape(box, width - inset + foregroundDrift, compact ? 487 : 74 + hero * 0.49, radius * 0.87, 0.37, -0.4);
		shape(ball, width * 0.78 + drift, compact ? 102 : 120, radius * 0.39, 0.25, 1);
		shape(ball, width * 0.23 - drift, compact ? 486 : hero + 6, radius * 0.45, 0.23, 3);

		// Additional objects rise through the outer gutters on long pages.
		const gutter = margin * 0.46;
		for (let i = 0; i < 6; i++) {
			const x = i % 2 ? gutter : width - gutter;
			shape(shapes[i % shapes.length], x, hero + 190 + 280 * i, radius * 0.69, i % 2 ? 0.48 : 0.72, i);
		}

		context.globalAlpha = 0.65;
		for (const [x, y, speed] of [[0.32, 0.11, 0.21], [0.065, 0.83, 0.36], [0.92, 0.18, 0.42],
			[0.72, 0.86, 0.23], [0.04, 1.6, 0.5], [0.96, 2.2, 0.6]]) {
			const left = Math.round(width * x + (x < 0.5 ? -1 : 1) * drift);
			const top = Math.round(72 + hero * y - speed * scroll);
			context.fillRect(left - 6, top - 1, 14, 2);
			context.fillRect(left, top - 7, 2, 14);
		}
		context.globalAlpha = 1;
	}, onError, (width, height) => Math.min(2, devicePixelRatio, Math.sqrt(4_000_000 / (width * height))));
}
