import { Platform, Plugin } from "obsidian";
import { AsciiGrid } from "./grid";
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
		if (!this.grid) {
			return;
		}
		if (this.shouldAnimate()) {
			this.runner.draw(this.grid);
		} else {
			this.grid.clearCanvas();
		}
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

	private syncGridSize(forceInit: boolean): void {
		if (!this.grid) {
			return;
		}
		const prevCols = this.grid.cols;
		const prevRows = this.grid.rows;
		this.grid.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);

		if (forceInit || !this.runner.hasScene()) {
			this.runner.setScene(findSceneById(this.settings.sceneId), this.grid);
		} else if (this.grid.cols !== prevCols || this.grid.rows !== prevRows) {
			this.runner.handleGridResize(this.grid);
		}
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
