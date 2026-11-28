declare module "cloudflare:workers" {
	export const env: { BLOG_DB: import("@cloudflare/workers-types/index.ts").D1Database };
}
