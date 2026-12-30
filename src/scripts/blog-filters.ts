import { navigate, type TransitionBeforePreparationEvent, type TransitionBeforeSwapEvent } from "astro:transitions/client";
import { setupSortMenu } from "./sort-menu";
import { blogPath } from "../data/blog-urls";

const isFilterIndex = (url: URL) => [blogPath, "/works/"].includes(url.pathname.replace(/\/?$/, "/"));
const changesFilters = ({ from, to }: Pick<TransitionBeforePreparationEvent, "from" | "to">) =>
	isFilterIndex(from) && from.pathname === to.pathname && from.search !== to.search;

// Keep Astro's history and lifecycle events for local filter changes.
document.addEventListener("astro:before-preparation", (event) => {
	const preparation = event as TransitionBeforePreparationEvent;
	if (changesFilters(preparation)) preparation.loader = async () => {};
});

document.addEventListener("astro:before-swap", (event) => {
	const swap = event as TransitionBeforeSwapEvent;
	if (!changesFilters(swap)) return;
	swap.swap = () => {
		// Astro resets scroll after the swap, even when we keep the existing list.
		if (swap.navigationType === "traverse") return;
		const top = window.scrollY;
		document.addEventListener("astro:after-swap", () => {
			window.scrollTo({ top, behavior: "instant" });
		}, { once: true });
	};
});

// The filters are in the initial HTML. Apply URL state before the new view is captured.
let filters: AbortController | undefined;
function setupFilters() {
	filters?.abort();
	const search = document.querySelector<HTMLElement>("#blog-search");
	const pills = search?.querySelector<HTMLElement>("#tag-pills");
	const toggle = search?.querySelector<HTMLButtonElement>("#toggle-tags");
	const results = document.querySelector("#blog-results");
	const empty = document.querySelector<HTMLElement>("#blog-empty");
	const list = document.querySelector<HTMLUListElement>("#blog-posts");

	if (search && pills && results && empty && list) {
		filters = new AbortController();
		const { signal } = filters;
		const sortSelect = setupSortMenu(search, signal, () => applySelection());
		const rows = [...list.querySelectorAll<HTMLLIElement>(":scope > li")].map((node) => ({
			node,
			date: Number(node.dataset.date),
			id: node.dataset.id ?? "",
			tags: JSON.parse(node.dataset.tags ?? "[]") as string[],
		}));
		const buttons = [...pills.querySelectorAll("button")];
		let selected = "";
		let currentOrder = list.dataset.order ?? "newest";

		const updateResults = (query = location.search) => {
			const params = new URLSearchParams(query);
			const tag = params.get("tag") ?? "";
			selected = buttons.some(button => button.value === tag) ? tag : "";
			for (const button of buttons) {
				button.setAttribute("aria-pressed", String(button.value === selected));
			}
			const oldest = params.get("sort") === "oldest";
			sortSelect.value = oldest ? "oldest" : "newest";

			if (sortSelect.value !== currentOrder) {
				rows.sort((a, b) => (oldest ? a.date - b.date : b.date - a.date) || a.id.localeCompare(b.id, "en"));
				for (const { node } of rows) {
					if (typeof list.moveBefore === "function") list.moveBefore(node, null);
					else list.append(node);
				}
				currentOrder = sortSelect.value;
				list.dataset.order = currentOrder;
			}

			let count = 0;
			for (const { node, tags } of rows) {
				node.hidden = selected !== "" && !tags.includes(selected);
				if (!node.hidden) node.style.setProperty("--order", String(count++));
			}

			// Alternate animation targets so retained posts replay without forcing layout.
			if (list.dataset.query !== undefined && list.dataset.query !== query) {
				list.toggleAttribute("data-replay");
			}
			list.dataset.query = query;
			empty.hidden = count > 0;
			list.hidden = count === 0;
			results.textContent = `${count}件（${oldest ? "古い順" : "新しい順"}）`;
		};

		const applySelection = () => {
			const url = new URL(location.href);
			if (selected) url.searchParams.set("tag", selected);
			else url.searchParams.delete("tag");
			if (sortSelect.value === "oldest") url.searchParams.set("sort", "oldest");
			else url.searchParams.delete("sort");
			void navigate(url.href);
			// Keep the result responsive while Astro prepares the URL/history entry.
			updateResults(url.search);
		};
		for (const button of buttons) {
			button.addEventListener("click", () => {
				if (selected === button.value) return;
				selected = button.value;
				applySelection();
			}, { signal });
		}
		toggle?.addEventListener("click", () => {
			toggle.setAttribute("aria-expanded", String(pills.classList.toggle("expanded")));
		}, { signal });
		updateResults();
	}
}

setupFilters();
document.addEventListener("astro:after-swap", setupFilters);
