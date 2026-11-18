import type { AsciiGrid } from "../grid";
import type { Scene, SceneLayer } from "../scene";

const LABEL = "GLYPH ORBIT";

function createStarLayer(): SceneLayer {
	let scrollCols = 0;

	return {
		colorVar: "--glyph-orbit-star",
		init(_grid: AsciiGrid): void {
			scrollCols = 0;
		},
		update(t: number, _dt: number): void {
			scrollCols = Math.floor(t * 2);
		},
		draw(grid: AsciiGrid): void {
			for (let row = 0; row < grid.rows; row++) {
				for (let col = 0; col < grid.cols; col++) {
					const worldCol = col + scrollCols;
					const hash = (Math.imul(worldCol + 1, 73856093) ^ Math.imul(row + 1, 19349663)) >>> 0;
					const bucket = hash % 256;
					if (bucket < 4) {
						grid.set(col, row, ".");
					} else if (bucket === 4) {
						grid.set(col, row, "*");
					}
				}
			}
		},
	};
}

function createLabelLayer(): SceneLayer {
	let gridCols = 0;
	let gridRows = 0;
	let labelCol = 0;
	let labelRow = 0;

	return {
		init(grid: AsciiGrid): void {
			gridCols = grid.cols;
			gridRows = grid.rows;
			labelCol = Math.max(0, gridCols - LABEL.length - 4);
			labelRow = Math.max(0, gridRows - 4);
		},
		update(t: number, _dt: number): void {
			const minCol = 2;
			const maxCol = Math.max(minCol, gridCols - LABEL.length - 2);
			const travel = maxCol - minCol;

			if (travel <= 0) {
				labelCol = Math.max(0, Math.floor((gridCols - LABEL.length) / 2));
			} else {
				const cycle = travel * 2;
				const phase = (((t * 6) % cycle) + cycle) % cycle;
				const offset = phase <= travel ? phase : cycle - phase;
				labelCol = Math.round(minCol + offset);
			}

			const baseRow = Math.max(0, gridRows - 4);
			labelRow = Math.max(0, Math.min(gridRows - 1, baseRow + Math.round(Math.sin(t * 0.8))));
		},
		draw(grid: AsciiGrid): void {
			grid.writeText(labelCol, labelRow, LABEL);
		},
	};
}

export const starfieldScene: Scene = {
	id: "starfield",
	name: "Starfield",
	layers: [createStarLayer(), createLabelLayer()],
};
