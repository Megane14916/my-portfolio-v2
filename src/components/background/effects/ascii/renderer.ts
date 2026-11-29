export type Vector = readonly [number, number, number];

interface Surface {
	normal: Vector;
	texture?: number;
}

export type Intersect = (origin: Vector, direction: Vector) => Surface | undefined;

interface Shape {
	intersect: Intersect;
	centerX: number;
	centerY: number;
	radius: number;
	extent: number;
	angleX: number;
	angleY: number;
	opacity: number;
}

const glyphs = ".:+*xX%#@";

export function dot(a: Vector, b: Vector) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function drawAsciiShape(
	context: CanvasRenderingContext2D, shape: Shape, width: number, height: number,
	[cellWidth, cellHeight]: readonly [number, number],
) {
	const { intersect, centerX, centerY, radius, extent, angleX, angleY, opacity } = shape;
	const sinX = Math.sin(angleX);
	const cosX = Math.cos(angleX);
	const sinY = Math.sin(angleY);
	const cosY = Math.cos(angleY);
	const toLocal = (x: number, y: number, z: number): Vector => {
		const rotatedZ = x * sinY + z * cosY;
		return [
			x * cosY - z * sinY,
			y * cosX + rotatedZ * sinX,
			rotatedZ * cosX - y * sinX,
		];
	};
	const direction = toLocal(0, 0, -1);
	const light = toLocal(-0.37, -0.04, 0.93);
	const bound = radius * extent;
	const firstColumn = Math.max(0, Math.floor((centerX - bound) / cellWidth));
	const lastColumn = Math.min(Math.ceil(width / cellWidth), Math.ceil((centerX + bound) / cellWidth));
	const firstRow = Math.max(0, Math.floor((centerY - bound) / cellHeight));
	const lastRow = Math.min(Math.ceil(height / cellHeight), Math.ceil((centerY + bound) / cellHeight));

	for (let row = firstRow; row < lastRow; row++) {
		const y = (row + 0.5) * cellHeight;
		for (let column = firstColumn; column < lastColumn; column++) {
			const x = (column + 0.5) * cellWidth;
			const origin = toLocal((x - centerX) / radius, (y - centerY) / radius, 3);
			const hit = intersect(origin, direction);
			if (!hit) continue;

			const lighting = 0.46 + 0.32 * dot(hit.normal, light) + (hit.texture ?? 0);
			const tone = Math.min(1, Math.max(0, lighting));
			const glyph = glyphs[Math.round(tone * (glyphs.length - 1))];
			context.globalAlpha = opacity * (0.52 + 0.45 * tone);
			context.fillText(glyph, x, y);
		}
	}
}
