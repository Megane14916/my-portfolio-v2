import type { Figure } from "./flow";

type Solid = Exclude<Figure["form"], "plus">;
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

// Keep the hot projection loop linear. Precompute the view-independent
// normal test and surface markings once, then release the nested sample arrays.
function pack(samples: Sample[], striped = false) {
	const data = new Float32Array(samples.length * 8);
	let i = 0;
	for (const [[x, y, z], [nx, ny, nz], band = 0] of samples) {
		data[i++] = x;
		data[i++] = y;
		data[i++] = z;
		data[i++] = nx;
		data[i++] = ny;
		data[i++] = nz;
		data[i++] = perspectiveFactor * (x * nx + y * ny + z * nz);
		data[i++] = striped && Math.abs(nx + ny * 0.5) < 0.2 ? -3 : band;
	}
	return data;
}

function surfaces(steps: number) {
	const ball = roundSurface(false, steps);
	return {
		ring: pack(roundSurface(true, steps)),
		ball: pack(ball, true),
		box: pack(cube(steps / 3)),
		saturn: pack(saturn(ball, steps)),
	};
}

const perspectiveFactor = 0.14;
const meshes = surfaces(54);
export const ramp = ".:i+*xo8#@";
const count = 192;
const fps = 15;

export function frameIndex(seconds: number, phase: number) {
	const index = Math.floor(seconds * fps + phase * count / tau);
	return (index % count + count) % count;
}

function orientation(form: Solid, angle: number) {
	if (form === "saturn") {
		// Spinning around the poles alone leaves both rings looking stationary.
		// Roll the axis and change the opening of the rings as the globe turns.
		return { tilt: -0.49 + 0.24 * Math.sin(2 * angle), spin: angle, roll: -0.4 - angle };
	}
	if (form === "ring") {
		return { tilt: 0.69 + 0.35 * Math.sin(angle), spin: 0.35 * Math.sin(angle), roll: -0.65 - angle };
	}
	return { tilt: -0.55 + 0.3 * Math.sin(angle), spin: angle - 0.33, roll: 0.35 * Math.sin(angle) - 0.25 };
}

// All sizes use the same character grid. The extra margin covers perspective and cube corners.
export const side = 57;
export const center = (side - 1) / 2;
export const aspect = 1.27;

export function cellsPerRadius(form: Solid) {
	return form === "saturn" ? 21 : 17;
}

function project(form: Solid, pose: number, depths: Float32Array) {
	const { tilt, spin, roll } = orientation(form, tau * pose / count);
	const radius = cellsPerRadius(form);
	const tones = new Uint8Array(side * side);
	const mesh = meshes[form];
	depths.fill(-Infinity);
	const a = Math.cos(tilt), b = Math.sin(tilt);
	const c = Math.cos(spin), d = Math.sin(spin);
	const e = Math.cos(roll), f = Math.sin(roll);

	// Rotate around Y, X, then Z. Only the closest sample in each character cell is visible.
	for (let i = 0; i < mesh.length; i += 8) {
		const px = mesh[i], py = mesh[i + 1], pz = mesh[i + 2];
		const u = c * px + d * pz, v = c * pz - d * px;
		const h = a * py - b * v, z = b * py + a * v;
		const perspective = radius / (1 - z * perspectiveFactor);
		const col = Math.floor(side / 2 + (e * u - f * h) * perspective);
		const row = Math.floor(side / 2 + (f * u + e * h) * perspective / aspect);
		const index = row * side + col;
		if (z <= depths[index]) continue;
		const nx = mesh[i + 3], ny = mesh[i + 4], nz = mesh[i + 5];
		const normalX = c * nx + d * nz, normalZ = c * nz - d * nx;
		const normalY = a * ny - b * normalZ;
		const facing = b * ny + a * normalZ;
		// Reject rear faces at the silhouette, where the point samples can leave gaps.
		if (facing <= mesh[i + 6]) continue;
		depths[index] = z;
		const light = -0.42 * (e * normalX - f * normalY) - 0.8 * (f * normalX + e * normalY)
			+ 0.42 * facing;
		tones[index] = Math.max(1, Math.min(ramp.length, Math.round(7.8 - light * 6 + mesh[i + 7])));
	}
	return tones;
}

// Lazily fill one loop per form. Only tone indices are retained (~2 MiB total),
// independent of viewport size, pixel density and the number of moving tiles.
export function createFrames() {
	const depths = new Float32Array(side * side);
	const frames: Record<Solid, Uint8Array[]> = { ball: [], box: [], ring: [], saturn: [] };
	return (form: Solid, index: number) => frames[form][index] ??= project(form, index, depths);
}
