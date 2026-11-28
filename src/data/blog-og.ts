import { createHash } from "node:crypto";
import { profile } from "./profile";
import { blogPath } from "./blog-urls";

export const blogImageWidth = 1200;
export const blogImageHeight = 630;
const imageTemplateVersion = 1;

export function blogImageVersion(title: string) {
	return createHash("sha256")
		.update(JSON.stringify([imageTemplateVersion, title, profile.name]))
		.digest("hex")
		.slice(0, 16);
}

export function blogImagePath(slug: string, title: string) {
	return `${blogPath}/og/${encodeURIComponent(slug)}/${blogImageVersion(title)}.png`;
}
