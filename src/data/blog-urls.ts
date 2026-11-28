export const blogPath = "/blog";
export const blogLikesPath = "/api/blog/";

export const blogPostPath = (slug: string) => `${blogPath}/${encodeURIComponent(slug)}/`;
export const blogPostLikesPath = (slug: string) => `${blogLikesPath}${encodeURIComponent(slug)}/likes`;

export const blogTagPath = (tag: string) => `${blogPath}?${new URLSearchParams({ tag })}`;

export const blogXPostUrl = (title: string, articleUrl: string) =>
	`https://x.com/intent/tweet?${new URLSearchParams({ text: `${title} ${articleUrl}` })}`;
