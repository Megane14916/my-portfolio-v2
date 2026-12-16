import { getCollection } from "astro:content";

export async function getSortedWorks() {
	return (await getCollection("works")).sort((a, b) =>
		b.data.start.getTime() - a.data.start.getTime() || a.id.localeCompare(b.id),
	);
}
