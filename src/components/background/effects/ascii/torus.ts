import { dot, type Intersect, type Vector } from "./renderer";

const ringRadius = 0.7;
const tubeRadius = 0.3;
const surfaceThreshold = 0.006;

export const intersectTorus: Intersect = (origin, direction) => {
	const projection = dot(origin, direction);
	const discriminant = projection ** 2 - dot(origin, origin) + 1;
	if (discriminant < 0) return;

	// Trace the tube only while the ray is inside the torus's bounding sphere.
	const halfChord = Math.sqrt(discriminant);
	let distance = -projection - halfChord;
	const exit = -projection + halfChord;

	for (let step = 0; step < 28 && distance <= exit; step++) {
		const x = origin[0] + direction[0] * distance;
		const y = origin[1] + direction[1] * distance;
		const z = origin[2] + direction[2] * distance;
		const ringDistance = Math.sqrt(x * x + y * y);
		const radialOffset = ringDistance - ringRadius;
		const tubeDistance = Math.sqrt(radialOffset * radialOffset + z * z);
		const gap = tubeDistance - tubeRadius;

		if (gap <= surfaceThreshold) {
			const radialNormal = radialOffset / (ringDistance * tubeDistance);
			const normal: Vector = [x * radialNormal, y * radialNormal, z / tubeDistance];
			return { distance, normal };
		}

		distance += gap;
	}
};
