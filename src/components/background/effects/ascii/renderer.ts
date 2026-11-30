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
	angleZ: number;
	opacity: number;
}

const glyphBands = [
	".,'`",
	":;!|",
	"-_/~",
	"=+<>",
	"xv^+",
	"*xo0",
	"XsK9",
	"#8R&",
	"%#&B",
	"@WMB",
];

function glyphAt(ink: number, column: number, row: number) {
	const band = glyphBands[Math.round(ink * (glyphBands.length - 1))];
	// Hash shape-local coordinates so each cell keeps its variation while the shape drifts.
	const cell = Math.imul(column, 0x1f123bb5) ^ Math.imul(row, 0x5f356495);
	const hash = Math.imul(cell ^ (cell >>> 16), 0x45d9f3b);
	return band[((hash ^ (hash >>> 16)) >>> 0) % band.length];
}

export function dot(a: Vector, b: Vector) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function drawAsciiShape(
	context: CanvasRenderingContext2D, shape: Shape, width: number, height: number,
	[cellWidth, cellHeight]: readonly [number, number],
) {
	const { intersect, centerX, centerY, radius, extent, angleX, angleY, angleZ, opacity } = shape;
	const sinX = Math.sin(angleX);
	const cosX = Math.cos(angleX);
	const sinY = Math.sin(angleY);
	const cosY = Math.cos(angleY);
	const sinZ = Math.sin(angleZ);
	const cosZ = Math.cos(angleZ);
	const toLocal = (x: number, y: number, z: number): Vector => {
		const rolledX = x * cosZ + y * sinZ;
		const rolledY = y * cosZ - x * sinZ;
		const rotatedZ = rolledX * sinY + z * cosY;
		return [
			rolledX * cosY - z * sinY,
			rolledY * cosX + rotatedZ * sinX,
			rotatedZ * cosX - rolledY * sinX,
		];
	};
	const direction = toLocal(0, 0, -1);
	const keyLight = toLocal(-0.60, -0.45, 0.66);
	const fillLight = toLocal(0.46, 0.30, 0.835);
	const highlightDirection = toLocal(-0.33, -0.25, 0.91);
	const bound = radius * extent;
	const firstColumn = Math.max(Math.ceil(-bound / cellWidth - 0.5), Math.floor(-centerX / cellWidth));
	const lastColumn = Math.min(Math.ceil(bound / cellWidth - 0.5), Math.ceil((width - centerX) / cellWidth));
	const firstRow = Math.max(Math.ceil(-bound / cellHeight - 0.5), Math.floor(-centerY / cellHeight));
	const lastRow = Math.min(Math.ceil(bound / cellHeight - 0.5), Math.ceil((height - centerY) / cellHeight));

	for (let row = firstRow; row < lastRow; row++) {
		const y = (row + 0.5) * cellHeight;
		for (let column = firstColumn; column < lastColumn; column++) {
			const x = (column + 0.5) * cellWidth;
			const origin = toLocal(x / radius, y / radius, 3);
			const hit = intersect(origin, direction);
			if (!hit) continue;

			const diffuse = Math.max(0, dot(hit.normal, keyLight));
			const fill = Math.max(0, dot(hit.normal, fillLight));
			const highlight = Math.max(0, dot(hit.normal, highlightDirection)) ** 8;
			const lightness = 0.12 + 0.62 * diffuse + 0.11 * fill + 0.24 * highlight + 0.35 * (hit.texture ?? 0);
			// Sparse, pale glyphs look lit on white; dense blue glyphs read as shadow.
			const ink = Math.min(1, Math.max(0, 1 - lightness));
			context.globalAlpha = opacity * Math.min(1, 0.42 + 1.14 * ink * ink);
			context.fillText(glyphAt(ink, column, row), centerX + x, centerY + y);
		}
	}
}
