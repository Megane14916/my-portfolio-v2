import { dot, type Intersect, type Vector } from "./renderer";

export const intersectSphere: Intersect = (origin, direction) => {
	const projection = dot(origin, direction);
	const discriminant = projection ** 2 - dot(origin, origin) + 1;
	if (discriminant < 0) return;

	const distance = -projection - Math.sqrt(discriminant);
	const normal: Vector = [
		origin[0] + direction[0] * distance,
		origin[1] + direction[1] * distance,
		origin[2] + direction[2] * distance,
	];
	const longitude = Math.atan2(normal[2], normal[0]);
	const latitude = Math.asin(Math.max(-1, Math.min(1, normal[1])));
	const texture = 0.1 * Math.sin(longitude * 7) * Math.cos(latitude * 9);
	return { normal, texture };
};
