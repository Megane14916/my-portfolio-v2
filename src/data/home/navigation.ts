import { siteNavigation } from "../navigation";

export const dashboardNavigation = [
	...siteNavigation,
	{ label: "Contact", href: "#contact" },
] as const;
