import { blogPath } from "./blog-urls";

export const siteNavigation = [
	{ label: "About", href: "/about/" },
	{ label: "Works", href: "/works/" },
	{ label: "Blog", href: blogPath },
] as const;
