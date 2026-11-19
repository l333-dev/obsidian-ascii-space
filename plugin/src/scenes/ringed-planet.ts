import type { AsciiGrid } from "../grid";
import type { Scene, SceneLayer } from "../scene";

const STAR_COLOR_VAR = "--glyph-orbit-star";
const METEOR_COLOR_VAR = "--glyph-orbit-meteor";
const RING_COLOR_VAR = "--glyph-orbit-ring";
const PLANET_COLOR_VAR = "--glyph-orbit-planet";

const SHADE_CHARS = [".", ":", "-", "=", "+", "*", "#", "@"] as const;

const STAR_DENSITY = 0.0085;
const STAR_MIN_COUNT = 12;
const STAR_MIN_PERIOD_SEC = 10;
const STAR_MAX_PERIOD_SEC = 32;

const METEOR_INITIAL_MIN_DELAY_SEC = 6;
const METEOR_INITIAL_MAX_DELAY_SEC = 16;
const METEOR_MIN_DELAY_SEC = 20;
const METEOR_MAX_DELAY_SEC = 48;
const METEOR_TAIL_CHARS = ["*", "-", "-", "-", ".", "."] as const;
const METEOR_TAIL_STEP_SEC = 0.024;

const ROLL_RAD = (-18 * Math.PI) / 180;
const COS_ROLL = Math.cos(ROLL_RAD);
const SIN_ROLL = Math.sin(ROLL_RAD);
const SIN_TILT = 0.38;
const COS_TILT = Math.sqrt(1 - SIN_TILT * SIN_TILT);

const RING_INNER_SCALE = 1.44;
const RING_OUTER_SCALE = 2.08;
const RING_HALF_WIDTH_FACTOR = RING_OUTER_SCALE * Math.hypot(COS_ROLL, SIN_ROLL * SIN_TILT);
const RING_HALF_HEIGHT_FACTOR = RING_OUTER_SCALE * Math.hypot(SIN_ROLL, COS_ROLL * SIN_TILT);
const OVERALL_HALF_HEIGHT_FACTOR = Math.max(1, RING_HALF_HEIGHT_FACTOR);

const MIN_PLANET_RADIUS = 5;
const MAX_PLANET_RADIUS = 15;
const ROTATION_PERIOD_SEC = 45;
const ROTATION_SPEED_RAD = (Math.PI * 2) / ROTATION_PERIOD_SEC;

const RAW_LIGHT_X = -0.65;
const RAW_LIGHT_Y = -0.55;
const RAW_LIGHT_Z = 0.52;
const LIGHT_LEN = Math.hypot(RAW_LIGHT_X, RAW_LIGHT_Y, RAW_LIGHT_Z);
const LIGHT_X = RAW_LIGHT_X / LIGHT_LEN;
const LIGHT_Y = RAW_LIGHT_Y / LIGHT_LEN;
const LIGHT_Z = RAW_LIGHT_Z / LIGHT_LEN;

const RING_SAMPLES: ReadonlyArray<readonly [number, number]> = [
	[0, 0],
	[0, -0.2],
	[0, 0.2],
];

interface Star {
	readonly col: number;
	readonly row: number;
	readonly phase: number;
	readonly period: number;
	readonly bright: boolean;
}

interface Meteor {
	readonly startCol: number;
	readonly startRow: number;
	readonly vx: number;
	readonly vy: number;
	readonly duration: number;
	elapsed: number;
}

interface PlanetLayout {
	readonly visible: boolean;
	readonly aspect: number;
	readonly centerCol: number;
	readonly centerRow: number;
	readonly radius: number;
	readonly planetMinCol: number;
	readonly planetMaxCol: number;
	readonly planetMinRow: number;
	readonly planetMaxRow: number;
	readonly ringMinCol: number;
	readonly ringMaxCol: number;
	readonly ringMinRow: number;
	readonly ringMaxRow: number;
}

function randomRange(min: number, max: number): number {
	return min + Math.random() * (max - min);
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function wrapPi(angle: number): number {
	const twoPi = Math.PI * 2;
	let wrapped = (angle + Math.PI) % twoPi;
	if (wrapped < 0) {
		wrapped += twoPi;
	}
	return wrapped - Math.PI;
}

function createHiddenLayout(aspect: number): PlanetLayout {
	return {
		visible: false,
		aspect,
		centerCol: 0,
		centerRow: 0,
		radius: 0,
		planetMinCol: 0,
		planetMaxCol: -1,
		planetMinRow: 0,
		planetMaxRow: -1,
		ringMinCol: 0,
		ringMaxCol: -1,
		ringMinRow: 0,
		ringMaxRow: -1,
	};
}

function computePlanetLayout(grid: AsciiGrid): PlanetLayout {
	const aspect = grid.cellHeight / Math.max(1, grid.cellWidth);
	const margin = grid.rightMarginRange;
	const marginCols = margin.endCol - margin.startCol;

	const padLeft = 2;
	const padRight = 2;
	const padTop = 2;
	const padBottom = 1.5;

	const availCols = marginCols - padLeft - padRight;
	const availRows = Math.min(grid.rows - padTop - padBottom, grid.rows * 0.48);

	if (availCols <= 0 || availRows <= 0) {
		return createHiddenLayout(aspect);
	}

	const maxRadiusByWidth = availCols / (2 * RING_HALF_WIDTH_FACTOR);
	const maxRadiusByHeight = (availRows * aspect) / (2 * OVERALL_HALF_HEIGHT_FACTOR);
	const radius = Math.min(MAX_PLANET_RADIUS, maxRadiusByWidth, maxRadiusByHeight);

	if (!Number.isFinite(radius) || radius < MIN_PLANET_RADIUS) {
		return createHiddenLayout(aspect);
	}

	const halfCols = radius * RING_HALF_WIDTH_FACTOR;
	const halfRows = (radius * OVERALL_HALF_HEIGHT_FACTOR) / aspect;

	const centerCol = margin.endCol - padRight - halfCols;
	const centerRow = grid.rows - padBottom - halfRows;

	const radiusRows = radius / aspect;

	return {
		visible: true,
		aspect,
		centerCol,
		centerRow,
		radius,
		planetMinCol: Math.max(margin.startCol, Math.floor(centerCol - radius - 1)),
		planetMaxCol: Math.min(margin.endCol - 1, Math.ceil(centerCol + radius + 1)),
		planetMinRow: Math.max(0, Math.floor(centerRow - radiusRows - 1)),
		planetMaxRow: Math.min(grid.rows - 1, Math.ceil(centerRow + radiusRows + 1)),
		ringMinCol: Math.max(margin.startCol, Math.floor(centerCol - halfCols - 1)),
		ringMaxCol: Math.min(margin.endCol - 1, Math.ceil(centerCol + halfCols + 1)),
		ringMinRow: Math.max(0, Math.floor(centerRow - halfRows - 1)),
		ringMaxRow: Math.min(grid.rows - 1, Math.ceil(centerRow + halfRows + 1)),
	};
}

function createStarLayer(): SceneLayer {
	let stars: Star[] = [];
	let currentTime = 0;

	return {
		colorVar: STAR_COLOR_VAR,
		init(grid: AsciiGrid): void {
			const totalCells = grid.cols * grid.rows;
			if (totalCells <= 0) {
				stars = [];
				return;
			}

			const targetCount = Math.min(
				totalCells,
				Math.max(STAR_MIN_COUNT, Math.floor(totalCells * STAR_DENSITY)),
			);
			const occupied = new Set<number>();
			const nextStars: Star[] = [];
			const maxAttempts = targetCount * 4;

			for (let attempt = 0; attempt < maxAttempts && nextStars.length < targetCount; attempt++) {
				const col = Math.floor(Math.random() * grid.cols);
				const row = Math.floor(Math.random() * grid.rows);
				const key = row * grid.cols + col;
				if (occupied.has(key)) {
					continue;
				}
				occupied.add(key);
				nextStars.push({
					col,
					row,
					phase: randomRange(0, Math.PI * 2),
					period: randomRange(STAR_MIN_PERIOD_SEC, STAR_MAX_PERIOD_SEC),
					bright: Math.random() < 0.25,
				});
			}

			stars = nextStars;
		},
		update(t: number, _dt: number): void {
			currentTime = t;
		},
		draw(grid: AsciiGrid): void {
			const twoPi = Math.PI * 2;
			for (const star of stars) {
				const wave = 0.5 + 0.5 * Math.sin((currentTime * twoPi) / star.period + star.phase);
				let ch = " ";
				if (star.bright) {
					if (wave >= 0.78) {
						ch = "*";
					} else if (wave >= 0.44) {
						ch = "+";
					} else if (wave >= 0.18) {
						ch = ".";
					}
				} else {
					if (wave >= 0.84) {
						ch = "+";
					} else if (wave >= 0.22) {
						ch = ".";
					}
				}
				if (ch !== " ") {
					grid.set(star.col, star.row, ch);
				}
			}
		},
	};
}

function createMeteorLayer(): SceneLayer {
	let gridCols = 0;
	let gridRows = 0;
	let aspect = 2;
	let activeMeteor: Meteor | null = null;
	let nextDelay = randomRange(METEOR_INITIAL_MIN_DELAY_SEC, METEOR_INITIAL_MAX_DELAY_SEC);

	function spawnMeteor(): Meteor {
		const dir = Math.random() < 0.5 ? 1 : -1;
		const speedX = randomRange(32, 46);
		const slope = randomRange(0.45, 0.7);
		const vx = dir * speedX;
		const vy = (speedX * slope) / Math.max(1, aspect);

		const minCol = dir > 0 ? Math.floor(gridCols * 0.05) : Math.floor(gridCols * 0.35);
		const maxCol = dir > 0 ? Math.floor(gridCols * 0.65) : Math.floor(gridCols * 0.95);
		const startCol = randomRange(minCol, Math.max(minCol + 1, maxCol));
		const startRow = randomRange(0, Math.max(1, gridRows * 0.35));

		return {
			startCol,
			startRow,
			vx,
			vy,
			duration: randomRange(0.85, 1.45),
			elapsed: 0,
		};
	}

	return {
		colorVar: METEOR_COLOR_VAR,
		init(grid: AsciiGrid): void {
			gridCols = grid.cols;
			gridRows = grid.rows;
			aspect = grid.cellHeight / Math.max(1, grid.cellWidth);

			if (
				activeMeteor &&
				(activeMeteor.startCol >= gridCols || activeMeteor.startRow >= gridRows)
			) {
				activeMeteor = null;
			}
		},
		update(_t: number, dt: number): void {
			if (gridCols <= 0 || gridRows <= 0 || dt <= 0) {
				return;
			}

			if (activeMeteor) {
				activeMeteor.elapsed += dt;
				if (activeMeteor.elapsed >= activeMeteor.duration) {
					activeMeteor = null;
					nextDelay = randomRange(METEOR_MIN_DELAY_SEC, METEOR_MAX_DELAY_SEC);
				}
				return;
			}

			nextDelay -= dt;
			if (nextDelay <= 0) {
				activeMeteor = spawnMeteor();
			}
		},
		draw(grid: AsciiGrid): void {
			if (!activeMeteor) {
				return;
			}

			const { startCol, startRow, vx, vy, duration, elapsed } = activeMeteor;
			const remaining = duration - elapsed;
			const tailLimit =
				elapsed < 0.14
					? Math.max(2, Math.floor((elapsed / 0.14) * METEOR_TAIL_CHARS.length))
					: remaining < 0.18
						? Math.max(1, Math.floor((remaining / 0.18) * METEOR_TAIL_CHARS.length))
						: METEOR_TAIL_CHARS.length;

			// Draw from tail to head so the head overwrites overlapping tail cells.
			for (let i = tailLimit - 1; i >= 0; i--) {
				const sampleTime = elapsed - i * METEOR_TAIL_STEP_SEC;
				if (sampleTime < 0) {
					continue;
				}
				const col = Math.floor(startCol + vx * sampleTime);
				const row = Math.floor(startRow + vy * sampleTime);
				if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) {
					continue;
				}
				const ch = i === 0 && remaining < 0.1 ? "." : METEOR_TAIL_CHARS[i];
				grid.set(col, row, ch);
			}
		},
	};
}

function drawRingHalf(grid: AsciiGrid, layout: PlanetLayout, isFront: boolean): void {
	if (!layout.visible) {
		return;
	}

	const { aspect, centerCol, centerRow, radius } = layout;
	const rIn = radius * RING_INNER_SCALE;
	const rOut = radius * RING_OUTER_SCALE;
	const rSpan = rOut - rIn;

	for (let row = layout.ringMinRow; row <= layout.ringMaxRow; row++) {
		const baseY = (row + 0.5 - centerRow) * aspect;
		for (let col = layout.ringMinCol; col <= layout.ringMaxCol; col++) {
			const baseX = col + 0.5 - centerCol;

			let bestDistFromCenter = Infinity;
			let bestNormU = 0;
			let bestX = 0;
			let bestY = 0;
			let hit = false;

			for (let s = 0; s < RING_SAMPLES.length; s++) {
				const [dc, dr] = RING_SAMPLES[s];
				const x = baseX + dc;
				const y = baseY + dr * aspect;

				const xp = x * COS_ROLL + y * SIN_ROLL;
				const yr = -x * SIN_ROLL + y * COS_ROLL;
				const sampleIsFront = yr >= 0;
				if (sampleIsFront !== isFront) {
					continue;
				}

				const z0 = yr / SIN_TILT;
				const r = Math.hypot(xp, z0);
				if (r < rIn || r > rOut) {
					continue;
				}

				const u = (r - rIn) / rSpan;
				const distFromCenter = Math.abs(u - 0.5);
				if (s === 0) {
					bestNormU = u;
					bestX = x;
					bestY = y;
					hit = true;
					break;
				}

				if (distFromCenter < bestDistFromCenter) {
					bestDistFromCenter = distFromCenter;
					bestNormU = u;
					bestX = x;
					bestY = y;
					hit = true;
				}
			}

			if (!hit) {
				continue;
			}

			const light = clamp(0.5 + (0.5 * (bestX * LIGHT_X + bestY * LIGHT_Y)) / rOut, 0, 1);
			let ch: string;
			if (bestNormU < 0.16 || bestNormU > 0.84) {
				ch = "~";
			} else if (light >= 0.42 && bestNormU >= 0.26 && bestNormU <= 0.74) {
				ch = "=";
			} else {
				ch = "-";
			}
			grid.set(col, row, ch);
		}
	}
}

function createRingedPlanetScene(): Scene {
	let layout: PlanetLayout = createHiddenLayout(2);
	let rotationAngle = 0;

	const backRingLayer: SceneLayer = {
		colorVar: RING_COLOR_VAR,
		init(grid: AsciiGrid): void {
			layout = computePlanetLayout(grid);
		},
		update(t: number, _dt: number): void {
			rotationAngle = t * ROTATION_SPEED_RAD;
		},
		draw(grid: AsciiGrid): void {
			drawRingHalf(grid, layout, false);
		},
	};

	const planetLayer: SceneLayer = {
		colorVar: PLANET_COLOR_VAR,
		init(_grid: AsciiGrid): void {
			// Layout is computed in backRingLayer.init, which runs right before this layer.
		},
		update(_t: number, _dt: number): void {
			// Rotation angle is updated in backRingLayer.update.
		},
		draw(grid: AsciiGrid): void {
			if (!layout.visible) {
				return;
			}

			const { aspect, centerCol, centerRow, radius } = layout;
			const rSq = radius * radius;

			for (let row = layout.planetMinRow; row <= layout.planetMaxRow; row++) {
				const y = (row + 0.5 - centerRow) * aspect;
				const ySq = y * y;
				for (let col = layout.planetMinCol; col <= layout.planetMaxCol; col++) {
					const x = col + 0.5 - centerCol;
					const distSq = x * x + ySq;
					if (distSq > rSq) {
						continue;
					}

					const z = Math.sqrt(rSq - distSq);
					const dot = (x * LIGHT_X + y * LIGHT_Y + z * LIGHT_Z) / radius;

					const xp = x * COS_ROLL + y * SIN_ROLL;
					const yr = -x * SIN_ROLL + y * COS_ROLL;
					const yp = yr * COS_TILT - z * SIN_TILT;
					const zp = yr * SIN_TILT + z * COS_TILT;

					const lat = clamp(yp / radius, -1, 1);
					const lon = Math.atan2(xp, zp) + rotationAngle;

					const band = 0.13 * Math.sin(lat * 10.5) + 0.06 * Math.cos(lat * 21.0 + 0.7);
					const swirl =
						0.11 * Math.sin(lon * 2 + lat * 6.0) +
						0.07 * Math.cos(lon * 3 - lat * 11.0);
					const dLon = wrapPi(lon);
					const dLat = lat - 0.22;
					const spot = 0.22 * Math.exp(-(dLon * dLon) / 0.12 - (dLat * dLat) / 0.025);
					const pattern = band + swirl + spot;

					const lambert = Math.max(0, dot);
					const baseLight =
						dot >= 0
							? 0.14 + 0.84 * Math.pow(dot, 0.85)
							: Math.max(0.02, 0.14 + dot * 0.22);
					const shade = clamp(baseLight + pattern * (0.35 + 0.65 * lambert), 0, 0.999);
					const charIdx = Math.floor(shade * SHADE_CHARS.length);

					grid.set(col, row, SHADE_CHARS[charIdx]);
				}
			}
		},
	};

	const frontRingLayer: SceneLayer = {
		colorVar: RING_COLOR_VAR,
		init(_grid: AsciiGrid): void {
			// Layout is shared with backRingLayer.
		},
		update(_t: number, _dt: number): void {
			// No independent animation state needed.
		},
		draw(grid: AsciiGrid): void {
			drawRingHalf(grid, layout, true);
		},
	};

	return {
		id: "ringed-planet",
		name: "Ringed Planet",
		layers: [
			createStarLayer(),
			createMeteorLayer(),
			backRingLayer,
			planetLayer,
			frontRingLayer,
		],
	};
}

export const ringedPlanetScene: Scene = createRingedPlanetScene();
