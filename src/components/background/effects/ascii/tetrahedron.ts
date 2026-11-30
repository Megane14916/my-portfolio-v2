import { dot, type Intersect, type Vector } from "./renderer";

const unit = 1 / Math.sqrt(3);
// A regular tetrahedron inscribed in the unit sphere.
const normals: readonly Vector[] = [
	[-unit, -unit, -unit],
	[-unit, unit, unit],
	[unit, -unit, unit],
	[unit, unit, -unit],
];

export const intersectTetrahedron: Intersect = (origin, direction) => {
	let near = -Infinity;
	let far = Infinity;
	let normal: Vector | undefined;

	for (const face of normals) {
		const gap = 1 / 3 - dot(origin, face);
		const slope = dot(direction, face);
		if (Math.abs(slope) < 1e-6) {
			if (gap < 0) return;
			continue;
		}

		const distance = gap / slope;
		if (slope > 0) {
			far = Math.min(far, distance);
		} else if (distance > near) {
			near = distance;
			normal = face;
		}
		if (near > far) return;
	}

	if (normal) return { distance: near, normal };
};
