import { getCollection } from "astro:content";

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

export async function getPublishedBlogPosts() {
	const entries = await getCollection("blog", ({ data }) => !data.draft);
	const paths = new Map<string, string>();

	return entries.map((entry) => {
		const slug = toSlug(entry.data.urlSlug ?? entry.data.title);
		const source = entry.filePath ?? entry.id;

		if (!/[\p{L}]/u.test(slug) || slug === "og") {
			throw new Error(`記事 ${source} の URL を生成できません。文字を含む固有の urlSlug を指定してください。`);
		}
		const duplicate = paths.get(slug);
		if (duplicate !== undefined) {
			throw new Error(`ブログの URL が重複しています。 ${duplicate} / ${source} に固有の urlSlug を指定してください。`);
		}
		paths.set(slug, source);

		return { entry, slug, date: Date.parse(entry.data.createdAt) };
	}).sort((a, b) => b.date - a.date || a.entry.id.localeCompare(b.entry.id, "en"));
}
