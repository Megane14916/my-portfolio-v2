import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";

const vertices = [
	[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
	[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
];
const edges = [
	[0, 1], [1, 2], [2, 3], [3, 0],
	[4, 5], [5, 6], [6, 7], [7, 4],
	[0, 4], [1, 5], [2, 6], [3, 7],
];
const glyphs = ".,:;+*#@";

function drawCube(
	context: CanvasRenderingContext2D, centerX: number, centerY: number,
	size: number, angleX: number, angleY: number,
) {
	const sineX = Math.sin(angleX);
	const cosineX = Math.cos(angleX);
	const sineY = Math.sin(angleY);
	const cosineY = Math.cos(angleY);
	const projected = vertices.map(([x, y, z]) => {
		const rotatedY = y * cosineX - z * sineX;
		const rotatedZ = y * sineX + z * cosineX;
		const depth = rotatedZ * cosineY - x * sineY;
		const perspective = size / (4.8 - depth);
		return {
			x: centerX + (x * cosineY + rotatedZ * sineY) * perspective,
			y: centerY + rotatedY * perspective,
			depth,
		};
	});

	const cells = new Map<string, { x: number; y: number; depth: number }>();
	for (const [start, end] of edges) {
		const a = projected[start];
		const b = projected[end];
		const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
		for (let step = 0; step <= steps; step++) {
			const amount = step / steps;
			const x = Math.round((a.x + (b.x - a.x) * amount) / 8) * 8;
			const y = Math.round((a.y + (b.y - a.y) * amount) / 11) * 11;
			const depth = a.depth + (b.depth - a.depth) * amount;
			const key = x + ":" + y;
			if (depth > (cells.get(key)?.depth ?? -Infinity)) cells.set(key, { x, y, depth });
		}
	}

	for (const { x, y, depth } of cells.values()) {
		context.globalAlpha = 0.15 + (depth + 1.75) * 0.09;
		const index = Math.min(glyphs.length - 1, Math.max(0, Math.floor((depth + 1.75) * 2.2)));
		context.fillText(glyphs[index], x, y);
	}
}

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	return createCanvasEffect(({ context, width, height, seconds, pointer }) => {
		const compact = width < 640;
		const size = Math.min(width * (compact ? 0.55 : 0.37), height * 0.65, 400);
		context.font = "12px ui-monospace, monospace";
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#456a94";
		drawCube(context, width * 0.91, height * 0.27, size, seconds * 0.17 + pointer.y * 0.22, seconds * 0.23 + pointer.x * 0.27);
		if (!compact) {
			context.fillStyle = "#3e7a76";
			drawCube(context, width * 0.08, height * 0.76, size * 0.82, 1 - seconds * 0.19, 0.5 + seconds * 0.25);
		}
		context.globalAlpha = 1;
	}, onError);
}
