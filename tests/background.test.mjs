import assert from "node:assert/strict";
import { test } from "node:test";
import { scene } from "../src/components/background/effects/flow.ts";

test("time moves nearer figures down-left faster, while scrolling only changes height", () => {
	const start = scene(1440, 900, 0, 0);
	const later = scene(1440, 900, 1, 0);
	const scrolled = scene(1440, 900, 0, 100);
	const speeds = new Map();
	for (const figure of start) {
		const next = later.find(({ id }) => id === figure.id);
		const up = scrolled.find(({ id }) => id === figure.id);
		if (!next || !up || figure.form === "plus") continue;
		assert.ok(next.x < figure.x && next.y > figure.y);
		assert.equal(up.x, figure.x);
		assert.ok(Math.abs(figure.y - up.y - 100 * figure.rate) < 1e-6);
		speeds.set(figure.radius, figure.x - next.x);
	}
	const layers = [...speeds].sort(([a], [b]) => a - b);
	assert.equal(layers.length, 3);
	assert.ok(layers[0][1] < layers[1][1] && layers[1][1] < layers[2][1]);
});

test("new figures enter from offscreen and both sides stay populated over time", () => {
	for (const [width, height] of [[320, 640], [390, 844], [704, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
		let previous = new Set();
		let arrivals = 0;
		for (let t = 0; t < 180; t += 0.5) {
			const figures = scene(width, height, t, 0).filter(({ form }) => form !== "plus");
			// Sample the outer thirds, excluding the rows occupied by the mobile profile.
			const visible = figures.filter(({ x, y, opacity }) =>
				x > 0 && x < width && y > 64 && y < 510 && opacity > 0.3 &&
				(width > 704 || y < 184 || y > 431),
			);
			assert.ok(visible.some(({ x }) => x < width / 3), `left at ${width}px, ${t}s`);
			assert.ok(visible.some(({ x }) => x > width * 2 / 3), `right at ${width}px, ${t}s`);
			for (const { id, x, y } of figures) {
				if (!t || previous.has(id)) continue;
				assert.ok(x > width || y < 0, "a figure appeared inside the viewport");
				if (x > width && y > 0 && y < height) arrivals++;
			}
			previous = new Set(figures.map(({ id }) => id));
		}
		assert.ok(arrivals > 0);
	}
});


test("the scroll buffer prepares incoming tiles without shifting the current frame", () => {
	const initial = scene(1366, 768, 0, 0);
	const buffered = scene(1366, 768, 0, 0, 240);
	assert.ok(initial.some(({ form, x, y }) => form === "saturn" && x > 0 && x < 1366 && y > 0 && y < 768));
	assert.ok(buffered.length > initial.length);
	for (const { id, x, y } of initial) {
		const tile = buffered.find((entry) => entry.id === id);
		assert.equal(tile.x, x);
		assert.equal(tile.y, y);
	}
	for (const scroll of [0, 120, 240]) {
		for (const figure of scene(1366, 768, 0, scroll)) {
			assert.ok(buffered.some(({ id }) => id === figure.id));
		}
	}
});
