import { getCollection } from "astro:content";

export async function getHomeBooks() {
	const books = await getCollection("books");

	return books
		.sort((a, b) =>
			(b.data.readAt ?? "").localeCompare(a.data.readAt ?? "") ||
			(a.data.order ?? Number.MAX_SAFE_INTEGER) - (b.data.order ?? Number.MAX_SAFE_INTEGER),
		)
		.slice(0, 3);
}
