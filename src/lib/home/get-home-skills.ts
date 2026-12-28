import { skillsById } from "../../data/skills";

const featured = ["typescript", "react", "hono", "python", "flask"] as const;

export function getHomeSkills() {
	return featured.map(id => skillsById[id]);
}
