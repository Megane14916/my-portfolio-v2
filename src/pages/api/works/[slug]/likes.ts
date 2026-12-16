import { createLikesHandler } from "../../../../lib/likes";
import { getCollection } from "astro:content";

export const prerender = false;

const handleLikes = createLikesHandler("/api/works/", async (slug) => {
	const work = (await getCollection("works")).find(entry => entry.data.slug === slug);
	return work ? `works:${work.id}` : undefined;
});

export const GET = handleLikes;
export const HEAD = handleLikes;
export const PUT = handleLikes;
export const DELETE = handleLikes;
export const ALL = handleLikes;
