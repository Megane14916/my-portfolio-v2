import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";
import { drawAsciiShape } from "./renderer";
import { createAsciiScene, maxParallax } from "./scene";

const desktopScale = 228;
const maxCanvasPixels = 6_000_000;

function asciiPixelRatio(width: number, height: number) {
	return Math.min(window.devicePixelRatio, Math.sqrt(maxCanvasPixels / (width * height)));
}

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	const updateScene = createAsciiScene();

	return createCanvasEffect(({ context, width, height, seconds }) => {
		const mobile = width < 680;
		const scale = Math.min(width * (mobile ? 0.24 : 0.16), height * 0.29, 236);
		const parallax = Math.tanh(Math.max(0, window.scrollY) / 740) * maxParallax;
		// Keep the desktop number of glyphs across each shape at every size.
		const glyphScale = scale / desktopScale;
		const cell = [10 * glyphScale, 13 * glyphScale] as const;
		// A shared scale keeps distances consistent when the viewport changes size.
		const shapes = updateScene({ halfWidth: width / (2 * scale), halfHeight: height / (2 * scale) }, seconds);

		context.font = `${12 * glyphScale}px ui-monospace, monospace`;
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#005bff";

		for (const { x, y, radius, extent, intersect, angleX, angleY, depth } of shapes) {
			drawAsciiShape(context, {
				intersect,
				centerX: width * 0.5 + x * scale,
				centerY: height * 0.5 + (y - parallax * depth) * scale,
				radius: radius * scale,
				extent,
				angleX,
				angleY,
			}, width, height, cell);
		}

		context.globalAlpha = 1;
	}, onError, asciiPixelRatio);
}
