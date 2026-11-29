import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";
import { intersectCube } from "./cube";
import { drawAsciiShape } from "./renderer";
import { intersectSphere } from "./sphere";

export default function createAsciiEffect(onError: BackgroundErrorHandler) {
	return createCanvasEffect(({ context, width, height, seconds }) => {
		const mobile = width < 680;
		const scroll = 1 - Math.exp(-Math.max(0, window.scrollY) / 680);
		const size = Math.min(width * (mobile ? 0.165 : 0.121), height * 0.21, 160);
		const cell = mobile ? [9, 13] as const : [8, 11] as const;
		const opacity = mobile ? 0.35 : 0.74;

		context.font = "11px ui-monospace, monospace";
		context.textAlign = "center";
		context.textBaseline = "middle";
		context.fillStyle = "#005bff";

		drawAsciiShape(context, {
			intersect: intersectCube,
			centerX: width * (mobile ? 0.81 : 0.79) - scroll * size * 0.38,
			centerY: height * (mobile ? 0.19 : 0.3) - scroll * size * 0.4,
			radius: size,
			extent: 1.29,
			angleX: -0.37 + seconds * 0.13 + scroll * 0.3,
			angleY: 0.58 + seconds * 0.19,
			opacity,
		}, width, height, cell);

		drawAsciiShape(context, {
			intersect: intersectSphere,
			centerX: width * (mobile ? 0.84 : 0.89) + scroll * size * 0.08,
			centerY: height * (mobile ? 0.61 : 0.62) - scroll * size * 0.19,
			radius: size * 0.59,
			extent: 1,
			angleX: 0.42 - seconds * 0.12,
			angleY: -0.2 - seconds * 0.16 + scroll * 0.4,
			opacity: opacity * 0.88,
		}, width, height, cell);

		context.globalAlpha = 1;
	}, onError);
}
