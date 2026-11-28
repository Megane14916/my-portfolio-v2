import { getCollection, type CollectionEntry } from "astro:content";

const dateFormat = new Intl.DateTimeFormat("ja-JP", {
	dateStyle: "medium",
	timeZone: "Asia/Tokyo",
});

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
	dateStyle: "long",
	timeStyle: "short",
	timeZone: "Asia/Tokyo",
});

export const formatBlogDate = (date: number) => dateFormat.format(date);
export const formatBlogDateTime = (date: number) => dateTimeFormat.format(date);

function toSlug(text: string) {
	return text
		.normalize("NFKC")
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-|-$/g, "")
		.normalize();
}

async function getPublishedBlogEntriesBySlug() {
	const entries = await getCollection("blog", ({ data }) => !data.draft);
	const bySlug = new Map<string, CollectionEntry<"blog">>();

	for (const entry of entries) {
		const slug = toSlug(entry.data.urlSlug ?? entry.data.title);
		const source = entry.filePath ?? entry.id;

		if (!/[\p{L}]/u.test(slug) || slug === "og") {
			throw new Error(`記事 ${source} の URL を生成できません。文字を含む固有の urlSlug を指定してください。`);
		}
		const duplicate = bySlug.get(slug);
		if (duplicate) {
			throw new Error(`ブログの URL が重複しています。 ${duplicate.filePath ?? duplicate.id} / ${source} に固有の urlSlug を指定してください。`);
		}
		bySlug.set(slug, entry);
	}
	return bySlug;
}

export async function getPublishedBlogPosts() {
	const bySlug = await getPublishedBlogEntriesBySlug();
	return Array.from(bySlug, ([slug, entry]) => ({ entry, slug, date: Date.parse(entry.data.createdAt) }))
		.sort((a, b) => b.date - a.date || a.entry.id.localeCompare(b.entry.id, "en"));
}

let publishedBlogPostIds: Promise<ReadonlyMap<string, string>> | undefined;

export async function getPublishedBlogPostId(slug: string) {
	if (import.meta.env.DEV) {
		return (await getPublishedBlogEntriesBySlug()).get(slug)?.id;
	}

	publishedBlogPostIds ??= getPublishedBlogEntriesBySlug()
		.then((bySlug) => new Map(Array.from(bySlug, ([slug, { id }]) => [slug, id])))
		.catch((error: unknown) => {
			publishedBlogPostIds = undefined;
			throw error;
		});
	return (await publishedBlogPostIds).get(slug);
}
