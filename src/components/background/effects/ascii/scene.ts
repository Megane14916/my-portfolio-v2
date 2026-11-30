import { intersectCube } from "./cube";
import { intersectSphere } from "./sphere";
import { intersectTetrahedron } from "./tetrahedron";
import { intersectTorus } from "./torus";

const forms = {
	cube: { intersect: intersectCube, extent: 1.29, scale: 1, spinX: 0.13, spinY: 0.19 },
	sphere: { intersect: intersectSphere, extent: 1, scale: 0.76, spinX: -0.12, spinY: -0.16 },
	tetrahedron: { intersect: intersectTetrahedron, extent: 1, scale: 1.08, spinX: 0.23, spinY: -0.17 },
	torus: { intersect: intersectTorus, extent: 1, scale: 0.98, spinX: -0.16, spinY: 0.24 },
};
type Kind = keyof typeof forms;
const kinds = Object.keys(forms) as Kind[];
const drift = { x: -0.2, y: 0.13 };
const shapeSize = 1.25;
export const maxParallax = 0.6;

interface Flight {
	kind: Kind;
	x: number;
	y: number;
	start: number;
	scale: number;
	speed: number;
	tilt: number;
	rotation: number;
}

function randomBetween(min: number, max: number) {
	return min + Math.random() * (max - min);
}

function radius(flight: Flight) {
	return shapeSize * forms[flight.kind].scale * flight.scale;
}

function bounds(flight: Flight) {
	return radius(flight) * forms[flight.kind].extent;
}

function depth(flight: Flight) {
	return 0.45 + flight.speed * 0.36;
}

function positionAt(flight: Flight, seconds: number) {
	const travel = (seconds - flight.start) * flight.speed;
	return { x: flight.x + drift.x * travel, y: flight.y + drift.y * travel };
}

function hasRoom(candidate: Flight, other: Flight) {
	const speedDifference = candidate.speed - other.speed;
	if (Math.abs(speedDifference) < 0.12) return false;

	const position = positionAt(other, candidate.start);
	const dx = candidate.x - position.x;
	const dy = candidate.y - position.y;
	const vx = drift.x * speedDifference;
	const vy = drift.y * speedDifference;
	const closestTime = Math.max(0, -(dx * vx + dy * vy) / (vx * vx + vy * vy));
	// Include enough clearance for both outlines and the largest difference in scroll offset.
	const clearance = bounds(candidate) + bounds(other) + 0.16 + maxParallax * Math.abs(depth(candidate) - depth(other));
	return Math.hypot(dx + vx * closestTime, dy + vy * closestTime) >= clearance;
}

interface View {
	halfWidth: number;
	halfHeight: number;
}

export function createAsciiScene() {
	let flights: Flight[] = [];
	let seeded = false;
	let nextSpawn = randomBetween(4, 8);

	function add(candidate: Flight) {
		if (!flights.every((other) => hasRoom(candidate, other))) return false;
		flights.push(candidate);
		return true;
	}

	function seed({ halfWidth, halfHeight }: View, seconds: number) {
		const portrait = halfWidth < halfHeight;
		const placements = [
			{ kind: "torus", x: 0.18, y: 0.77, tilt: 0.27, rotation: 0.34 },
			{ kind: "cube", x: 0.82, y: portrait ? 0.23 : 0.15, tilt: -0.37, rotation: 0.58 },
			{ kind: "tetrahedron", x: portrait ? 0.08 : 0.19, y: 0.04, tilt: 0.22, rotation: 0.15 },
			{ kind: "sphere", x: 0.88, y: 0.90, tilt: 0.42, rotation: -0.2 },
		] as const;

		const candidates = placements.map((placement) => ({
			...placement,
			x: (2 * placement.x - 1) * halfWidth,
			y: (2 * placement.y - 1) * halfHeight,
			start: seconds,
			scale: 1,
			speed: 0,
		}));
		// Start the leading shapes faster so the opening arrangement spreads out.
		const alongDrift = (flight: Flight) => flight.x * drift.x + flight.y * drift.y;
		const ordered = [...candidates].sort((a, b) => alongDrift(a) - alongDrift(b));
		for (const [rank, flight] of ordered.entries()) {
			flight.speed = randomBetween(0.66, 0.74) + rank * 0.22;
		}
		for (const flight of candidates) {
			add(flight);
		}
	}

	function spawn({ halfWidth, halfHeight }: View, seconds: number) {
		for (let attempt = 0; attempt < 12; attempt++) {
			const candidate: Flight = {
				kind: kinds[Math.floor(Math.random() * kinds.length)],
				x: halfWidth,
				y: randomBetween(-0.86, 0.42) * halfHeight,
				start: seconds,
				scale: randomBetween(0.89, 1.12),
				speed: randomBetween(0.65, 1.45),
				tilt: randomBetween(-0.8, 0.8),
				rotation: randomBetween(0, 2 * Math.PI),
			};
			candidate.x += bounds(candidate) + 0.08;
			if (add(candidate)) return true;
		}
		return false;
	}

	return function update(view: View, seconds: number) {
		if (!seeded) {
			seed(view, seconds);
			seeded = true;
		}

		flights = flights.filter((flight) => {
			const { x, y } = positionAt(flight, seconds);
			const bound = bounds(flight);
			return x + bound >= -view.halfWidth && y - bound - maxParallax <= view.halfHeight;
		});

		if (seconds >= nextSpawn && flights.length < 4) {
			nextSpawn = seconds + (spawn(view, seconds) ? randomBetween(4, 8) : randomBetween(0.8, 1.5));
		}

		return flights.map((flight) => {
			const form = forms[flight.kind];
			const age = seconds - flight.start;
			return {
				...positionAt(flight, seconds),
				radius: radius(flight),
				extent: form.extent,
				intersect: form.intersect,
				angleX: flight.tilt + age * form.spinX,
				angleY: flight.rotation + age * form.spinY,
				depth: depth(flight),
			};
		});
	};
}
