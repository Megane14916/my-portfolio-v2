// @ts-check
import cloudflare from '@astrojs/cloudflare';
import { unified } from "@astrojs/markdown-remark";
import { buildCards, linkCards } from "./scripts/link-cards.mjs";
import mdx from '@astrojs/mdx';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

export default defineConfig({
	site: process.env.SITE_URL || 'https://yoanz.dev',
	adapter: cloudflare({ prerenderEnvironment: 'node', imageService: 'compile' }),
	session: false,
	markdown: { processor: unified({ rehypePlugins: [linkCards] }) },
	integrations: [mdx(), { name: "link-cards", hooks: { "astro:build:generated": buildCards } }],
	prerenderConflictBehavior: 'error',
	vite: {
		// Ship small route styles with the prefetched HTML. Keep shared CSS and fonts cacheable.
		build: {
			assetsInlineLimit: (file, content) =>
				file.endsWith(".css") ? content.length <= 24 * 1024 : undefined,
		},
		plugins: [tailwindcss()],
		// The Node renderer loads a native binary for each platform.
		optimizeDeps: { exclude: ['@resvg/resvg-js'] },
	},
});
