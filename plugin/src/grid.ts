const DEFAULT_FONT_FAMILY =
	'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
const DEFAULT_FONT_SIZE = 14;
const DEFAULT_GLYPH_COLOR = "rgba(128, 128, 128, 0.35)";

/**
 * Character-cell grid backed by an HTML5 2D canvas.
 * Keeps character buffer state separate from plugin lifecycle so scenes can draw onto it later.
 */
export class AsciiGrid {
	readonly canvas: HTMLCanvasElement;
	private readonly ctx: CanvasRenderingContext2D;
	private readonly fontSize: number;

	cols = 0;
	rows = 0;
	cellWidth = 8;
	cellHeight = 20;
	viewportWidth = 0;
	viewportHeight = 0;

	private fontFamily = DEFAULT_FONT_FAMILY;
	private cells: string[] = [];

	constructor(canvas: HTMLCanvasElement, fontSize = DEFAULT_FONT_SIZE) {
		const ctx = canvas.getContext("2d");
		if (!ctx) {
			throw new Error("Glyph Orbit: failed to acquire 2D canvas context.");
		}
		this.canvas = canvas;
		this.ctx = ctx;
		this.fontSize = fontSize;
	}

	/**
	 * Resize the canvas backing store for the current viewport and devicePixelRatio,
	 * re-measure monospace cell metrics, and allocate a fresh character buffer.
	 */
	resize(
		viewportWidth: number,
		viewportHeight: number,
		dpr: number = window.devicePixelRatio || 1,
	): void {
		const safeWidth = Math.max(1, viewportWidth);
		const safeHeight = Math.max(1, viewportHeight);
		const safeDpr = dpr > 0 ? dpr : 1;

		this.viewportWidth = safeWidth;
		this.viewportHeight = safeHeight;

		this.canvas.width = Math.max(1, Math.floor(safeWidth * safeDpr));
		this.canvas.height = Math.max(1, Math.floor(safeHeight * safeDpr));
		this.ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);

		const computedFont = getComputedStyle(this.canvas).fontFamily.trim();
		this.fontFamily = computedFont || DEFAULT_FONT_FAMILY;
		this.ctx.font = `${this.fontSize}px ${this.fontFamily}`;

		const metrics = this.ctx.measureText("M");
		this.cellWidth = Math.max(1, metrics.width || this.fontSize * 0.6);
		this.cellHeight = Math.max(1, Math.ceil(this.fontSize * 1.4));

		this.cols = Math.max(1, Math.floor(safeWidth / this.cellWidth));
		this.rows = Math.max(1, Math.floor(safeHeight / this.cellHeight));
		this.cells = new Array<string>(this.cols * this.rows).fill(" ");
	}

	clear(fill = " "): void {
		const ch = fill.length > 0 ? fill[0] : " ";
		this.cells.fill(ch);
	}

	set(col: number, row: number, ch: string): void {
		const c = Math.floor(col);
		const r = Math.floor(row);
		if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) {
			return;
		}
		this.cells[r * this.cols + c] = ch.length > 0 ? ch[0] : " ";
	}

	get(col: number, row: number): string {
		const c = Math.floor(col);
		const r = Math.floor(row);
		if (c < 0 || c >= this.cols || r < 0 || r >= this.rows) {
			return " ";
		}
		return this.cells[r * this.cols + c];
	}

	writeText(col: number, row: number, text: string): void {
		for (let i = 0; i < text.length; i++) {
			this.set(col + i, row, text[i]);
		}
	}

	/**
	 * Resolve text color from `--glyph-orbit-color`, falling back to Obsidian's `--text-faint`.
	 * Assigning to `canvas.style.color` lets the browser resolve nested CSS `var(...)` values
	 * into a concrete color string that `ctx.fillStyle` can consume.
	 */
	resolveColor(): string {
		const styles = getComputedStyle(this.canvas);
		const custom = styles.getPropertyValue("--glyph-orbit-color").trim();
		const faint = styles.getPropertyValue("--text-faint").trim();

		if (custom) {
			this.canvas.style.color = "var(--glyph-orbit-color)";
		} else if (faint) {
			this.canvas.style.color = "var(--text-faint)";
		} else {
			this.canvas.style.color = DEFAULT_GLYPH_COLOR;
		}

		const resolved = getComputedStyle(this.canvas).color.trim();
		return resolved || DEFAULT_GLYPH_COLOR;
	}

	render(color: string = this.resolveColor()): void {
		this.ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
		this.ctx.font = `${this.fontSize}px ${this.fontFamily}`;
		this.ctx.fillStyle = color;
		this.ctx.textBaseline = "top";
		this.ctx.textAlign = "left";

		for (let row = 0; row < this.rows; row++) {
			const rowOffset = row * this.cols;
			const y = row * this.cellHeight;
			for (let col = 0; col < this.cols; col++) {
				const ch = this.cells[rowOffset + col];
				if (ch === " ") {
					continue;
				}
				this.ctx.fillText(ch, col * this.cellWidth, y);
			}
		}
	}
}

/**
 * Fill the grid with a static starfield sample pattern for scaffold verification.
 */
export function fillPlaceholderPattern(grid: AsciiGrid): void {
	grid.clear();

	for (let row = 0; row < grid.rows; row++) {
		for (let col = 0; col < grid.cols; col++) {
			// Deterministic spatial hash avoids jitter across window resizes.
			const hash = (((col + 1) * 73856093) ^ ((row + 1) * 19349663)) >>> 0;
			const bucket = hash % 256;
			if (bucket < 4) {
				grid.set(col, row, ".");
			} else if (bucket === 4) {
				grid.set(col, row, "*");
			}
		}
	}

	const label = "GLYPH ORBIT";
	const labelRow = Math.max(0, grid.rows - 3);
	const labelCol = Math.max(0, grid.cols - label.length - 4);
	for (let i = -1; i <= label.length; i++) {
		grid.set(labelCol + i, labelRow, " ");
	}
	grid.writeText(labelCol, labelRow, label);
}
