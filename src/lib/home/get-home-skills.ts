import { skills } from "../../data/skills";

export function getHomeSkills() {
	return skills.filter(({ proficiency }) => proficiency !== "learning").slice(0, 6);
}
