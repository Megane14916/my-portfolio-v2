export const categories = {
	frontend: "フロントエンド",
	backend: "バックエンド",
	infra: "インフラ",
} as const;

export const proficiencyLabels = {
	confident: "得意",
	practical: "実践",
	learning: "学習中",
} as const;

export const skills = [
	{
		id: "python",
		name: "Python",
		categories: ["backend"],
		proficiency: "confident",
	},
	{
		id: "typescript",
		name: "TypeScript",
		categories: ["frontend", "backend"],
		proficiency: "practical",
	},
	{
		id: "flask",
		name: "Flask",
		categories: ["backend"],
		proficiency: "practical",
	},
	{
		id: "react",
		name: "React",
		categories: ["frontend"],
		proficiency: "practical",
	},
	{
		id: "astro",
		name: "Astro",
		categories: ["frontend"],
		proficiency: "learning",
	},
	{
		id: "tailwind",
		name: "Tailwind CSS",
		categories: ["frontend"],
		proficiency: "learning",
	},
	{
		id: "supabase",
		name: "Supabase",
		categories: ["backend"],
		proficiency: "practical",
	},
	{
		id: "node",
		name: "Node.js",
		categories: ["backend"],
		proficiency: "learning",
	},
	{
		id: "cloudflare",
		name: "Cloudflare",
		categories: ["infra"],
		proficiency: "learning",
	},
	{
		id: "vercel",
		name: "Vercel",
		categories: ["infra"],
		proficiency: "learning",
	},
] as const satisfies readonly {
	id: string;
	name: string;
	categories: readonly (keyof typeof categories)[];
	proficiency: keyof typeof proficiencyLabels;
}[];

export type Skill = (typeof skills)[number];
export type SkillId = Skill["id"];

export const skillsById = Object.fromEntries(
	skills.map((skill) => [skill.id, skill]),
) as Record<SkillId, Skill>;
