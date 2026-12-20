import type { APIRoute, GetStaticPaths } from "astro";
import { getPublishedBlogPosts } from "../../../../data/blog";
import { blogImageVersion } from "../../../../data/blog-og";
import { renderPreview } from "../../../../lib/render-preview";

export const getStaticPaths = (async () => {
	const posts = await getPublishedBlogPosts();
	return posts.map(({ entry, slug }) => ({
		params: { slug, version: blogImageVersion(entry.data.title) },
		props: { title: entry.data.title },
	}));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => renderPreview(props.title);
