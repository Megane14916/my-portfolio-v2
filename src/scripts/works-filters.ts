import { navigate } from "astro:transitions/client";
import { onPageLoad } from "./page-lifecycle";

onPageLoad(signal => {
	const search = document.querySelector("#works-search");
	const list = document.querySelector("#works-list");
	const result = document.querySelector("#works-results");
	const empty = document.querySelector<HTMLElement>("#works-empty");
	const reset = document.querySelector<HTMLButtonElement>("#works-reset");
	const sort = search?.querySelector<HTMLSelectElement>('select[name="sort"]');
	if (!search || !list || !result || !empty || !reset || !sort) return;

	const buttons = [...search.querySelectorAll("button")];
	const rows = [...list.querySelectorAll<HTMLLIElement>(":scope > li")].map(node => ({
		node,
		categories: JSON.parse(node.dataset.categories ?? "[]") as string[],
		date: Number(node.dataset.date),
	}));
	const current = new URLSearchParams(location.search);
	const category = buttons.find(b => b.value === current.get("category"))?.value ?? "";
	for (const button of buttons) button.setAttribute("aria-pressed", String(button.value === category));
	sort.value = current.get("sort") ?? "";
	if (sort.selectedIndex < 0) sort.selectedIndex = 0;

	if (sort.value !== (list.getAttribute("data-sort") ?? "")) {
		rows.sort((a, b) => {
			if (!sort.value) {
				const featured = Number(b.node.dataset.featured === "true") - Number(a.node.dataset.featured === "true");
				if (featured) return featured;
			}
			return sort.value === "oldest" ? a.date - b.date : b.date - a.date;
		});
		list.setAttribute("data-sort", sort.value);
		for (const { node } of rows) list.append(node);
	}
	let count = 0;
	for (const { node, categories } of rows) {
		node.hidden = (category !== "" && !categories.includes(category));
		if (!node.hidden) count++;
	}
	result.textContent = `${count}件`;
	empty.hidden = count > 0;
	reset.hidden = !(category || sort.value);

	function change(next: Record<string, string>) {
		const url = new URL(location.href);
		url.searchParams.delete("skill");
		for (const [key, value] of Object.entries(next)) {
			if (value) url.searchParams.set(key, value);
			else url.searchParams.delete(key);
		}
		if (url.href !== location.href) void navigate(url.href);
	}
	for (const button of [...buttons, ...list.querySelectorAll<HTMLButtonElement>("button[value]")]) {
		button.addEventListener("click", () => change({ category: button.value }), { signal });
	}
	sort.addEventListener("change", () => change({ sort: sort.value }), { signal });
	reset.addEventListener("click", () => change({ category: "", sort: "" }), { signal });
});
