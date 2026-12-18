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

// Use structured nodes so remote metadata is always plain text, including in MDX.
function toHast(node) {
	if (node.type === "text") return { type: "text", value: node.data };
	const { class: className, ...properties } = node.attribs;
	if (className) properties.className = [className];
	return { type: "element", tagName: node.name, properties, children: node.children.map(toHast) };
}

const previews = new Map();
export function linkCards() {
	return async tree => {
		for (const [index, paragraph] of tree.children.entries()) {
			if (paragraph.tagName !== "p" || paragraph.children.length !== 1) continue;
			const [child] = paragraph.children;
			const href = child.tagName === "a" ? child.properties.href : child.value;
			if (typeof href !== "string" || !/^https:\/\/\S+$/.test(href)) continue;
			if (child.tagName === "a" && (child.children.length !== 1 || child.children[0].value !== href)) continue;
			try {
				const url = new URL(href);
				if (url.origin === process.env.SITE_URL?.replace(/\/$/, "")) continue;
				if (!previews.has(href)) previews.set(href, fetchHead(url));
				const html = card(url, await previews.get(href));
				tree.children[index] = toHast(load(html, null, false)("a")[0]);
			} catch {
				previews.delete(href);
			}
		}
	};
}

// Resolve local links after the target page has been rendered.
export async function buildCards({ dir }) {
	const pages = new Map();
	if (!process.env.SITE_URL) return;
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
				if (url.origin !== process.env.SITE_URL.replace(/\/$/, "")) continue;
				const local = pages.get(decodeURIComponent(url.pathname).replace(/\/$/, ""));
				if (!local) continue;
				output = output.slice(0, startOffset) + card(url, local.html) + output.slice(endOffset);
			} catch {
				// Keep the original link if the remote site is unavailable.
			}
		}
		if (output !== html) await writeFile(file, output);
	}
}
