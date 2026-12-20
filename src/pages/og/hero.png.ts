import type { APIRoute } from "astro";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { aspect, center, createFrames, ramp, side } from "../../components/background/effects/frames";
import { profile } from "../../data/profile";
import { previewAssets } from "../../lib/render-preview";

// Freeze a few frames from the live background, leaving the middle clear for the wordmark.
async function field(wordmark: Buffer) {
	// Convert each character to a vector once instead of shaping thousands of text runs.
	const symbols = await Promise.all([...ramp].map(async (char, index) => {
		const svg = await satori({
			type: "div", props: {
				style: { display: "flex", width: 100, height: 127, alignItems: "center",
					justifyContent: "center", fontSize: 132, fontWeight: 700, color: "#2457ff" },
				children: char,
			},
		}, { width: 100, height: 127, fonts: [{ name: "Space Grotesk", weight: 700, data: wordmark }] });
		const path = svg.match(/<path [^>]+\/>/g)?.at(-1);
		if (!path) throw new Error("Missing ASCII glyph " + char);
		return `<g id="tone${index + 1}" opacity="${0.46 + index * 0.06}">${path}</g>`;
	}));
	const frame = createFrames();
	function solid(form: Parameters<typeof frame>[0], pose: number, x: number, y: number, step: number, opacity: number) {
		const glyphs: string[] = [];
		frame(form, pose).forEach((tone, i) => {
			if (!tone) return;
			const col = i % side - center;
			const row = Math.floor(i / side) - center;
			glyphs.push(`<use href="#tone${tone}" x="${col * 100}" y="${row * aspect * 100}"/>`);
		});
		return `<g opacity="${opacity}" transform="translate(${x} ${y}) scale(${step / 100})">${glyphs.join("")}</g>`;
	}

	return `<defs>
		<pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse">
			<circle cx="13" cy="13" r="1.35" fill="#cddaff"/>
		</pattern>
		${symbols.join("")}
	</defs>
	<rect width="1200" height="630" fill="#fbfcff"/>
	<rect width="1200" height="630" fill="url(#dots)"/>
	${solid("ring", 4, 118, 115, 8.3, 0.66)}
	${solid("ball", 34, 693, 56, 3.9, 0.38)}
	${solid("box", 32, 1080, 110, 7.3, 0.72)}
	${solid("box", 85, 169, 529, 5.7, 0.56)}
	${solid("saturn", 0, 1025, 521, 8.4, 0.78)}`;
}

export const GET: APIRoute = async () => {
	const [, wordmark, avatar] = await previewAssets();
	const svg = await satori({
		type: "div", props: {
			style: {
				display: "flex", alignItems: "center", justifyContent: "center", gap: 44,
				width: 1200, height: 630, fontWeight: 700, color: "#101528",
			},
			children: [
				{ type: "img", props: {
					src: "data:image/png;base64," + avatar, width: 208, height: 208,
					style: { borderRadius: 104, border: "7px solid white", boxSizing: "border-box" },
				} },
				{ type: "div", props: {
					style: { display: "flex", flexDirection: "column", gap: 20 },
					children: [
						{ type: "div", props: {
							style: { fontSize: 166, letterSpacing: "-0.065em", lineHeight: 1 },
							children: profile.name,
						} },
						{ type: "div", props: {
							style: { fontSize: 46, letterSpacing: "-0.025em", color: "#154fff" },
							children: ">_ " + profile.role,
						} },
					],
				} },
			],
		},
	}, { width: 1200, height: 630, fonts: [{ name: "Space Grotesk", weight: 700, data: wordmark }] });
	const background = await field(wordmark);
	const scene = svg.replace(/<svg[^>]*>/, tag => tag + background);
	const png = new Resvg(scene).render().asPng();
	return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
