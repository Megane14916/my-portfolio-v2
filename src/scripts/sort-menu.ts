export function setupSortMenu(search: Element, signal: AbortSignal, onChange: (value: string) => void) {
	const menu = search.querySelector<HTMLDetailsElement>("[data-sort-menu]")!;
	const pills = search.querySelector("#tag-pills");
	const toggle = search.querySelector("#toggle-tags");
	toggle?.addEventListener("click", () => {
		toggle.setAttribute("aria-expanded", String(pills?.classList.toggle("expanded")));
	}, { signal });
	const trigger = menu.querySelector("summary")!;
	const label = trigger.querySelector("[data-sort-label]")!;
	const options = [...menu.querySelectorAll("button")];
	let selected = options[0];

	function close() {
		menu.open = false;
		trigger.focus({ preventScroll: true });
	}

	for (const option of options) {
		option.addEventListener("click", () => {
			close();
			if (selected === option) return;
			sort.value = option.value;
			onChange(option.value);
		}, { signal });
	}
	menu.addEventListener("keydown", event => {
		if (event.key === "Escape" && menu.open) {
			event.preventDefault();
			close();
		}
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
		event.preventDefault();
		menu.open = true;
		const index = options.findIndex(option => option === event.target);
		const step = event.key === "ArrowDown" ? 1 : -1;
		(index < 0 ? selected : options[(index + step + options.length) % options.length]).focus();
	}, { signal });
	const dismiss = (event: Event) => {
		if (!event.composedPath().includes(menu)) menu.open = false;
	};
	document.addEventListener("pointerdown", dismiss, { signal });
	document.addEventListener("focusin", dismiss, { signal });

	const sort = {
		get label() { return label.textContent; },
		get value() { return selected.value; },
		set value(value: string) {
			selected = options.find(option => option.value === value) ?? options[0];
			label.textContent = selected.textContent?.trim() ?? "";
			for (const option of options) option.setAttribute("aria-pressed", String(option === selected));
		},
	};
	return sort;
}
