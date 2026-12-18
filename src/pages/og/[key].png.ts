import type { APIRoute } from "astro";
import { getSortedWorks } from "../../data/works";
import { renderPreview } from "../../lib/render-preview";

export async function getStaticPaths() {
	const works = await getSortedWorks();
	return [
		{ key: "site", title: "Web Engineer" },
		{ key: "blog", title: "Blog" },
		{ key: "works", title: "Works" },
		...works.map(({ data }) => ({ key: "work-" + data.slug, title: data.title, emoji: data.emoji })),
	].map(({ key, ...props }) => ({ params: { key }, props }));
}

export const GET: APIRoute = ({ props }) => renderPreview(props.title, props.emoji);
