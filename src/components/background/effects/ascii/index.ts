import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";
import { drawAsciiShape } from "./renderer";
import { createAsciiScene } from "./scene";

const desktopScale = 228;
const maxCanvasPixels = 6_000_000;

function asciiPixelRatio(width: number, height: number) {
	return Math.min(window.devicePixelRatio, Math.sqrt(maxCanvasPixels / (width * height)));
}

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	const getShapes = createAsciiScene();

	return createCanvasEffect(({ context, width, height, seconds }) => {
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#005bff";

		for (const { scale, ...shape } of getShapes(width, height, window.scrollY, seconds)) {
			// Keep the desktop number of glyphs across each shape at every size.
			const glyphScale = scale / desktopScale;
			context.font = `${12 * glyphScale}px ui-monospace, monospace`;
			drawAsciiShape(context, shape, width, height, [10 * glyphScale, 13 * glyphScale]);
		}

		context.globalAlpha = 1;
	}, onError, asciiPixelRatio);
}
