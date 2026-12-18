import { lookup } from "node:dns";
import { get } from "node:https";
import { isIP } from "node:net";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { load } from "cheerio";
import ipaddr from "ipaddr.js";

// Check the address actually used by the socket. Don't follow redirects.
function publicLookup(host, options, callback) {
	lookup(host, { all: true }, (error, records) => {
		if (error) return callback(error);
		const safe = records.filter(r => ipaddr.process(r.address).range() === "unicast");
		if (!safe.length) return callback(new Error("Private address"));
		if (options.all) return callback(null, safe);
		callback(null, safe[0].address, safe[0].family);
	});
}

function fetchHead(url) {
	return new Promise((resolve, reject) => {
		if (url.protocol !== "https:" || url.port || url.username || url.password ||
			isIP(url.hostname.replace(/[\[\]]/g, ""))) return reject(new Error("Unsupported URL"));
		get(url, { lookup: publicLookup, signal: AbortSignal.timeout(4000) }, res => {
			if (res.statusCode !== 200 || !res.headers["content-type"]?.includes("text/html")) {
				res.destroy();
				return reject(new Error("No HTML"));
			}
			let html = "";
			res.setEncoding("utf8");
			res.on("error", reject);
			res.on("data", chunk => {
				html += chunk;
				if (html.includes("</head>") || html.length > 512000) {
					resolve(html);
					res.destroy();
				}
			});
			res.on("end", () => resolve(html));
		}).on("error", reject);
	});
}

function card(url, html) {
	const $ = load(html);
	const og = key => $('meta[property="og:' + key + '"]').attr("content");
	const title = og("title") || $("title").first().text();
	if (!title) throw new Error("No title");
	const a = $("<a>").addClass("link-card").attr("href", url.href);
	const copy = $("<span>").appendTo(a);
	$("<strong>").text(title.slice(0, 180)).appendTo(copy);
	const description = og("description") || $('meta[name="description"]').attr("content");
	if (description) $("<span>").text(description.slice(0, 240)).appendTo(copy);
	$("<small>").text(url.hostname).appendTo(copy);
	if (og("image")) {
		const image = new URL(og("image"), url);
		if (image.protocol === "https:" && !image.username && !image.password) {
			$("<img>").attr({ src: image.href, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }).appendTo(a);
		}
	}
	return $.html(a);
}

export async function buildCards({ dir }) {
	const pages = new Map();
	const cache = new Map();
	for (const section of ["blog", "works"]) {
		const base = new URL(section + "/", dir);
		for (const entry of await readdir(base, { withFileTypes: true })) {
			if (!entry.isDirectory() || entry.name === "og") continue;
			const file = new URL(encodeURIComponent(entry.name) + "/index.html", base);
			pages.set("/" + section + "/" + entry.name, { file, html: await readFile(file, "utf8") });
		}
	}
	for (const { file, html } of pages.values()) {
		const $ = load(html, { sourceCodeLocationInfo: true });
		let output = html;
		// Replace only the matching paragraph, preserving Astro's generated markup.
		for (const p of $(".prose-flow > p").toArray().reverse()) {
			const text = $(p).text().trim();
			if (!/^https:\/\/\S+$/.test(text) || $(p).children().not("a").length) continue;
			if ($(p).children("a").length && $(p).children("a").attr("href") !== text) continue;
			const { startOffset, endOffset } = p.sourceCodeLocation;
			try {
				const url = new URL(text);
				if (!cache.has(text)) {
					const local = url.origin === process.env.SITE_URL?.replace(/\/$/, "")
						? pages.get(decodeURIComponent(url.pathname).replace(/\/$/, "")) : null;
					cache.set(text, local ? Promise.resolve(local.html) : fetchHead(url));
				}
				output = output.slice(0, startOffset) + card(url, await cache.get(text)) + output.slice(endOffset);
			} catch {
				// Keep the original link if the remote site is unavailable.
			}
		}
		if (output !== html) await writeFile(file, output);
	}
}
