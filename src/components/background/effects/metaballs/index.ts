import { createAnimation } from "../../animation";
import { disposeResources } from "../../cleanup";
import type { BackgroundEffect, BackgroundErrorHandler } from "../../types";

const namespace = "http://www.w3.org/2000/svg";
let filterCount = 0;

function svgElement<K extends keyof SVGElementTagNameMap>(
	name: K, attributes: Record<string, number | string> = {},
) {
	const element = document.createElementNS(namespace, name);
	for (const [attribute, value] of Object.entries(attributes)) {
		element.setAttribute(attribute, String(value));
	}
	return element;
}

const groups = [
	{ x: 0.95, y: 0.17, phase: 0, colors: ["#a6cce7", "#bad3f0", "#b3c7e5"] },
	{ x: 0.05, y: 0.84, phase: 2.8, colors: ["#a3cfc6", "#b5dace", "#a9d6ce"] },
	{ x: 0.96, y: 0.87, phase: 4.2, colors: ["#c2b9e4", "#d2c9ed", "#c6bbe5"] },
];

export default function createMetaballsEffect(onError: BackgroundErrorHandler): BackgroundEffect {
	const svg = svgElement("svg", { focusable: "false" });
	const filterId = "metaballs-filter-" + ++filterCount;
	const filter = svgElement("filter", {
		id: filterId, filterUnits: "userSpaceOnUse", x: -260, y: -200, width: 520, height: 400,
		"color-interpolation-filters": "sRGB",
	});
	filter.append(
		svgElement("feGaussianBlur", { stdDeviation: 11 }),
		svgElement("feColorMatrix", {
			type: "matrix", values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9",
		}),
	);
	const defs = svgElement("defs");
	defs.append(filter);
	svg.append(defs);
	const clusters = groups.map((group, index) => {
		const layer = svgElement("g", { opacity: index === 2 ? 0.25 : 0.36 });
		const surface = svgElement("g", { filter: `url(#${filterId})` });
		const balls = group.colors.map((fill, index) => svgElement("circle", { r: 86 - index * 15, fill }));
		surface.append(...balls);
		layer.append(surface);
		svg.append(layer);
		return { ...group, layer, balls };
	});
	let compact = false;
	let seconds = 0;

	function draw(time: number) {
		seconds = time;
		for (const [index, cluster] of clusters.entries()) {
			if (compact && index === 2) continue;
			const phase = time * 0.26 + cluster.phase;
			const spread = 0.55 + (1 + Math.sin(phase)) * 0.45;
			for (const [ballIndex, ball] of cluster.balls.entries()) {
				if (compact && ballIndex === 2) continue;
				const angle = ballIndex * 2.4 + phase * 0.6;
				ball.setAttribute("cx", String(Math.cos(angle) * 120 * spread));
				ball.setAttribute("cy", String(Math.sin(angle) * 73 * spread));
			}
		}
	}

	const animation = createAnimation(draw, onError);
	return {
		mount(container) {
			container.append(svg);
		},
		resize(width, height) {
			compact = width < 640;
			svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
			const scale = Math.min(width / (compact ? 650 : 1050), height / 730, 1.35);
			for (const [index, { layer, balls, x, y }] of clusters.entries()) {
				layer.style.display = compact && index === 2 ? "none" : "";
				balls[2].style.display = compact ? "none" : "";
				layer.setAttribute("transform", `translate(${width * x}, ${height * y}) scale(${scale})`);
			}
			draw(seconds);
		},
		pause: animation.pause,
		resume: animation.resume,
		destroy() {
			disposeResources(animation.pause, () => svg.remove());
		},
	};
}
