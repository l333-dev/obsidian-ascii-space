import { MarkdownView, Platform, Plugin } from "obsidian";
import { AsciiGrid, GridColRange } from "./grid";
import { SceneRunner } from "./scene";
import { findSceneById } from "./scenes";
import {
	DEFAULT_SETTINGS,
	GlyphOrbitSettings,
	GlyphOrbitSettingTab,
	sanitizeSettings,
} from "./settings";

const MAX_FRAME_DT_SECONDS = 0.5;

export default class GlyphOrbitPlugin extends Plugin {
	settings: GlyphOrbitSettings = { ...DEFAULT_SETTINGS };

	private canvas: HTMLCanvasElement | null = null;
	private grid: AsciiGrid | null = null;
	private readonly runner = new SceneRunner();

	private rafId: number | null = null;
	private lastTickTime = 0;
	private lastRenderTime = 0;
	private isUnloaded = false;
	private saveQueue: Promise<void> = Promise.resolve();

	private readonly handleResize = (): void => {
		this.syncGridSize(false);
		this.redrawCurrentFrame();
	};

	private readonly handleLayoutChange = (): void => {
		if (!this.grid || this.isUnloaded) {
			return;
		}
		const layoutChanged = this.syncLayoutRanges();
		if (!layoutChanged) {
			return;
		}
		this.runner.handleGridResize(this.grid);
		this.redrawCurrentFrame();
	};

	private readonly tick = (now: number): void => {
		this.rafId = null;
		if (this.isUnloaded || !this.grid || !this.shouldAnimate()) {
			return;
		}

		const minIntervalMs = 1000 / this.settings.fps;
		if (this.lastRenderTime !== 0 && now >= this.lastRenderTime && now - this.lastRenderTime < minIntervalMs) {
			this.rafId = window.requestAnimationFrame(this.tick);
			return;
		}

		const rawDtSeconds =
			this.lastTickTime === 0
				? 0
				: Math.min(MAX_FRAME_DT_SECONDS, Math.max(0, (now - this.lastTickTime) / 1000));
		this.lastTickTime = now;
		this.lastRenderTime = now;

		this.runner.step(rawDtSeconds, this.settings.speed, this.grid);
		this.rafId = window.requestAnimationFrame(this.tick);
	};

	async onload(): Promise<void> {
		this.isUnloaded = false;
		this.settings = sanitizeSettings(await this.loadData());
		if (this.isUnloaded) {
			return;
		}

		const canvas = document.createElement("canvas");
		canvas.className = "glyph-orbit-canvas";
		canvas.setAttribute("aria-hidden", "true");
		document.body.prepend(canvas);

		this.canvas = canvas;
		this.grid = new AsciiGrid(canvas);
		this.applyOpacity();
		this.syncGridSize(true);

		this.addSettingTab(new GlyphOrbitSettingTab(this.app, this));
		this.registerDomEvent(window, "resize", this.handleResize);
		this.registerEvent(this.app.workspace.on("layout-change", this.handleLayoutChange));
		this.registerEvent(this.app.workspace.on("active-leaf-change", this.handleLayoutChange));
		this.registerEvent(this.app.workspace.on("resize", this.handleLayoutChange));
		this.app.workspace.onLayoutReady(() => {
			if (!this.isUnloaded) {
				this.handleLayoutChange();
			}
		});
		this.syncPlaybackState();
	}

	onunload(): void {
		this.isUnloaded = true;
		this.stopLoop();
		this.canvas?.remove();
		this.canvas = null;
		this.grid = null;
	}

	updateSettings(patch: Partial<GlyphOrbitSettings>): void {
		const prevSceneId = this.settings.sceneId;
		this.settings = sanitizeSettings({ ...this.settings, ...patch });

		this.applyOpacity();

		if (this.grid && this.settings.sceneId !== prevSceneId) {
			this.syncLayoutRanges();
			this.runner.setScene(findSceneById(this.settings.sceneId), this.grid);
			if (this.shouldAnimate()) {
				this.runner.step(0, this.settings.speed, this.grid);
			}
		}

		this.syncPlaybackState();

		const snapshot = { ...this.settings };
		this.saveQueue = this.saveQueue.then(() => this.saveData(snapshot));
	}

	private shouldAnimate(): boolean {
		return this.settings.enabled && (!Platform.isMobile || this.settings.enableOnMobile);
	}

	private applyOpacity(): void {
		if (!this.canvas) {
			return;
		}
		this.canvas.style.opacity = String(this.settings.opacity / 100);
	}

	private redrawCurrentFrame(): void {
		if (!this.grid) {
			return;
		}
		if (this.shouldAnimate()) {
			this.runner.draw(this.grid);
		} else {
			this.grid.clearCanvas();
		}
	}

	private syncGridSize(forceInit: boolean): void {
		if (!this.grid) {
			return;
		}
		const prevCols = this.grid.cols;
		const prevRows = this.grid.rows;
		const prevCellWidth = this.grid.cellWidth;
		const prevCellHeight = this.grid.cellHeight;
		this.grid.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
		const layoutChanged = this.syncLayoutRanges();

		if (forceInit || !this.runner.hasScene()) {
			this.runner.setScene(findSceneById(this.settings.sceneId), this.grid);
		} else if (
			this.grid.cols !== prevCols ||
			this.grid.rows !== prevRows ||
			this.grid.cellWidth !== prevCellWidth ||
			this.grid.cellHeight !== prevCellHeight ||
			layoutChanged
		) {
			this.runner.handleGridResize(this.grid);
		}
	}

	private syncLayoutRanges(): boolean {
		if (!this.grid) {
			return false;
		}
		const { bodyRange, workspaceRootRange } = this.measureLayoutRanges();
		return this.grid.setLayoutRanges(bodyRange, workspaceRootRange);
	}

	private measureLayoutRanges(): {
		bodyRange: GridColRange | null;
		workspaceRootRange: GridColRange | null;
	} {
		if (!this.grid || this.grid.cellWidth <= 0) {
			return { bodyRange: null, workspaceRootRange: null };
		}

		const cellWidth = this.grid.cellWidth;
		let workspaceRootRange: GridColRange | null = null;
		const rootEl = document.querySelector(".workspace-split.mod-root");
		if (rootEl instanceof HTMLElement) {
			const rootRect = rootEl.getBoundingClientRect();
			if (rootRect.width > 0) {
				workspaceRootRange = {
					startCol: rootRect.left / cellWidth,
					endCol: rootRect.right / cellWidth,
				};
			}
		}

		let bodyRange: GridColRange | null = null;
		const markdownView = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (markdownView) {
			const selectors =
				markdownView.getMode() === "preview"
					? [".markdown-preview-sizer", ".cm-sizer"]
					: [".cm-sizer", ".markdown-preview-sizer"];
			const bodyRect =
				this.findVisibleElementRect(markdownView.contentEl, selectors) ??
				this.findVisibleElementRect(markdownView.containerEl, selectors);
			if (bodyRect) {
				bodyRange = {
					startCol: bodyRect.left / cellWidth,
					endCol: bodyRect.right / cellWidth,
				};
			}
		}

		return { bodyRange, workspaceRootRange };
	}

	private findVisibleElementRect(root: HTMLElement, selectors: readonly string[]): DOMRect | null {
		for (const selector of selectors) {
			const el = root.querySelector(selector);
			if (el instanceof HTMLElement) {
				const rect = el.getBoundingClientRect();
				if (rect.width > 0) {
					return rect;
				}
			}
		}
		return null;
	}

	private syncPlaybackState(): void {
		if (!this.grid) {
			return;
		}
		if (!this.shouldAnimate()) {
			this.stopLoop();
			this.grid.clearCanvas();
			return;
		}
		if (this.runner.getSceneId() !== this.settings.sceneId) {
			this.runner.setScene(findSceneById(this.settings.sceneId), this.grid);
		}
		this.startLoop();
	}

	private startLoop(): void {
		if (this.rafId !== null || this.isUnloaded || !this.grid) {
			return;
		}
		this.runner.step(0, this.settings.speed, this.grid);
		const now = performance.now();
		this.lastTickTime = now;
		this.lastRenderTime = now;
		this.rafId = window.requestAnimationFrame(this.tick);
	}

	private stopLoop(): void {
		if (this.rafId !== null) {
			window.cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		this.lastTickTime = 0;
		this.lastRenderTime = 0;
	}
}
