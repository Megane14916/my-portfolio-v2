import type { RecentCommit } from "../types.ts";
import { ActivityRefreshError } from "./cache.ts";
import { requestJson, UpstreamError } from "./upstream.ts";

interface PushEvent {
	type?: string;
	public?: boolean;
	actor?: { login?: string };
	repo?: { id?: number; name?: string };
	payload?: { ref?: string; head?: string };
	created_at?: string;
}

interface Repository {
	id?: number;
	visibility?: string;
	private?: boolean;
	name?: string;
	owner?: { login?: string };
	default_branch?: string;
}

interface GitHubCommit {
	sha?: string;
	author?: { login?: string } | null;
	commit?: { message?: string; committer?: { date?: string } };
}

interface Candidate {
	id: number;
	name: string;
	branches: Map<string, string | undefined>;
}

const api = "https://api.github.com";
const site = "https://github.com";
const maxCandidates = 6;
const maxBranches = 2;
const ownerPattern = /^[a-z0-9-]{1,39}$/i;
const repositoryPattern = /^[a-z0-9_.-]{1,100}$/i;
const shaPattern = /^[a-f0-9]{40}$/i;

function repositoryPath(name: string) {
	const [owner, repository, ...extra] = name.split("/");
	if (extra.length || !ownerPattern.test(owner) || !repository || !repositoryPattern.test(repository)) return null;
	if (repository === "." || repository === "..") return null;
	return `${owner}/${repository}`;
}

function pushCandidates(events: PushEvent[], username: string) {
	const candidates = new Map<number, Candidate>();
	for (const event of events.sort((a, b) => Date.parse(b.created_at ?? "") - Date.parse(a.created_at ?? ""))) {
		if (event.public !== true || event.type !== "PushEvent" || event.actor?.login?.toLowerCase() !== username) continue;
		const id = event.repo?.id;
		const name = repositoryPath(event.repo?.name ?? "");
		const ref = event.payload?.ref;
		if (!id || !Number.isSafeInteger(id) || !name || !ref?.startsWith("refs/heads/")) continue;
		const branch = ref.slice("refs/heads/".length);
		if (!branch) continue;
		let candidate = candidates.get(id);
		if (!candidate) {
			if (candidates.size >= maxCandidates) continue;
			candidate = { id, name, branches: new Map() };
			candidates.set(id, candidate);
		}
		if (!candidate.branches.has(branch) && candidate.branches.size < maxBranches) {
			const head = event.payload?.head;
			candidate.branches.set(branch, head && shaPattern.test(head) ? head : undefined);
		}
	}
	return candidates;
}

function isExcluded(error: unknown) {
	return error instanceof UpstreamError && [404, 409, 410, 451].includes(error.status);
}

export async function loadGitHub(username: string, token: string | undefined, previous: RecentCommit[], deferRefreshUntil = (_: number) => {}): Promise<RecentCommit[]> {
	if (!ownerPattern.test(username)) throw new UpstreamError("invalid_github_username");
	const login = username.toLowerCase();
	const signal = AbortSignal.timeout(7000);
	const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10", "User-Agent": "my-portfolio-v2" };
	const publicGet = <T>(path: string) => requestJson<T>(api + path, { headers, signal });
	let candidates = new Map<number, Candidate>();
	let error: unknown;
	try {
		const events = await requestJson<PushEvent[]>(`${api}/users/${login}/events/public?per_page=100`, {
			signal, headers: token ? { ...headers, Authorization: `Bearer ${token}` } : headers,
			onHeaders(headers) {
				const seconds = Number(headers.get("X-Poll-Interval"));
				if (Number.isFinite(seconds) && seconds > 0) deferRefreshUntil(Date.now() + seconds * 1000);
			},
		});
		if (!Array.isArray(events)) throw new UpstreamError("invalid_events");
		candidates = pushCandidates(events, login);
	} catch (failure) {
		error = failure;
	}

	// Re-verify the previous snapshot, including repositories no longer in the event window.
	const names = new Map(previous.map((item) => [item.repositoryId, `${item.owner}/${item.repository}`]));
	for (const { id, name } of candidates.values()) names.set(id, name);
	const verified = new Map<number, Repository>();
	await Promise.all([...names].map(async ([id, name]) => {
		const path = repositoryPath(name);
		if (!path) return;
		try {
			const repo = await publicGet<Repository>(`/repos/${path}`);
			if (repo?.id === id && repo.visibility === "public" && repo.private === false &&
				repositoryPath(`${repo.owner?.login ?? ""}/${repo.name ?? ""}`)) verified.set(id, repo);
		} catch (failure) {
			if (!isExcluded(failure)) error ??= failure;
		}
	}));
	const safePrevious = previous.filter(({ repositoryId, owner, repository }) => {
		const repo = verified.get(repositoryId);
		return repo && `${repo.owner?.login}/${repo.name}`.toLowerCase() === `${owner}/${repository}`.toLowerCase();
	});
	if (error && previous.length) throw new ActivityRefreshError(error, safePrevious);
	if (error && !candidates.size) throw error;

	async function latestOnBranch(path: string, branch: string, head?: string): Promise<GitHubCommit | undefined> {
		const commits = async (ref: string) => {
			const query = new URLSearchParams({ sha: ref, author: login, per_page: "5" });
			const result = await publicGet<GitHubCommit[]>(`/repos/${path}/commits?${query}`);
			if (!Array.isArray(result)) throw new UpstreamError("invalid_commits");
			return result.filter((entry) => entry.author?.login?.toLowerCase() === login &&
				shaPattern.test(entry.sha ?? "") && typeof entry.commit?.message === "string" &&
				Number.isFinite(Date.parse(entry.commit.committer?.date ?? "")))
				.sort((a, b) => timestamp(b) - timestamp(a))[0];
		};
		try {
			return await commits(branch);
		} catch (failure) {
			if (head && failure instanceof UpstreamError && failure.status === 404) return commits(head);
			throw failure;
		}
	}

	const repos = await Promise.all([...candidates.values()].map(async ({ id, branches }) => {
		const repo = verified.get(id);
		if (!repo?.owner?.login || !repo.name) return;
		const owner = repo.owner.login;
		const path = `${owner}/${repo.name}`;
		const revisions = await Promise.all([...branches].map(async ([branch, head]) => {
			try {
				const commit = await latestOnBranch(path, branch, head);
				return commit ? { commit, branch } : undefined;
			} catch (failure) {
				if (!isExcluded(failure)) error ??= failure;
			}
		}));
		let latest = revisions.filter((entry) => entry !== undefined).sort((a, b) => timestamp(b.commit) - timestamp(a.commit))[0];
		if (!latest && repo.default_branch && !branches.has(repo.default_branch) && !error) {
			try {
				const commit = await latestOnBranch(path, repo.default_branch);
				if (commit) latest = { commit, branch: repo.default_branch };
			} catch (failure) {
				if (!isExcluded(failure)) error ??= failure;
			}
		}
		if (!latest) return;
		const sha = latest.commit.sha!;
		return {
			repositoryId: id, repository: repo.name, owner, sha, branch: latest.branch.slice(0, 250),
			repositoryUrl: `${site}/${path}`, commitUrl: `${site}/${path}/commit/${sha}`,
			message: (latest.commit.commit?.message?.split(/\r?\n/, 1)[0].trim() || "コミット").slice(0, 300),
			committedAt: new Date(timestamp(latest.commit)).toISOString(),
		} satisfies RecentCommit;
	}));
	const items = repos.filter((entry) => entry !== undefined)
		.sort((a, b) => Date.parse(b.committedAt) - Date.parse(a.committedAt)).slice(0, 3);
	if (error && previous.length) throw new ActivityRefreshError(error, safePrevious);
	if (error && !items.length) throw error;
	return items;
}

function timestamp(commit: GitHubCommit) {
	return Date.parse(commit.commit?.committer?.date ?? "");
}
