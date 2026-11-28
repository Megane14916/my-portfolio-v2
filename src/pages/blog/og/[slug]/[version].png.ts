import { readFile } from "node:fs/promises";
import type { APIRoute, GetStaticPaths } from "astro";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { getPublishedBlogPosts } from "../../../../data/blog";
import { blogImageHeight, blogImageVersion, blogImageWidth } from "../../../../data/blog-og";
import { profile } from "../../../../data/profile";

export const getStaticPaths = (async () => {
	const posts = await getPublishedBlogPosts();
	return posts.map(({ entry, slug }) => ({
		params: { slug, version: blogImageVersion(entry.data.title) },
		props: { title: entry.data.title },
	}));
}) satisfies GetStaticPaths;

let font: Promise<Buffer> | undefined;
const accentWidth = 16;
const horizontalPadding = 78;

export const GET: APIRoute = async ({ props }) => {
	const { title } = props as { title: string };
	font ??= readFile("src/assets/blog/NotoSansJP-Regular.otf");

	const svg = await satori({
		type: "div",
		props: {
			style: {
				display: "flex",
				flexDirection: "column",
				justifyContent: "center",
				gap: 28,
				width: blogImageWidth,
				height: blogImageHeight,
				boxSizing: "border-box",
				borderLeft: `${accentWidth}px solid #2dd4bf`,
				backgroundColor: "#0f172a",
				color: "#f8fafc",
				padding: `56px ${horizontalPadding}px`,
				fontFamily: "Noto Sans JP",
			},
			children: [
				{
					type: "div",
					props: {
						style: { fontSize: 28, color: "#99f6e4" },
						children: profile.name,
					},
				},
				{
					type: "div",
					props: {
						lang: "ja-JP",
						style: {
							width: blogImageWidth - accentWidth - 2 * horizontalPadding,
							fontSize: 62,
							lineHeight: 1.3,
							lineClamp: 4,
							overflow: "hidden",
							overflowWrap: "anywhere",
							textWrap: "balance",
						},
						children: title,
					},
				},
			],
		},
	}, {
		width: blogImageWidth,
		height: blogImageHeight,
		fonts: [{ name: "Noto Sans JP", data: await font, weight: 400, style: "normal" }],
	});

	const png = new Resvg(svg).render().asPng();
	return new Response(new Uint8Array(png), {
		headers: { "Content-Type": "image/png" },
	});
};
