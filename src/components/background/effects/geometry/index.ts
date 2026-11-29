import { createCanvasEffect } from "../../canvas-effect";
import type { BackgroundErrorHandler } from "../../types";

const fullCircle = 2 * Math.PI;

export default function createGeometryEffect(onError: BackgroundErrorHandler) {
	return createCanvasEffect(({ context, width, height, seconds, pointer }) => {
		const compact = width < 640;
		const radius = Math.min(width * (compact ? 0.49 : 0.23), height * 0.42, 380);
		const samples = compact ? 220 : 360;
		const layers = compact ? 7 : 13;
		const petal = 0.2 + Math.sin(seconds * 0.33) * 0.05 + pointer.y * 0.045;
		const phase = seconds * 0.19 + pointer.x * 0.28;

		function drawRosette(x: number, y: number, size: number, color: string, offset: number) {
			context.strokeStyle = color;
			context.lineWidth = 1;
			for (let layer = 0; layer < layers; layer++) {
				const scale = size * (0.4 + layer * 0.05);
				const rotation = phase + offset + layer * 0.045;
				context.beginPath();
				for (let sample = 0; sample <= samples; sample++) {
					const angle = (sample / samples) * fullCircle;
					const wave = 1 + petal * Math.cos(6 * angle + rotation);
					const px = x + scale * wave * Math.cos(angle + rotation);
					const py = y + scale * wave * Math.sin(angle + rotation);
					if (sample === 0) context.moveTo(px, py);
					else context.lineTo(px, py);
				}
				context.closePath();
				context.stroke();
			}
		}

		drawRosette(width * 0.98, height * 0.22, radius, "#6088ac37", 0);
		drawRosette(width * 0.03, height * 0.88, radius * 0.83, "#448f7b2c", 1.6);
	}, onError);
}
