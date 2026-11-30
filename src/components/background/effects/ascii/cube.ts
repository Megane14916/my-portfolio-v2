import type { Intersect, Vector } from "./renderer";

const halfSide = 0.74;

export const intersectCube: Intersect = (origin, direction) => {
	let near = -Infinity;
	let far = Infinity;
	let visibleAxis = 0;

	for (let axis = 0; axis < 3; axis++) {
		const position = origin[axis];
		const velocity = direction[axis];
		if (Math.abs(velocity) < 1e-6) {
			if (Math.abs(position) > halfSide) return;
			continue;
		}

		const first = (-halfSide - position) / velocity;
		const second = (halfSide - position) / velocity;
		const entry = Math.min(first, second);
		if (entry > near) {
			near = entry;
			visibleAxis = axis;
		}
		far = Math.min(far, Math.max(first, second));
		if (near > far) return;
	}

	const normal: [number, number, number] = [0, 0, 0];
	normal[visibleAxis] = -Math.sign(direction[visibleAxis]);
	const point: Vector = [
		origin[0] + direction[0] * near,
		origin[1] + direction[1] * near,
		origin[2] + direction[2] * near,
	];
	const edge = Math.abs(point[(visibleAxis + 1) % 3]) > 0.66 || Math.abs(point[(visibleAxis + 2) % 3]) > 0.66;
	return { distance: near, normal, texture: edge ? 0.1 : 0 };
};
