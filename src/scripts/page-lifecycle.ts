export function onPageLoad(setup: (signal: AbortSignal) => void) {
	let page: AbortController | undefined;
	document.addEventListener("astro:before-swap", () => page?.abort());
	document.addEventListener("astro:page-load", () => {
		page?.abort();
		page = new AbortController();
		setup(page.signal);
	});
}
