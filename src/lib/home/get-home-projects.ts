import { getCollection } from "astro:content";

export async function getHomeProjects() {
	const works = await getCollection("works");

	return works
		.sort((a, b) =>
			Number(b.data.featured) - Number(a.data.featured) ||
			b.data.start.getTime() - a.data.start.getTime() ||
			a.id.localeCompare(b.id),
		)
		.slice(0, 3);
}
