import { effects } from "./registry";
import type { BackgroundEffect, BackgroundLoader } from "./types";

interface Selection {
	name: string;
	host?: HTMLElement;
	effect?: BackgroundEffect;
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
		if (!this.#visible()) {
			this.#selection?.effect?.pause();
			return;
		}

		if (this.#selection) {
			this.#resize();
			this.#selection.effect?.resume();
		} else if (name && Object.hasOwn(effects, name)) {
			const loader = effects[name];
			if (!loader) return;
			const selection = { name };
			this.#selection = selection;
			void this.#load(selection, loader);
		}
	};

	#visible() {
		return !document.hidden && !this.#pageHidden && this.container.isConnected;
	}

	async #load(selection: Selection, loader: BackgroundLoader) {
		let effect: BackgroundEffect | undefined;
		try {
			const { default: createEffect } = await loader();
			if (this.#selection !== selection) return;
			const host = document.createElement("div");
			host.className = "background-effect";
			effect = createEffect();
			await effect.mount(host);
			if (this.#selection !== selection) {
				effect.destroy();
				return;
			}

			selection.host = host;
			selection.effect = effect;
			this.container.append(host);
			this.sync();
		} catch (error) {
			effect?.destroy();
			selection.host?.remove();
			selection.host = undefined;
			selection.effect = undefined;
			console.warn("Could not start the background effect.", error);
		}
	}

	#resize() {
		const effect = this.#selection?.effect;
		if (!effect || !this.#visible()) return;
		const { clientWidth: width, clientHeight: height } = this.container;
		if (!width || !height || (width === this.#width && height === this.#height)) return;
		effect.resize(width, height);
		this.#width = width;
		this.#height = height;
	}

	#clear() {
		const selection = this.#selection;
		this.#selection = undefined;
		selection?.host?.remove();
		selection?.effect?.destroy();
		this.#width = this.#height = 0;
	}

	destroy() {
		this.#events.abort();
		this.#observer.disconnect();
		this.#clear();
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
