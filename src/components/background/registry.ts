import type { BackgroundLoader } from "./types";

export const effects = {
	floating: () => import("./effects/floating"),
	ascii: () => import("./effects/ascii"),
	geometry: () => import("./effects/geometry"),
	gradient: () => import("./effects/gradient"),
	metaballs: () => import("./effects/metaballs"),
} satisfies Record<string, BackgroundLoader>;

export const defaultEffect: keyof typeof effects = "metaballs";

export function getEffect(name: string): BackgroundLoader | undefined {
	if (Object.hasOwn(effects, name)) return effects[name as keyof typeof effects];
}
