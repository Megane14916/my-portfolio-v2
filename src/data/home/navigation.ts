import { links } from "../links";
import { siteNavigation } from "../navigation";

export const homeSocials = [
	...links,
	{ label: "X", href: "https://x.com/yoanz149", external: true },
] as const;

export const dashboardNavigation = [
	...siteNavigation,
	{ label: "Contact", href: "#contact" },
] as const;
