import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";
import { intersectCube } from "./cube";
import { drawAsciiShape } from "./renderer";
import { intersectSphere } from "./sphere";
import { intersectTetrahedron } from "./tetrahedron";

const forms = {
	cube: { intersect: intersectCube, extent: 1.29, scale: 1, spinX: 0.13, spinY: 0.19 },
	sphere: { intersect: intersectSphere, extent: 1, scale: 0.76, spinX: -0.12, spinY: -0.16 },
	tetrahedron: { intersect: intersectTetrahedron, extent: 1, scale: 1.08, spinX: 0.23, spinY: -0.17 },
};
const kinds = ["cube", "sphere", "tetrahedron"] as const;

interface ObjectInFlight {
	kind: typeof kinds[number];
	x: number;
	y: number;
	start: number;
	size: number;
	speed: number;
	tilt: number;
	rotation: number;
}

function randomBetween(min: number, max: number) {
	return min + Math.random() * (max - min);
}

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	let objects: ObjectInFlight[] | undefined;
	let nextSpawn = randomBetween(4, 8);

	return createCanvasEffect(({ context, width, height, seconds }) => {
		const mobile = width < 680;
		const size = Math.min(width * (mobile ? 0.24 : 0.16), height * 0.29, 236);
		const maxParallax = size * 0.6;
		const parallax = Math.tanh(Math.max(0, window.scrollY) / 740) * maxParallax;
		const cell = mobile ? [11, 15] as const : [10, 13] as const;
		const opacity = mobile ? 0.32 : 0.56;
		objects ??= [
			{ kind: "cube", x: 0.79, y: mobile ? 0.21 : 0.31, start: 0, size: 1, speed: 0.93, tilt: -0.37, rotation: 0.58 },
			{ kind: "sphere", x: 0.88, y: 0.67, start: 0, size: 1, speed: 0.76, tilt: 0.42, rotation: -0.2 },
			{ kind: "tetrahedron", x: mobile ? 0.23 : 0.53, y: mobile ? 0.88 : 0.23, start: 0, size: 1, speed: 1.12, tilt: 0.22, rotation: 0.15 },
		];

		context.font = "12px ui-monospace, monospace";
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#005bff";

		for (let index = objects.length - 1; index >= 0; index--) {
			const object = objects[index];
			const form = forms[object.kind];
			const age = seconds - object.start;
			const travel = age * object.speed;
			const x = (object.x - travel * 0.036) * width;
			const y = (object.y + travel * 0.024) * height;
			const radius = size * form.scale * object.size;
			const bound = radius * form.extent;

			// The most upward scroll offset still cannot bring a retired shape back.
			if (x + bound < 0 || y - bound - maxParallax > height) {
				objects.splice(index, 1);
				continue;
			}

			drawAsciiShape(context, {
				intersect: form.intersect,
				centerX: x,
				centerY: y - parallax * Math.min(1, object.speed),
				radius,
				extent: form.extent,
				angleX: object.tilt + age * form.spinX,
				angleY: object.rotation + age * form.spinY,
				opacity,
			}, width, height, cell);
		}

		context.globalAlpha = 1;

		if (seconds >= nextSpawn && objects.length < 4) {
			const kind = kinds[Math.floor(Math.random() * kinds.length)];
			const form = forms[kind];
			const variation = randomBetween(0.89, 1.12);
			objects.push({
				kind,
				x: 1 + (size * form.scale * variation * form.extent + cell[0]) / width,
				y: randomBetween(0.12, 0.69),
				start: seconds,
				size: variation,
				speed: randomBetween(0.78, 1.32),
				tilt: randomBetween(-0.8, 0.8),
				rotation: randomBetween(0, 2 * Math.PI),
			});
			nextSpawn = seconds + randomBetween(5, 9);
		}
	}, onError);
}
