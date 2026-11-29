import { disposeResources } from "./cleanup";
import { getEffect } from "./registry";
import type { BackgroundEffect, BackgroundLoader } from "./types";

interface MountedEffect {
	host: HTMLElement;
	effect: BackgroundEffect;
}

interface Selection {
	name: string;
	mounted?: MountedEffect;
	failed?: boolean;
}

class BackgroundController {
	#events = new AbortController();
	#motion = matchMedia("(prefers-reduced-motion: reduce)");
	#observer = new ResizeObserver(() => this.#resize());
	#selection?: Selection;
	#pageHidden = false;
	#width = 0;
	#height = 0;

	constructor(private readonly container: HTMLElement) {
		const { signal } = this.#events;
		this.#motion.addEventListener("change", this.sync, { signal });
		document.addEventListener("visibilitychange", this.sync, { signal });
		window.addEventListener("pagehide", (event) => {
			if (event.persisted) {
				this.#pageHidden = true;
				this.sync();
			} else {
				this.destroy();
			}
		}, { signal });
		window.addEventListener("pageshow", () => {
			this.#pageHidden = false;
			this.sync();
		}, { signal });
		this.#observer.observe(container);
		this.sync();
	}

	sync = () => {
		const name = this.#motion.matches ? undefined : this.container.dataset.effect;
		if (name !== this.#selection?.name) this.#clear();
		const selection = this.#selection;

		if (!this.#visible()) {
			if (selection) this.#run(selection, (effect) => effect.pause());
		} else if (selection) {
			this.#resize();
			this.#run(selection, (effect) => effect.resume());
		} else if (name) {
			const loader = getEffect(name);
			if (!loader) return;
			const next = { name };
			this.#selection = next;
			void this.#load(next, loader);
		}
	};

	#visible() {
		return !document.hidden && !this.#pageHidden && this.container.isConnected;
	}

	async #load(selection: Selection, loader: BackgroundLoader) {
		let pending: MountedEffect | undefined;
		try {
			const { default: createEffect } = await loader();
			if (this.#selection !== selection) return;
			const host = document.createElement("div");
			host.className = "background-effect";
			const effect = createEffect((error) => this.#fail(selection, error));
			pending = { host, effect };
			if (selection.failed) return;
			await effect.mount(host);
			if (this.#selection !== selection || selection.failed) return;

			selection.mounted = pending;
			pending = undefined;
			this.container.append(host);
			this.sync();
		} catch (error) {
			this.#fail(selection, error);
		} finally {
			this.#dispose(pending);
		}
	}

	#resize() {
		const selection = this.#selection;
		if (!selection || !this.#visible()) return;
		this.#run(selection, (effect) => {
			const { clientWidth: width, clientHeight: height } = this.container;
			if (!width || !height || (width === this.#width && height === this.#height)) return;
			effect.resize(width, height);
			this.#width = width;
			this.#height = height;
		});
	}

	#run(selection: Selection, action: (effect: BackgroundEffect) => void) {
		if (this.#selection !== selection || !selection.mounted) return;
		try {
			action(selection.mounted.effect);
		} catch (error) {
			this.#fail(selection, error);
		}
	}

	#fail(selection: Selection, error: unknown) {
		if (this.#selection !== selection || selection.failed) return;
		selection.failed = true;
		this.#release(selection);
		console.warn(`Background effect "${selection.name}" failed.`, error);
	}

	#dispose(mounted?: MountedEffect) {
		if (!mounted) return;
		disposeResources(() => mounted.host.remove(), () => mounted.effect.destroy());
	}

	#release(selection: Selection) {
		const mounted = selection.mounted;
		selection.mounted = undefined;
		this.#width = this.#height = 0;
		this.#dispose(mounted);
	}

	#clear() {
		const selection = this.#selection;
		this.#selection = undefined;
		if (selection) this.#release(selection);
	}

	destroy() {
		disposeResources(
			() => this.#events.abort(),
			() => this.#observer.disconnect(),
			() => this.#clear(),
		);
	}
}

class SiteBackground extends HTMLElement {
	static observedAttributes = ["data-effect"];
	#controller?: BackgroundController;

	connectedCallback() {
		this.#controller ??= new BackgroundController(this);
	}

	disconnectedCallback() {
		// Astro can detach a persisted element and reinsert it during the same swap.
		queueMicrotask(() => {
			if (this.isConnected) return;
			this.#controller?.destroy();
			this.#controller = undefined;
		});
	}

	attributeChangedCallback() {
		this.#controller?.sync();
	}
}

if (!customElements.get("site-background")) {
	customElements.define("site-background", SiteBackground);
}
