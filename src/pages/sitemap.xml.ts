import type { APIRoute } from "astro";
import { getPublishedBlogPosts } from "../data/blog";
import { blogPostPath } from "../data/blog-urls";
import { getSortedWorks } from "../data/works";

export const GET: APIRoute = async ({ site }) => {
	const [posts, works] = await Promise.all([getPublishedBlogPosts(), getSortedWorks()]);
	const paths = [
		"/", "/about/", "/activity-privacy/", "/works/", "/blog/",
		...works.map(({ data }) => `/works/${encodeURIComponent(data.slug)}/`),
		...posts.map(({ slug }) => blogPostPath(slug)),
	];
	const urls = paths.map(path => `  <url><loc>${new URL(path, site).href}</loc></url>`);
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
