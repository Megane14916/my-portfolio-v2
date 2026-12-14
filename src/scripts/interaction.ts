const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

// A click also covers touch and keyboard activation, even when :active lasted one frame.
document.addEventListener("click", (event) => {
	if (reduceMotion.matches || !(event.target instanceof Element)) return;
	const control = event.target.closest<HTMLElement>("a[href], button:enabled");
	if (!control || control.closest(".prose-flow")) return;

	const card = control.closest<HTMLElement>("#blog-posts h2, .detail")?.closest("article");
	const target = card ?? control;
	if (!target.animate) return;
	const depth = card ? 0.985 : 0.95;
	target.animate(
		[{ scale: String(depth) }, { scale: card ? "1.004" : "1.025", offset: 0.55 }, { scale: "1" }],
		{ duration: 240, easing: "cubic-bezier(.22,.7,.32,1)" },
	);
}, { capture: true });
