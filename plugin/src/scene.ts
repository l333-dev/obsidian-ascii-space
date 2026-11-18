import type { AsciiGrid, GridLayerOutput } from "./grid";

/**
 * A single drawable layer within a scene.
 */
export interface SceneLayer {
	/** Optional CSS custom property name (e.g., `--glyph-orbit-star`) for this layer's color. */
	readonly colorVar?: string;
	/** Called when the scene starts and whenever the grid dimensions change. */
	init(grid: AsciiGrid): void;
	/** Advance animation state. `t` and `dt` are in seconds after applying speed multiplier. */
	update(t: number, dt: number): void;
	/** Write characters to `grid`. Spaces (" ") are transparent when compositing layers. */
	draw(grid: AsciiGrid): void;
}

/**
 * A selectable background scene composed of one or more stacked layers.
 */
export interface Scene {
	readonly id: string;
	readonly name: string;
	/** Layers ordered from bottom (index 0) to top. */
	readonly layers: readonly SceneLayer[];
}

/**
 * Manages the active scene's elapsed time, per-layer character buffers, and composited rendering.
 */
export class SceneRunner {
	private scene: Scene | null = null;
	private layerBuffers: string[][] = [];
	private elapsedTime = 0;

	hasScene(): boolean {
		return this.scene !== null;
	}

	getSceneId(): string | null {
		return this.scene?.id ?? null;
	}

	setScene(scene: Scene, grid: AsciiGrid): void {
		this.scene = scene;
		this.elapsedTime = 0;
		this.allocateAndInit(grid);
	}

	handleGridResize(grid: AsciiGrid): void {
		if (!this.scene) {
			return;
		}
		this.allocateAndInit(grid);
		for (const layer of this.scene.layers) {
			layer.update(this.elapsedTime, 0);
		}
	}

	step(dtSeconds: number, speed: number, grid: AsciiGrid): void {
		if (!this.scene) {
			return;
		}
		const scaledDt = Math.max(0, dtSeconds) * speed;
		this.elapsedTime += scaledDt;

		for (const layer of this.scene.layers) {
			layer.update(this.elapsedTime, scaledDt);
		}
		this.draw(grid);
	}

	draw(grid: AsciiGrid): void {
		if (!this.scene) {
			return;
		}
		this.ensureBuffers(grid);

		const outputs: GridLayerOutput[] = [];
		for (let i = 0; i < this.scene.layers.length; i++) {
			const layer = this.scene.layers[i];
			const buffer = this.layerBuffers[i];
			buffer.fill(" ");
			grid.useBuffer(buffer);
			layer.draw(grid);
			outputs.push({
				buffer,
				color: grid.resolveColor(layer.colorVar),
			});
		}

		grid.renderLayers(outputs);
	}

	private allocateAndInit(grid: AsciiGrid): void {
		if (!this.scene) {
			return;
		}
		this.layerBuffers = this.scene.layers.map(() => grid.allocateBuffer());
		for (let i = 0; i < this.scene.layers.length; i++) {
			grid.useBuffer(this.layerBuffers[i]);
			this.scene.layers[i].init(grid);
		}
	}

	private ensureBuffers(grid: AsciiGrid): void {
		if (!this.scene) {
			return;
		}
		const expectedLength = grid.cols * grid.rows;
		if (
			this.layerBuffers.length !== this.scene.layers.length ||
			this.layerBuffers.some((buf) => buf.length !== expectedLength)
		) {
			this.layerBuffers = this.scene.layers.map(() => grid.allocateBuffer());
		}
	}
}
