import assert from "node:assert/strict";
import { test } from "node:test";
import { aspect, center, createFrames, frameIndex, side } from "../src/components/background/effects/frames.ts";
import { scene } from "../src/components/background/effects/flow.ts";

test("each shape is split evenly between blue and yellow without changing color in view", () => {
	for (const width of [390, 1366]) {
		const accents = new Map();
		const tracks = new Map();
		for (let t = 0; t < 1000; t += 4) {
			for (const figure of scene(width, 844, t, t % 100)) {
				if (figure.form === "plus") {
					assert.equal(figure.accent, false);
					continue;
				}
				if (accents.has(figure.id)) assert.equal(figure.accent, accents.get(figure.id));
				accents.set(figure.id, figure.accent);
				const [layer, row, column] = figure.id.split(":");
				const key = [layer, row, Math.floor(Number(column) / 20)].join(":");
				if (!tracks.has(key)) tracks.set(key, new Map());
				tracks.get(key).set(figure.id, figure);
			}
		}
		const cycles = [...tracks.values()].filter(track => track.size === 20);
		assert.ok(cycles.length);
		for (const cycle of cycles) {
			for (const form of ["ring", "box", "ball", "saturn"]) {
				const group = [...cycle.values()].filter(figure => figure.form === form);
				assert.equal(group.filter(figure => figure.accent).length, group.length / 2);
			}
		}
	}
});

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

test("rotation loops share frames across figures, including negative phase offsets", () => {
	const frame = createFrames();
	for (const form of ["saturn", "box", "ball", "ring"]) {
		const first = frame(form, frameIndex(0, -Math.PI));
		assert.equal(first, frame(form, frameIndex(0, Math.PI)));
		assert.equal(first, frame(form, frameIndex(12.8, -Math.PI)));
		assert.notDeepEqual(first, frame(form, frameIndex(1, -Math.PI)));
	}
});

test("Saturn's rings visibly turn through a quarter rotation", () => {
	const frame = createFrames();
	function bounds(phase) {
		const tones = frame("saturn", frameIndex(0, phase));
		let width = 0, height = 0;
		for (let i = 0; i < tones.length; i++) {
			if (!tones[i]) continue;
			width = Math.max(width, Math.abs(i % side - center));
			height = Math.max(height, Math.abs(Math.floor(i / side) - center));
		}
		return { width, height: height * aspect };
	}
	const start = bounds(0);
	const turned = bounds(Math.PI / 2);
	assert.ok(start.width > 1.4 * start.height);
	assert.ok(turned.height > 1.4 * turned.width);
});

test("each track has a stable 30/30/30/10 mix and only the nearest layer grows", () => {
	for (const [width, height, base] of [[390, 844, 390 * 0.116], [1440, 900, 585 * 0.177]]) {
		const tracks = new Map();
		for (let t = 0; t < 480; t += 2) {
			for (const { id, form, radius } of scene(width, height, t, 0)) {
				const [depth, row, column] = id.split(":").map(Number);
				if (row !== 0 || form === "plus") continue;
				assert.equal(radius, base * [1.08, 0.73, 0.43][depth]);
				if (!tracks.has(depth)) tracks.set(depth, new Map());
				const track = tracks.get(depth);
				if (track.has(column)) assert.equal(track.get(column), form);
				track.set(column, form);
			}
		}
		assert.equal(tracks.size, 3);
		for (const track of tracks.values()) {
			const counts = { box: 0, ball: 0, ring: 0, saturn: 0 };
			for (const form of [...track.values()].slice(0, 10)) counts[form]++;
			assert.deepEqual(counts, { box: 3, ball: 3, ring: 3, saturn: 1 });
		}
	}
});
