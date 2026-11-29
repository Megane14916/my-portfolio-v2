import {
	BoxGeometry, LineBasicMaterial, LineSegments, PerspectiveCamera,
	Scene, SphereGeometry, TorusGeometry, WebGLRenderer, WireframeGeometry,
} from "three";
import { createAnimation, pixelRatio, trackPointer } from "../../animation";
import { disposeResources } from "../../cleanup";
import type { BackgroundEffect, BackgroundErrorHandler } from "../../types";

export default function createFloatingEffect(onError: BackgroundErrorHandler): BackgroundEffect {
	const scene = new Scene();
	const camera = new PerspectiveCamera(40, 1, 0.1, 40);
	const events = new AbortController();
	const canvas = document.createElement("canvas");
	const shapes = [
		{ geometry: () => new BoxGeometry(2, 2, 2), x: -0.83, y: 0.62, size: 1.2, color: 0x5881ad },
		{ geometry: () => new TorusGeometry(1, 0.32, 9, 24), x: 0.86, y: 0.36, size: 1.4, color: 0x618faa },
		{ geometry: () => new SphereGeometry(1, 15, 10), x: -0.91, y: -0.66, size: 1.35, color: 0x569484 },
		{ geometry: () => new BoxGeometry(2, 2, 2), x: 0.83, y: -0.66, size: 0.8, color: 0x7f86ad },
		{ geometry: () => new TorusGeometry(1, 0.27, 8, 19), x: 0.39, y: 0.83, size: 0.6, color: 0x728da6 },
	];
	const objects: LineSegments<WireframeGeometry, LineBasicMaterial>[] = [];
	let context: WebGL2RenderingContext | null = null;
	let renderer: WebGLRenderer | undefined;
	let pointer = { x: 0, y: 0 };
	let active = false;
	let compact = false;
	let contextLost = false;
	let halfWidth = 0;
	let seconds = 0;

	camera.position.z = 13;
	const halfHeight = Math.tan(Math.PI / 9) * camera.position.z;

	function draw(time: number) {
		if (!renderer || contextLost) return;
		seconds = time;
		camera.position.x += (pointer.x * 0.42 - camera.position.x) * 0.07;
		camera.position.y += (-pointer.y * 0.32 - camera.position.y) * 0.07;
		camera.lookAt(0, 0, 0);

		objects.forEach((object, index) => {
			if (!object.visible) return;
			const shape = shapes[index];
			const phase = index * 1.7;
			object.position.set(
				shape.x * halfWidth + Math.cos(time * 0.22 + phase) * 0.25,
				shape.y * halfHeight + Math.sin(time * 0.33 + phase) * 0.3,
				0,
			);
			object.rotation.set(time * 0.12 + phase, time * 0.17 + phase, phase * 0.6);
			object.scale.setScalar(shape.size * (compact ? 0.65 : 1));
		});
		renderer.render(scene, camera);
	}

	const animation = createAnimation(draw, onError);

	function setContextLost(lost: boolean) {
		try {
			contextLost = lost;
			canvas.hidden = lost;
			if (lost) animation.pause();
			else if (active) animation.resume();
		} catch (error) {
			onError(error);
		}
	}

	return {
		mount(container) {
			context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
			if (!context) return;
			renderer = new WebGLRenderer({ canvas, context, alpha: true });
			renderer.setClearColor(0xffffff, 0);
			for (const shape of shapes) {
				const source = shape.geometry();
				const wireframe = new WireframeGeometry(source);
				source.dispose();
				const material = new LineBasicMaterial({ color: shape.color, transparent: true, opacity: 0.23 });
				const object = new LineSegments(wireframe, material);
				objects.push(object);
				scene.add(object);
			}
			pointer = trackPointer(events.signal);
			canvas.addEventListener("webglcontextlost", (event) => {
				event.preventDefault();
				setContextLost(true);
			}, { signal: events.signal });
			canvas.addEventListener("webglcontextrestored", () => setContextLost(false), { signal: events.signal });
			container.append(canvas);
		},
		resize(width, height) {
			if (!renderer) return;
			compact = width < 640;
			for (const object of objects.slice(3)) object.visible = !compact;
			camera.aspect = width / height;
			camera.updateProjectionMatrix();
			halfWidth = halfHeight * camera.aspect;
			renderer.setDrawingBufferSize(width, height, pixelRatio(width, height));
			draw(seconds);
		},
		pause() {
			active = false;
			animation.pause();
		},
		resume() {
			active = true;
			if (renderer && !contextLost) animation.resume();
		},
		destroy() {
			active = false;
			disposeResources(
				animation.pause,
				() => events.abort(),
				...objects.flatMap(({ geometry, material }) => [() => geometry.dispose(), () => material.dispose()]),
				() => scene.clear(),
				() => renderer?.dispose(),
				() => context?.getExtension("WEBGL_lose_context")?.loseContext(),
				() => canvas.remove(),
			);
		},
	};
}
