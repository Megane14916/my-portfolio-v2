import type { BackgroundLoader } from "./types";

export const effects: Readonly<Record<string, BackgroundLoader | undefined>> = {};

export const defaultEffect = "metaballs";
