import { statSync } from "node:fs";
import { defineCollection } from "astro:content";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

const workSchema = z.object({
	categories: z.array(z.string().min(1)).min(1),
	color: z.enum(["blue", "sky", "ink", "white", "slate"]).default("white"),
	title: z.string(),
	slug: z.string(),
	emoji: z.string().refine(
		(name) => /^[a-z0-9-]+$/.test(name) &&
			statSync(new URL(`../public/fluent-emoji/${name}.png`, import.meta.url), { throwIfNoEntry: false })?.isFile(),
		"public/fluent-emoji にある PNG のファイル名を拡張子なしで指定してください。",
	).default("file-folder"),
	start: z.coerce.date(),
	end: z.coerce.date().optional(),
	description: z.string(),
	skills: z.array(z.string()),
	github: z.union([z.url().transform(url => [url]), z.array(z.url())]).default([]),
	website: z.url().optional(),
	featured: z.boolean().default(false),
	thumbnail: z.string().optional(),
});

const experienceSchema = z.object({
	title: z.string(),
	category: z.enum(["education", "learning", "hackathon"]),
	start: z.coerce.date(),
	end: z.coerce.date().optional(),
	organization: z.string().optional(),
	skills: z.array(z.string()).default([]),
});

const blogSchema = z.object({
	title: z.string().trim().min(1),
	description: z.string().trim().min(1),
	createdAt: z.iso.datetime({ offset: true }),
	tags: z.array(z.string().normalize("NFKC").trim().min(1))
		.default([])
		.transform((tags) => [...new Set(tags)]),
	urlSlug: z.string().trim().min(1).optional(),
	draft: z.boolean().default(false),
});

const works = defineCollection({
	loader: glob({ pattern: "**/*.md", base: "./src/content/works" }),
	schema: ({ image }) => workSchema.extend({ cover: image().optional(), ogImage: image().optional() }),
});

const experiences = defineCollection({
	loader: glob({ pattern: "**/*.md", base: "./src/content/experiences" }),
	schema: experienceSchema,
});

const books = defineCollection({
	loader: file("./src/content/books.json"),
	schema: z.object({
		title: z.string(),
		author: z.string(),
		publisherUrl: z.url().optional(),
		cover: z.object({
			src: z.string().startsWith("/book-covers/"),
			credit: z.object({ label: z.string(), url: z.url() }).optional(),
		}).optional(),
		readAt: z.iso.date().optional(),
		order: z.number().int().positive().optional(),
	}),
});

const blog = defineCollection({
	loader: glob({
		pattern: ["*.{md,mdx}", "*/index.{md,mdx}"],
		base: "./src/content/blog",
		generateId: ({ entry, base }) => {
			const id = entry.replace(/(?:\/index)?\.mdx?$/, "");
			if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
				throw new Error(`ブログ記事のファイル名またはフォルダ名には小文字の英数字とハイフンを使ってください。 ${entry}`);
			}

			const candidates = [`${id}.md`, `${id}.mdx`, `${id}/index.md`, `${id}/index.mdx`];
			const duplicate = candidates.find((candidate) =>
				candidate !== entry && statSync(new URL(candidate, base), { throwIfNoEntry: false })?.isFile(),
			);
			if (duplicate) {
				throw new Error(`ブログ記事 ID が重複しています。 ${entry} / ${duplicate}`);
			}
			return id;
		},
	}),
	schema: ({ image }) => blogSchema.extend({ cover: image().optional(), ogImage: image().optional() }),
});

export const collections = {
	works,
	experiences,
	books,
	blog,
};
