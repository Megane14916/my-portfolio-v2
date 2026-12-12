import { getPublishedBlogPosts } from "../../data/blog";

export async function getHomePosts() {
	return (await getPublishedBlogPosts()).slice(0, 3);
}
