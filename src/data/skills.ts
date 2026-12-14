export const categories = {
	frontend: "フロントエンド",
	backend: "バックエンド",
	database: "データベース",
	infra: "インフラ",
	desktop: "デスクトップ",
	testing: "テスト・CI",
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
	{
		id: "next",
		name: "Next.js",
		categories: ["frontend"],
		proficiency: "practical",
	},
	{
		id: "vite",
		name: "Vite",
		categories: ["frontend"],
		proficiency: "practical",
	},
	{
		id: "hono",
		name: "Hono",
		categories: ["backend"],
		proficiency: "practical",
	},
	{
		id: "zod",
		name: "Zod",
		categories: ["backend"],
		proficiency: "practical",
	},
	{
		id: "postgres",
		name: "PostgreSQL",
		categories: ["database"],
		proficiency: "practical",
	},
	{
		id: "drizzle",
		name: "Drizzle ORM",
		categories: ["database"],
		proficiency: "practical",
	},
	{
		id: "d1",
		name: "Cloudflare D1",
		categories: ["database"],
		proficiency: "practical",
	},
	{
		id: "cloud-run",
		name: "Cloud Run",
		categories: ["infra"],
		proficiency: "practical",
	},
	{
		id: "tauri",
		name: "Tauri",
		categories: ["desktop"],
		proficiency: "practical",
	},
	{
		id: "rust",
		name: "Rust",
		categories: ["desktop"],
		proficiency: "practical",
	},
	{
		id: "vitest",
		name: "Vitest",
		categories: ["testing"],
		proficiency: "practical",
	},
	{
		id: "pytest",
		name: "pytest",
		categories: ["testing"],
		proficiency: "practical",
	},
	{
		id: "actions",
		name: "GitHub Actions",
		categories: ["testing"],
		proficiency: "practical",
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
