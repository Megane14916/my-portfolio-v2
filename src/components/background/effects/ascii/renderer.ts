export type Vector = readonly [number, number, number];

interface Surface {
	distance: number;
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

function glyphAt(ink: number, column: number, row: number, minimumBand: number) {
	const band = glyphBands[Math.max(minimumBand, Math.round(ink * (glyphBands.length - 1)))];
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
	[cellWidth, cellHeight]: readonly [number, number], lightOffset: Vector,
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
	const lightHeight = lightOffset[2] / radius;
	const light = toLocal(lightOffset[0] / radius, lightOffset[1] / radius, lightHeight);
	const bound = radius * extent;
	// The lightest glyph band can lose its tiny dots at small font sizes.
	const minimumBand = cellWidth < 4 ? 1 : 0;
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

			const towardLight: Vector = [
				light[0] - origin[0] - direction[0] * hit.distance,
				light[1] - origin[1] - direction[1] * hit.distance,
				light[2] - origin[2] - direction[2] * hit.distance,
			];
			const distanceSquared = dot(towardLight, towardLight);
			const inverseDistance = 1 / Math.sqrt(distanceSquared);
			const diffuse = Math.max(0, dot(hit.normal, towardLight) * inverseDistance);
			// The highlight uses the halfway direction between this light and the viewer.
			const halfwayLength = Math.sqrt(2 - 2 * dot(towardLight, direction) * inverseDistance);
			const highlight = diffuse > 0 ? Math.max(0, (diffuse - dot(hit.normal, direction)) / halfwayLength) ** 8 : 0;
			const intensity = 0.82 + 0.18 * Math.min(1, lightHeight ** 2 / distanceSquared);
			const lightness = 0.13 + intensity * (0.70 * diffuse + 0.20 * highlight) + 0.35 * (hit.texture ?? 0);
			// Sparse, pale glyphs look lit on white; dense blue glyphs read as shadow.
			const ink = Math.min(1, Math.max(0, 1 - lightness));
			context.globalAlpha = opacity * Math.min(1, 0.84 + 0.32 * ink * ink);
			context.fillText(glyphAt(ink, column, row, minimumBand), centerX + x, centerY + y);
		}
	}
}
