// Parallel tracks form a continuous field. Each depth has its own spacing,
// velocity and vertical scroll rate, but all the tracks share one slope.
const layers = [
	{ offset: 0, spacing: 0.52, origin: 0.16, scale: 1.08, rate: 0.96, formOffset: 3 },
	{ offset: 0.65, spacing: 0.33, origin: 0.185, scale: 0.73, rate: 0.54, formOffset: 9 },
	// Closer spacing keeps both sides populated as larger forms pass behind the profile.
	{ offset: 0.32, spacing: 0.315, origin: 0.17, scale: 0.43, rate: 0.19, formOffset: 8 },
	{ offset: 0.48, spacing: 0.41, origin: 0.29, scale: 0, rate: 0.12, formOffset: 0 },
];

// Every ten arrivals on a track contain three of each solid and one Saturn.
// Keep the sequence tied to world coordinates so it survives scroll and resize.
const forms = [
	"ring", "box", "ball", "saturn", "ring", "box", "ball", "ring", "box", "ball",
] as const;

export interface Figure {
	id: string;
	form: typeof forms[number] | "plus";
	x: number;
	y: number;
	radius: number;
	rate: number;
	phase: number;
	opacity: number;
}

export function scene(width: number, height: number, seconds: number, scroll: number, overscan = 0) {
	// Keep the same number of tracks and columns per viewport as at 1440 × 900.
	const pitch = height * 0.65;
	const slope = pitch / width;
	const size = Math.min(width * 0.125, height * 0.15, Math.sqrt(width * height) * 0.091);
	const speed = width * 0.037;
	const figures: Figure[] = [];

	for (const [depth, layer] of layers.entries()) {
		const { scale, rate } = layer;
		const radius = scale ? size * scale : 7;
		const margin = radius * 1.35 + 4;
		const buffer = overscan * rate;
		const spacing = width * layer.spacing;
		const top = (0.51 + layer.offset) * pitch - scroll * rate;
		// Solve y = intercept - slope * x for the rows that meet the viewport.
		const firstRow = Math.ceil((-margin * (1 + slope) - top - buffer) / pitch);
		const lastRow = Math.floor((height + buffer + margin + (width + margin) * slope - top) / pitch);
		for (let row = firstRow; row <= lastRow; row++) {
			const intercept = top + row * pitch;
			const origin = width * layer.origin + row * spacing * 0.43 - seconds * speed * rate;
			// Index by world coordinates so a new column enters from the right
			// without recycling or changing any figure that's still on screen.
			const first = Math.ceil((-margin - origin) / spacing);
			const last = Math.floor((width + margin - origin) / spacing);
			for (let column = first; column <= last; column++) {
				const x = origin + column * spacing;
				const y = intercept - slope * x;
				if (y < -margin - buffer || y > height + margin + buffer) continue;
				// Stagger neighboring rows so rare forms don't arrive together.
				const index = column - 3 * row + layer.formOffset;
				const form = scale ? forms[(index % forms.length + forms.length) % forms.length] : "plus";

				// Scrolling can bring separate tracks together. Dim the rear object
				// continuously instead of jumping to a different path.
				let opacity = 0.54 + 0.52 * rate;
				for (const front of figures) {
					if (front.rate === rate) continue;
					const distance = Math.hypot(x - front.x, y - front.y);
					const separation = Math.max(0, (distance - front.radius) / (radius + 12));
					opacity = Math.min(opacity, 0.08 + separation);
				}

				figures.push({
					id: `${depth}:${row}:${column}`, form, x, y, radius, rate, opacity,
					phase: column * 2.4 + row * 1.3 - depth * 1.7,
				});
			}
		}
	}
	return figures;
}
