import { intersectCube } from "./cube";
import { intersectTetrahedron } from "./tetrahedron";
import { intersectTorus } from "./torus";

const forms = [
	{ intersect: intersectCube, extent: 1.29, radius: 1.25, tilt: -0.37, rotation: 0.58, spinX: 0.13, spinY: 0.19 },
	{ intersect: intersectTorus, extent: 1, radius: 1.225, tilt: 0.27, rotation: 0.34, spinX: -0.16, spinY: 0.24 },
	{ intersect: intersectTetrahedron, extent: 1, radius: 1.35, tilt: 0.22, rotation: 0.15, spinX: 0.23, spinY: -0.17 },
] as const;

const flightSeconds = 22;
const speedVariation = 0.16;
const adjacentPhaseGap = 0.25 - speedVariation / 2;

function flightHash(seed: number, row: number, slot: number, cycle: number) {
	const key = seed ^ Math.imul(row * 2 + slot, 0x9e3779b1) ^ Math.imul(cycle, 0x85ebca77);
	const hash = Math.imul(key ^ (key >>> 16), 0x45d9f3b);
	return (hash ^ (hash >>> 16)) >>> 0;
}

function shapeLimit(width: number, rowStep: number, drop: number, gap: number) {
	const verticalGap = rowStep - drop;
	const projectClearance = (pathWidth: number) => (Math.hypot(adjacentPhaseGap * pathWidth, verticalGap) - gap) / 2;
	const withoutPadding = projectClearance(width);
	// Pairs are half a flight apart, and adjacent rows are a quarter flight apart.
	return Math.min(width / 3, projectClearance(width + 2 * withoutPadding), (2 * rowStep - drop - gap) / 2);
}

function boundedOpacity(value: number) {
	return Math.max(0, Math.min(1, value));
}

export function createAsciiScene() {
	const seed = Math.floor(Math.random() * 0x1_0000_0000);

	return function getShapes(width: number, height: number, scrollY: number, seconds: number) {
		const scrollOffset = Math.max(0, scrollY) * 0.5;
		const rowStep = height * 0.52;
		const drop = height * 0.105;
		const gap = Math.min(width, height) * 0.024;
		const limit = shapeLimit(width, rowStep, drop, gap);
		const padding = limit + 8;
		const pathWidth = width + 2 * padding;
		const fadeSpan = width >= height ? 0.9 : 0.7;
		const preferredScale = Math.min(width * (width < 680 ? 0.24 : 0.16), height * 0.29, 236);

		// Rows are anchored in the background world and have the same flights even before they enter view.
		const rowOverhang = drop / 2 + limit * 0.5;
		const firstRow = Math.floor((scrollOffset - rowOverhang) / rowStep);
		const lastRow = Math.floor((scrollOffset + height + rowOverhang) / rowStep);
		const shapes = [];

		for (let row = firstRow; row <= lastRow; row++) {
			for (let slot = 0; slot < 2; slot++) {
				const phase = seconds / flightSeconds + 0.125 + (row & 1) * 0.25 + slot * 0.5;
				const cycle = Math.floor(phase);
				const time = phase - cycle;
				const hash = flightHash(seed, row, slot, cycle);
				const speed = ((hash & 255) / 127.5 - 1) * speedVariation;
				const progress = time + speed * time * (1 - time);
				const opening = cycle === 0 && row >= 0 && row < 2;
				const form = forms[(opening ? row * 2 + slot : hash >>> 16) % forms.length];
				const baseRadius = form.radius * (0.88 + ((hash >>> 8) & 255) / 255 * 0.18);
				const scale = Math.min(preferredScale, limit / (baseRadius * form.extent));
				const radius = baseRadius * scale;
				const bound = radius * form.extent;
				const x = width + padding - progress * pathWidth;
				const y = (row + 0.5) * rowStep + (progress - 0.5) * drop - scrollOffset;
				const edge = Math.min(y, height - y);
				const opacity = boundedOpacity((edge / bound + 0.5) / fadeSpan);
				if (x + bound <= 0 || x - bound >= width || opacity === 0) continue;

				const rotationOffset = opening ? 0 : (hash >>> 24) / 255 * 2 * Math.PI;
				shapes.push({
					centerX: x,
					centerY: y,
					radius,
					scale,
					opacity,
					extent: form.extent,
					intersect: form.intersect,
					angleX: form.tilt + rotationOffset * 0.2 + seconds * form.spinX,
					angleY: form.rotation + rotationOffset + seconds * form.spinY,
				});
			}
		}

		return shapes;
	};
}
