import { readFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { blogImageHeight as height, blogImageWidth as width } from "../data/blog-og";
import { profile } from "../data/profile";

let assets: Promise<[Buffer, Buffer, string]> | undefined;

export async function renderPreview(title: string, emoji?: string) {
	assets ??= Promise.all([
		readFile("src/assets/blog/NotoSansJP-Regular.otf"),
		readFile("node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff"),
		readFile("src/assets/home/avatar.png", "base64"),
	]);
	const [font, wordmark, avatar] = await assets;
	const icon = emoji && await readFile("public/fluent-emoji/" + emoji + ".png", "base64");
	const units = [...title].reduce((n, char) => n + (char.charCodeAt(0) < 128 ? 0.6 : 1), 0);
	const fontSize = units <= 39 ? 70 : units <= 60 ? 58 : 46;
	const svg = await satori({
		type: "div",
		props: {
			style: { display: "flex", width, height, boxSizing: "border-box", padding: 34, backgroundColor: "#154fff" },
			children: {
				type: "div",
				props: {
					style: {
						display: "flex", flexDirection: "column", justifyContent: "space-between",
						alignItems: "flex-end", width: width - 68, height: height - 68, boxSizing: "border-box", padding: "50px 60px",
						backgroundColor: "white", borderRadius: 42, color: "#101931",
					},
					children: [
						{ type: "div", props: {
							lang: "ja-JP", children: title,
							style: {
								fontFamily: "Noto Sans JP", width: "100%", textAlign: "right", fontSize, lineHeight: 1.3,
								lineClamp: Math.floor(376 / (fontSize * 1.3)), overflow: "hidden",
								overflowWrap: "anywhere", WebkitTextStroke: "1.5px #101931",
							},
						} },
						icon ? { type: "img", props: {
							src: "data:image/png;base64," + icon, width: 108, height: 108,
							style: { position: "absolute", bottom: 50, left: 60 },
						} } : null,
						{ type: "div", props: {
							style: { display: "flex", alignItems: "center", gap: 14, fontFamily: "Space Grotesk",
								fontSize: 48, fontWeight: 700, letterSpacing: "-0.065em", color: "#154fff" },
							children: [
								{ type: "img", props: { src: "data:image/png;base64," + avatar,
									width: 68, height: 68, style: { borderRadius: 34 } } },
								profile.name,
							],
						} },
					],
				},
			},
		},
	}, { width, height, fonts: [{ name: "Noto Sans JP", data: font }, { name: "Space Grotesk", weight: 700, data: wordmark }] });

	return new Response(new Uint8Array(new Resvg(svg).render().asPng()), {
		headers: { "Content-Type": "image/png" },
	});
}
