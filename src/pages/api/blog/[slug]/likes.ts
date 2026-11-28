import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { getPublishedBlogPostId } from "../../../../data/blog";
import { blogLikesPath } from "../../../../data/blog-urls";

export const prerender = false;

const cookieName = "blog_visitor";
const visitorPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface LikeState {
	count: number;
	liked: 0 | 1;
}

const stateSql = `
	SELECT COUNT(*) AS count, EXISTS(
		SELECT 1 FROM blog_likes WHERE post_id = ?1 AND visitor_hash = ?2
	) AS liked
	FROM blog_likes
	WHERE post_id = ?1
`;

const insertLikeSql = "INSERT INTO blog_likes (post_id, visitor_hash) VALUES (?, ?) ON CONFLICT (post_id, visitor_hash) DO NOTHING";
const deleteLikeSql = "DELETE FROM blog_likes WHERE post_id = ? AND visitor_hash = ?";

function json(body: unknown, status = 200, headers?: Record<string, string>) {
	return Response.json(body, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}

function postSlug(param: string | undefined) {
	try {
		return decodeURIComponent(param ?? "");
	} catch {
		return "";
	}
}

async function visitorHash(visitor: string) {
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitor));
	return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

const handleLikes: APIRoute = async ({ request, url, params, cookies }) => {
	const method = request.method;
	const mutation = method === "PUT" ? insertLikeSql : method === "DELETE" ? deleteLikeSql : undefined;
	if (!mutation && method !== "GET" && method !== "HEAD") {
		return json({ error: "method_not_allowed" }, 405, { Allow: "GET, HEAD, PUT, DELETE" });
	}

	const postId = await getPublishedBlogPostId(postSlug(params.slug));
	if (!postId) return json({ error: "not_found" }, 404);

	if (mutation && request.headers.get("Origin") !== url.origin) {
		return json({ error: "forbidden" }, 403);
	}

	const cookie = cookies.get(cookieName)?.value ?? "";
	const hasVisitor = visitorPattern.test(cookie);
	if (mutation && !hasVisitor) return json({ error: "cookie_required" }, 409);

	const visitor = hasVisitor ? cookie : method === "GET" ? crypto.randomUUID() : null;

	try {
		const db = env.BLOG_DB;
		const hash = visitor ? await visitorHash(visitor) : null;
		const read = db.prepare(stateSql).bind(postId, hash);
		let state: LikeState | null | undefined;

		if (mutation) {
			const [, result] = await db.batch<LikeState>([db.prepare(mutation).bind(postId, hash), read]);
			state = result.results[0];
		} else {
			state = await read.first<LikeState>();
		}

		if (!state) return json({ error: "unavailable" }, 503);

		if (!hasVisitor && visitor) {
			cookies.set(cookieName, visitor, {
				httpOnly: true,
				sameSite: "lax",
				secure: url.protocol === "https:",
				path: blogLikesPath,
				maxAge: 365 * 24 * 60 * 60,
			});
		}
		return json({ count: state.count, liked: state.liked === 1 });
	} catch (error) {
		console.error("Failed to read or update blog likes", error);
		return json({ error: "unavailable" }, 503);
	}
};

export const GET = handleLikes;
export const HEAD = handleLikes;
export const PUT = handleLikes;
export const DELETE = handleLikes;
export const ALL = handleLikes;
