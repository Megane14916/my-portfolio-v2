import { createLikesHandler } from "../../../../lib/likes";
import { getPublishedBlogPostId } from "../../../../data/blog";
import { blogLikesPath } from "../../../../data/blog-urls";

export const prerender = false;

const handleLikes = createLikesHandler(blogLikesPath, getPublishedBlogPostId);

export const GET = handleLikes;
export const HEAD = handleLikes;
export const PUT = handleLikes;
export const DELETE = handleLikes;
export const ALL = handleLikes;
