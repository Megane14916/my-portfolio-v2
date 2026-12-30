import { aspect, center, ramp, side } from "./frames";

// Rasterize the ten glyphs once per pixel size. Stack them vertically so each
// character is a contiguous block of pixels, including its transparent padding.
function glyphs(width: number, height: number) {
	const strip = document.createElement("canvas");
	strip.width = width;
	strip.height = (ramp.length + 1) * height;
	const ctx = strip.getContext("2d");
	if (!ctx) throw new Error("Could not create the ASCII glyphs.");
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#2457ff";
	ctx.font = `${width * 1.54}px Consolas, monospace`;
	for (let i = 0; i < ramp.length; i++) {
		ctx.globalAlpha = 0.4 + 0.06 * (i + 1);
		ctx.fillText(ramp[i], width / 2, (i + 1.5) * height, width);
	}
	return new Uint32Array(ctx.getImageData(0, 0, width, strip.height).data.buffer);
}

export function createRenderer(radius: number, cells: number) {
	// Scale the glyphs, keeping the entire projected grid even on small screens.
	const step = radius / cells;
	const half = Math.floor(1.2 * cells);
	const columns = half * 2 + 1;
	const rows = Math.ceil(half / aspect) * 2 + 1;
	const width = Math.max(4, Math.round(step * Math.min(3, devicePixelRatio)));
	const height = Math.round(width * aspect);
	const atlas = glyphs(width, height);
	const image = new ImageData(columns * width, rows * height);
	const pixels = new Uint32Array(image.data.buffer);
	const indices = new Uint16Array(rows * columns);
	for (let i = 0; i < indices.length; i++) {
		const x = (i % columns) - half;
		const y = Math.floor(i / columns) - Math.floor(rows / 2);
		indices[i] = (center + y) * side + center + x;
	}

	function draw(ctx: CanvasRenderingContext2D, tones: Uint8Array) {
		pixels.fill(0);
		for (let i = 0; i < indices.length; i++) {
			const tone = tones[indices[i]];
			if (!tone) continue;
			let src = tone * width * height;
			let dest = Math.floor(i / columns) * height * image.width + (i % columns) * width;
			for (let y = 0; y < height; y++) {
				for (let x = 0; x < width; x++) pixels[dest + x] = atlas[src++];
				dest += image.width;
			}
		}
		ctx.putImageData(image, 0, 0);
	}
	return { width: columns * step, height: rows * step * aspect, image, draw };
}
