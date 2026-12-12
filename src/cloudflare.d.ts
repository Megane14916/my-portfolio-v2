declare module "cloudflare:workers" {
	export const env: {
		BLOG_DB: import("@cloudflare/workers-types/index.ts").D1Database;
		ACTIVITY_KV: import("@cloudflare/workers-types/index.ts").KVNamespace;
		GITHUB_USERNAME: string;
		GITHUB_TOKEN?: string;
		LISTENBRAINZ_USERNAME?: string;
	};
}
