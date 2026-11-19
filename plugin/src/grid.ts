const DEFAULT_FONT_FAMILY =
	'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';
const DEFAULT_FONT_SIZE = 14;
const DEFAULT_GLYPH_COLOR = "rgba(128, 128, 128, 0.35)";

export interface GridLayerOutput {
	readonly buffer: readonly string[];
	readonly color: string;
}

export interface GridColRange {
	/** Inclusive starting column index. */
	readonly startCol: number;
	/** Exclusive ending column index. */
	readonly endCol: number;
}

function clampCol(col: number, maxCols: number): number {
	return Math.max(0, Math.min(maxCols, col));
}

function rangesEqual(a: GridColRange | null, b: GridColRange | null): boolean {
	if (a === b) {
		return true;
	}
	if (!a || !b) {
		return false;
	}
	return a.startCol === b.startCol && a.endCol === b.endCol;
}

/**
 * Character-cell grid backed by an HTML5 2D canvas.
 * Keeps character buffer state separate from plugin lifecycle so scenes and layers can draw onto it.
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

	/** Column range occupied by the active note body, or null if unavailable. */
	bodyRange: GridColRange | null = null;
	/** Column range of the editor root split, or null to fall back to the full grid. */
	workspaceRootRange: GridColRange | null = null;
	/** Available right-side margin columns from body right edge (or root left) to root right edge. */
	rightMarginRange: GridColRange = { startCol: 0, endCol: 0 };

	private fontFamily = DEFAULT_FONT_FAMILY;
	private cells: string[] = [];
	private compositeChars: string[] = [];
	private compositeColors: string[] = [];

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
	 * re-measure monospace cell metrics, and allocate fresh character buffers.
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

		const total = this.cols * this.rows;
		this.cells = new Array<string>(total).fill(" ");
		this.compositeChars = new Array<string>(total).fill(" ");
		this.compositeColors = new Array<string>(total).fill("");

		this.setLayoutRanges(this.bodyRange, this.workspaceRootRange);
	}

	/**
	 * Update the note body and workspace root column ranges and recompute `rightMarginRange`.
	 * Returns `true` if any of the ranges changed.
	 */
	setLayoutRanges(
		bodyRange: GridColRange | null,
		workspaceRootRange: GridColRange | null,
	): boolean {
		const nextRoot = workspaceRootRange
			? {
					startCol: clampCol(Math.ceil(workspaceRootRange.startCol), this.cols),
					endCol: Math.max(
						clampCol(Math.ceil(workspaceRootRange.startCol), this.cols),
						clampCol(Math.floor(workspaceRootRange.endCol), this.cols),
					),
				}
			: null;

		const nextBody = bodyRange
			? {
					startCol: clampCol(Math.floor(bodyRange.startCol), this.cols),
					endCol: Math.max(
						clampCol(Math.floor(bodyRange.startCol), this.cols),
						clampCol(Math.ceil(bodyRange.endCol), this.cols),
					),
				}
			: null;

		const effectiveRoot = nextRoot ?? { startCol: 0, endCol: this.cols };
		const nextRightMargin: GridColRange = nextBody
			? {
					startCol: Math.min(effectiveRoot.endCol, Math.max(effectiveRoot.startCol, nextBody.endCol)),
					endCol: effectiveRoot.endCol,
				}
			: {
					startCol: effectiveRoot.startCol,
					endCol: effectiveRoot.endCol,
				};

		const changed =
			!rangesEqual(this.bodyRange, nextBody) ||
			!rangesEqual(this.workspaceRootRange, nextRoot) ||
			!rangesEqual(this.rightMarginRange, nextRightMargin);

		this.bodyRange = nextBody;
		this.workspaceRootRange = nextRoot;
		this.rightMarginRange = nextRightMargin;

		return changed;
	}

	allocateBuffer(): string[] {
		return new Array<string>(this.cols * this.rows).fill(" ");
	}

	useBuffer(buffer: string[]): void {
		const total = this.cols * this.rows;
		if (buffer.length !== total) {
			buffer.length = total;
			buffer.fill(" ");
		}
		this.cells = buffer;
	}

	clear(fill = " "): void {
		const ch = fill.length > 0 ? fill[0] : " ";
		this.cells.fill(ch);
	}

	clearCanvas(): void {
		this.ctx.clearRect(0, 0, this.viewportWidth, this.viewportHeight);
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
	 * Resolve text color from an optional layer CSS variable, falling back to
	 * `--glyph-orbit-color` and then Obsidian's `--text-faint`.
	 * Assigning to `canvas.style.color` lets the browser resolve nested CSS `var(...)` values
	 * into a concrete color string that `ctx.fillStyle` can consume.
	 */
	resolveColor(colorVar?: string): string {
		const styles = getComputedStyle(this.canvas);
		const normalizedVar = colorVar?.trim()
			? colorVar.trim().startsWith("--")
				? colorVar.trim()
				: `--${colorVar.trim()}`
			: null;

		const candidates = normalizedVar
			? [normalizedVar, "--glyph-orbit-color", "--text-faint"]
			: ["--glyph-orbit-color", "--text-faint"];

		let matchedVar: string | null = null;
		for (const varName of candidates) {
			if (styles.getPropertyValue(varName).trim()) {
				matchedVar = varName;
				break;
			}
		}

		this.canvas.style.color = matchedVar ? `var(${matchedVar})` : DEFAULT_GLYPH_COLOR;
		const resolved = getComputedStyle(this.canvas).color.trim();
		return resolved || DEFAULT_GLYPH_COLOR;
	}

	render(color: string = this.resolveColor()): void {
		this.renderLayers([{ buffer: this.cells, color }]);
	}

	/**
	 * Composite layers from bottom (index 0) to top and draw non-space glyphs to the canvas.
	 * Spaces (" ") are treated as transparent so lower layers remain visible underneath.
	 */
	renderLayers(layers: ReadonlyArray<GridLayerOutput>): void {
		const total = this.cols * this.rows;
		if (this.compositeChars.length !== total) {
			this.compositeChars = new Array<string>(total).fill(" ");
			this.compositeColors = new Array<string>(total).fill("");
		} else {
			this.compositeChars.fill(" ");
			this.compositeColors.fill("");
		}

		for (const layer of layers) {
			const buf = layer.buffer;
			const limit = Math.min(total, buf.length);
			for (let i = 0; i < limit; i++) {
				const ch = buf[i];
				if (ch && ch !== " ") {
					this.compositeChars[i] = ch;
					this.compositeColors[i] = layer.color;
				}
			}
		}

		this.clearCanvas();
		this.ctx.font = `${this.fontSize}px ${this.fontFamily}`;
		this.ctx.textBaseline = "top";
		this.ctx.textAlign = "left";

		let activeColor = "";
		for (let row = 0; row < this.rows; row++) {
			const rowOffset = row * this.cols;
			const y = row * this.cellHeight;
			for (let col = 0; col < this.cols; col++) {
				const idx = rowOffset + col;
				const ch = this.compositeChars[idx];
				if (ch === " ") {
					continue;
				}
				const color = this.compositeColors[idx];
				if (color !== activeColor) {
					this.ctx.fillStyle = color;
					activeColor = color;
				}
				this.ctx.fillText(ch, col * this.cellWidth, y);
			}
		}
	}
}
