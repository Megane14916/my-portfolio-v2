import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";
import { drawAsciiShape } from "./renderer";
import { createAsciiScene, maxParallax } from "./scene";

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	const updateScene = createAsciiScene();

	return createCanvasEffect(({ context, width, height, seconds }) => {
		const mobile = width < 680;
		const scale = Math.min(width * (mobile ? 0.24 : 0.16), height * 0.29, 236);
		const parallax = Math.tanh(Math.max(0, window.scrollY) / 740) * maxParallax;
		const cell = mobile ? [11, 15] as const : [10, 13] as const;
		const opacity = mobile ? 0.32 : 0.56;
		// A shared scale keeps distances consistent when the viewport changes size.
		const shapes = updateScene({ halfWidth: width / (2 * scale), halfHeight: height / (2 * scale) }, seconds);

		context.font = "12px ui-monospace, monospace";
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
				opacity,
			}, width, height, cell);
		}

		context.globalAlpha = 1;
	}, onError);
}
