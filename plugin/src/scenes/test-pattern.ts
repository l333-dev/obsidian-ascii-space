import type { AsciiGrid } from "../grid";
import type { Scene, SceneLayer } from "../scene";

function createDiagonalWaveLayer(): SceneLayer {
	let offset = 0;

	return {
		init(_grid: AsciiGrid): void {
			offset = 0;
		},
		update(t: number, _dt: number): void {
			offset = Math.floor(t * 5);
		},
		draw(grid: AsciiGrid): void {
			const period = 8;
			for (let row = 0; row < grid.rows; row++) {
				for (let col = 0; col < grid.cols; col++) {
					const phase = (((col + row - offset) % period) + period) % period;
					if (phase === 0) {
						grid.set(col, row, "/");
					} else if (phase === 1) {
						grid.set(col, row, ".");
					}
				}
			}
		},
	};
}

export const testPatternScene: Scene = {
	id: "test-pattern",
	name: "Test Pattern",
	layers: [createDiagonalWaveLayer()],
};
