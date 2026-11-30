import { intersectCube } from "./cube";
import { intersectTetrahedron } from "./tetrahedron";
import { intersectTorus } from "./torus";

const forms = [
	{ intersect: intersectCube, extent: 1.29, radius: 1.25, spinX: 0.13, spinY: 0.19 },
	{ intersect: intersectTorus, extent: 1, radius: 1.225, spinX: -0.16, spinY: 0.24 },
	{ intersect: intersectTetrahedron, extent: 1, radius: 1.35, spinX: 0.23, spinY: -0.17 },
] as const;

const turn = 2 * Math.PI;
const baseParallax = 0.25;
const parallaxVariation = 0.15;
export const maxParallax = baseParallax + parallaxVariation;
const minParallax = baseParallax - parallaxVariation;
const minSize = 0.75;
const maxSize = 2.5;
const largestFormExtent = Math.max(...forms.map(({ radius, extent }) => radius * extent));
const maxSlope = Math.tan(50 * Math.PI / 180);
const travelSpeedScale = 0.5;
const maxOverlapFade = 0.4;

function randomFrom(key: number, salt: number) {
	const value = key ^ Math.imul(salt, 0x9e3779b1);
	const hash = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
	return ((hash ^ (hash >>> 16)) >>> 0) / 0x1_0000_0000;
}

function flight(key: number, pathWidth: number, baseSpeed: number) {
	const depth = randomFrom(key, 1);
	const size = minSize + (maxSize - minSize) * depth;
	const angle = (40 + 10 * randomFrom(key, 2)) * Math.PI / 180;
	const speed = baseSpeed * (0.75 + 0.5 * (randomFrom(key, 3) * 0.75 + depth * 0.25));
	return {
		size,
		slope: Math.tan(angle),
		duration: pathWidth / (speed * Math.cos(angle)),
		parallaxRate: minParallax + (maxParallax - minParallax) * depth,
	};
}

function clampOpacity(value: number) {
	return Math.max(0, Math.min(1, value));
}

function createWorld(width: number, height: number) {
	const gap = Math.min(width, height) * 0.024;
	const oldStep = height * 0.52;
	const oldDrop = height * 0.105;
	// Use the previous layout's size and travel speed as the reference.
	const oldClearance = (pathWidth: number) => (Math.hypot(pathWidth * 0.17, oldStep - oldDrop) - gap) / 2;
	const referenceBound = Math.min(width / 3, oldClearance(width + 2 * oldClearance(width)), (2 * oldStep - oldDrop - gap) / 2);
	const preferredScale = Math.min(width * (width < 680 ? 0.24 : 0.16), height * 0.29, 236);
	// Include the full size range when keeping flights outside the viewport before they wrap.
	const maxBound = Math.min(referenceBound, preferredScale * largestFormExtent) * maxSize;
	const padding = maxBound + 8;
	return {
		gap,
		maxBound,
		referenceBound,
		padding,
		pathWidth: width + 2 * padding,
		baseSpeed: (width + 2 * (referenceBound + 8)) / 22 * travelSpeedScale,
		rowStep: height * (width >= height * 1.2 ? 0.45 : 0.36),
		preferredScale,
	};
}

function inView(center: number, length: number, bound: number) {
	return center + bound > 0 && center - bound < length;
}

function collectShapes(seed: number, width: number, height: number, scroll: number, seconds: number, overscan: number) {
	const { gap, maxBound, referenceBound, padding, pathWidth, baseSpeed, rowStep, preferredScale } = createWorld(width, height);
	const rowAnchor = height / 2 + scroll * baseParallax;
	const reach = (height / 2 + maxBound + overscan + (width / 2 + padding) * maxSlope) * baseParallax / minParallax;
	const firstRow = Math.floor((rowAnchor - reach) / rowStep);
	const lastRow = Math.floor((rowAnchor + reach) / rowStep);
	const shapes = [];

	for (let row = firstRow; row <= lastRow; row++) {
		for (let slot = 0; slot < 2; slot++) {
			const key = seed ^ Math.imul(row * 2 + slot, 0x85ebca77);
			const first = flight(key, pathWidth, baseSpeed);
			const next = flight(key ^ 0x41c64e6d, pathWidth, baseSpeed);
			const pair = first.duration + next.duration;
			const phase = slot * 0.46 + (row & 1) * 0.21 + 0.1 * randomFrom(seed ^ row, 4);
			const elapsed = seconds + first.duration * phase;
			const pairTime = elapsed % pair;
			const alternate = pairTime >= first.duration;
			const current = alternate ? next : first;
			const age = alternate ? pairTime - first.duration : pairTime;
			const cycle = Math.floor(elapsed / pair) * 2 + Number(alternate);
			const variation = key ^ Math.imul(cycle, 0xc2b2ae35);
			const form = forms[Math.floor(randomFrom(variation, 5) * forms.length)];

			const baseRadius = Math.min(preferredScale * form.radius, referenceBound / form.extent);
			const radius = baseRadius * current.size;
			const bound = radius * form.extent;
			const centerX = width + padding - age / current.duration * pathWidth;
			const laneY = height / 2 + ((row + 0.5) * rowStep - height / 2) * current.parallaxRate / baseParallax;
			const centerY = laneY + (width / 2 - centerX) * current.slope;
			const viewY = centerY - scroll * current.parallaxRate;
			if (!inView(centerX, width, bound) || !inView(viewY + overscan, height + 2 * overscan, bound)) continue;

			const spin = age * (0.75 + 0.5 * randomFrom(variation, 6));
			const visibleFraction = Math.min(bound, centerX, width - centerX) / bound;
			const verticalEdge = Math.min(viewY, height - viewY) / bound;
			shapes.push({
				id: `${row}:${slot}:${cycle}`,
				centerX,
				centerY,
				viewY,
				radius,
				extent: form.extent,
				scale: radius / form.radius,
				intersect: form.intersect,
				parallaxRate: current.parallaxRate,
				angleX: randomFrom(variation, 7) * turn + spin * form.spinX,
				// Uniform sine for the middle Euler angle makes the starting orientations uniform.
				angleY: Math.asin(2 * randomFrom(variation, 8) - 1) + spin * form.spinY,
				angleZ: randomFrom(variation, 9) * turn,
				bound,
				verticalPresence: clampOpacity(1 + verticalEdge),
				opacity: clampOpacity((visibleFraction + 0.72) / 0.72),
			});
		}
	}

	// Depth sets a fixed order so passing a screen edge cannot swap which object fades.
	shapes.sort((a, b) => b.parallaxRate - a.parallaxRate);
	for (const [index, shape] of shapes.entries()) {
		for (let front = 0; front < index; front++) {
			const other = shapes[front];
			const distance = Math.hypot(shape.centerX - other.centerX, shape.viewY - other.viewY);
			const overlapDepth = shape.bound + other.bound - distance;
			const smallerDiameter = 2 * Math.min(shape.bound, other.bound);
			const overlap = clampOpacity(overlapDepth / (smallerDiameter + 2 * gap));
			// Projected bounds can overlap even when no glyphs touch. Keep both figures visible.
			const occlusion = maxOverlapFade * other.opacity * other.verticalPresence * overlap;
			shape.opacity = Math.min(shape.opacity, 1 - occlusion);
		}
	}

	return shapes;
}

export function createAsciiScene() {
	let seed = Math.floor(Math.random() * 0x1_0000_0000);
	let initialized = false;

	return function getShapes(width: number, height: number, scroll: number, seconds: number, overscan: number) {
		if (!initialized) {
			// Start with a spaced composition independently of the restored scroll position.
			let bestScore = Infinity;
			const initialSeed = seed;
			for (let attempt = 0; attempt < 64; attempt++) {
				const candidate = initialSeed ^ Math.imul(attempt, 0x9e3779b1);
				const visible = collectShapes(candidate, width, height, 0, 0, overscan)
					.filter(({ opacity, viewY, bound }) => opacity > 0.65 && inView(viewY, height, bound * 0.4));
				const sides = visible.some(({ centerX }) => centerX < width / 2) && visible.some(({ centerX }) => centerX > width / 2);
				const score = Math.min(Math.abs(visible.length - 2), Math.abs(visible.length - 3)) + Number(!sides);
				if (score < bestScore) {
					seed = candidate;
					bestScore = score;
				}
				if (score === 0) break;
			}
			initialized = true;
		}

		return collectShapes(seed, width, height, Math.max(0, scroll), seconds, overscan);
	};
}
