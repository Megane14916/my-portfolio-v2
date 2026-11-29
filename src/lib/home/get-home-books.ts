import { getCollection } from "astro:content";

export async function getHomeBooks() {
	const books = await getCollection("books");

	// Undated entries keep the order of the reading list.
	return books
		.sort((a, b) => (b.data.readAt ?? "").localeCompare(a.data.readAt ?? ""))
		.slice(0, 3);
}
