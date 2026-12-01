import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";

const envFile = ".dev.vars";
const origin = "http://127.0.0.1:4387";
const redirectUri = `${origin}/callback`;
const scope = "user-read-recently-played";

try {
	process.loadEnvFile(envFile);
} catch (error) {
	if (error.code !== "ENOENT") throw error;
}

const clientId = process.env.SPOTIFY_CLIENT_ID;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
if (!clientId || !clientSecret) {
	console.error("Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .dev.vars before authorizing.");
	process.exit(1);
}

const state = randomBytes(32).toString("hex");
const authorize = new URL("https://accounts.spotify.com/authorize");
authorize.search = new URLSearchParams({
	client_id: clientId, response_type: "code", redirect_uri: redirectUri, scope, state, show_dialog: "true",
});

async function saveRefreshToken(token) {
	const current = await readFile(envFile, "utf8").catch((error) => {
		if (error.code === "ENOENT") return "";
		throw error;
	});
	const other = current.split(/\r?\n/).filter((line) => !/^\s*(?:export\s+)?SPOTIFY_REFRESH_TOKEN\s*=/.test(line));
	const path = `${envFile}.${randomBytes(8).toString("hex")}.tmp`;
	try {
		await writeFile(path, `${other.join("\n").trimEnd()}\nSPOTIFY_REFRESH_TOKEN=${JSON.stringify(token)}\n`,
			{ flag: "wx", mode: 0o600 });
		await rename(path, envFile);
	} finally {
		await unlink(path).catch(() => {});
	}
}

let consumed = false;
const server = createServer(async (request, response) => {
	response.setHeader("Content-Type", "text/plain; charset=utf-8");
	response.setHeader("Cache-Control", "no-store");
	response.setHeader("Referrer-Policy", "no-referrer");
	const callback = new URL(request.url ?? "/", origin);
	if (request.method !== "GET" || callback.pathname !== "/callback") {
		response.writeHead(404).end("Not found");
		return;
	}
	const received = Buffer.from(callback.searchParams.get("state") ?? "");
	const expected = Buffer.from(state);
	if (consumed || received.length !== expected.length || !timingSafeEqual(received, expected)) {
		response.writeHead(400).end("Invalid or already used authorization state.");
		return;
	}
	consumed = true;
	try {
		const code = callback.searchParams.get("code");
		if (!code || callback.searchParams.has("error")) throw new Error("authorization denied");
		const reply = await fetch("https://accounts.spotify.com/api/token", {
			method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
			headers: {
				Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
				"Content-Type": "application/x-www-form-urlencoded",
			},
			body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),
		});
		if (!reply.ok) throw new Error("token exchange failed");
		const token = await reply.json();
		if (typeof token.refresh_token !== "string" || !token.refresh_token || !token.scope?.split(" ").includes(scope)) {
			throw new Error("missing token or scope");
		}
		await saveRefreshToken(token.refresh_token);
		response.end("Spotify authorization succeeded. You can close this tab.");
		console.log("Saved SPOTIFY_REFRESH_TOKEN into .dev.vars.");
	} catch {
		response.writeHead(400).end("Spotify authorization failed. Check the app configuration and try again.");
		process.exitCode = 1;
	} finally {
		clearTimeout(expiry);
		server.close();
	}
});

const expiry = setTimeout(() => {
	console.error("Spotify authorization timed out.");
	process.exitCode = 1;
	server.close();
}, 5 * 60_000);
server.on("error", () => {
	clearTimeout(expiry);
	console.error(`Could not start the local callback at ${redirectUri}.`);
	process.exitCode = 1;
});
server.listen(4387, "127.0.0.1", () => {
	console.log(`Open this URL and approve access to the account whose listening history will be public:\n${authorize.href}`);
});
