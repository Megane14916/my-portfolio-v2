declare module "cloudflare:workers" {
	export const env: {
		BLOG_DB: import("@cloudflare/workers-types/index.ts").D1Database;
		ACTIVITY_KV: import("@cloudflare/workers-types/index.ts").KVNamespace;
		GITHUB_USERNAME: string;
		GITHUB_TOKEN?: string;
		SPOTIFY_CLIENT_ID?: string;
		SPOTIFY_CLIENT_SECRET?: string;
		SPOTIFY_REFRESH_TOKEN?: string;
	};
}
