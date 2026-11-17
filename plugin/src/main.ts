import { Plugin } from "obsidian";
import { AsciiGrid, fillPlaceholderPattern } from "./grid";

export default class GlyphOrbitPlugin extends Plugin {
	private canvas: HTMLCanvasElement | null = null;
	private grid: AsciiGrid | null = null;

	private readonly handleResize = (): void => {
		this.redraw();
	};

	onload(): void {
		const canvas = document.createElement("canvas");
		canvas.className = "glyph-orbit-canvas";
		canvas.setAttribute("aria-hidden", "true");
		document.body.prepend(canvas);

		this.canvas = canvas;
		this.grid = new AsciiGrid(canvas);
		this.redraw();

		window.addEventListener("resize", this.handleResize);
	}

	onunload(): void {
		window.removeEventListener("resize", this.handleResize);
		this.canvas?.remove();
		this.canvas = null;
		this.grid = null;
	}

	private redraw(): void {
		if (!this.grid) {
			return;
		}
		this.grid.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
		fillPlaceholderPattern(this.grid);
		this.grid.render();
	}
}
