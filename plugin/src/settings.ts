import { App, PluginSettingTab, Setting } from "obsidian";
import type GlyphOrbitPlugin from "./main";
import { SCENES } from "./scenes";

export interface GlyphOrbitSettings {
	enabled: boolean;
	sceneId: string;
	opacity: number;
	speed: number;
	fps: number;
	enableOnMobile: boolean;
}

export const OPACITY_MIN = 0;
export const OPACITY_MAX = 20;
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 2;
export const FPS_MIN = 10;
export const FPS_MAX = 15;

export const DEFAULT_SETTINGS: GlyphOrbitSettings = {
	enabled: true,
	sceneId: "ringed-planet",
	opacity: 6,
	speed: 1,
	fps: 12,
	enableOnMobile: false,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
	if (typeof value !== "number" || !Number.isFinite(value)) {
		return fallback;
	}
	return Math.min(max, Math.max(min, value));
}

/**
 * Normalize persisted settings data by discarding unknown fields, applying defaults,
 * and clamping numeric values into valid ranges.
 */
export function sanitizeSettings(raw: unknown): GlyphOrbitSettings {
	const data =
		raw !== null && typeof raw === "object" && !Array.isArray(raw)
			? (raw as Record<string, unknown>)
			: {};

	const fallbackSceneId = SCENES.some((scene) => scene.id === DEFAULT_SETTINGS.sceneId)
		? DEFAULT_SETTINGS.sceneId
		: (SCENES[0]?.id ?? DEFAULT_SETTINGS.sceneId);

	const sceneId =
		typeof data.sceneId === "string" && SCENES.some((scene) => scene.id === data.sceneId)
			? data.sceneId
			: fallbackSceneId;

	return {
		enabled: typeof data.enabled === "boolean" ? data.enabled : DEFAULT_SETTINGS.enabled,
		sceneId,
		opacity: clampNumber(data.opacity, OPACITY_MIN, OPACITY_MAX, DEFAULT_SETTINGS.opacity),
		speed: clampNumber(data.speed, SPEED_MIN, SPEED_MAX, DEFAULT_SETTINGS.speed),
		fps: Math.round(clampNumber(data.fps, FPS_MIN, FPS_MAX, DEFAULT_SETTINGS.fps)),
		enableOnMobile:
			typeof data.enableOnMobile === "boolean"
				? data.enableOnMobile
				: DEFAULT_SETTINGS.enableOnMobile,
	};
}

export class GlyphOrbitSettingTab extends PluginSettingTab {
	private readonly plugin: GlyphOrbitPlugin;

	constructor(app: App, plugin: GlyphOrbitPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Enable background animation")
			.setDesc("Show the ASCII space animation behind the workspace.")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enabled).onChange((value) => {
					this.plugin.updateSettings({ enabled: value });
				});
			});

		new Setting(containerEl)
			.setName("Scene")
			.setDesc("Choose which ASCII scene to display.")
			.addDropdown((dropdown) => {
				for (const scene of SCENES) {
					dropdown.addOption(scene.id, scene.name);
				}
				dropdown.setValue(this.plugin.settings.sceneId).onChange((value) => {
					this.plugin.updateSettings({ sceneId: value });
				});
			});

		new Setting(containerEl)
			.setName("Opacity")
			.setDesc("Canvas opacity percentage (recommended: 4–8%).")
			.addSlider((slider) => {
				slider
					.setLimits(OPACITY_MIN, OPACITY_MAX, 1)
					.setValue(this.plugin.settings.opacity)
					.setInstant(true)
					.setDisplayFormat((value) => `${value}%`)
					.onChange((value) => {
						this.plugin.updateSettings({ opacity: value });
					});
			});

		new Setting(containerEl)
			.setName("Speed")
			.setDesc("Animation speed multiplier.")
			.addSlider((slider) => {
				slider
					.setLimits(SPEED_MIN, SPEED_MAX, 0.25)
					.setValue(this.plugin.settings.speed)
					.setInstant(true)
					.setDisplayFormat((value) => `${value}x`)
					.onChange((value) => {
						this.plugin.updateSettings({ speed: value });
					});
			});

		new Setting(containerEl)
			.setName("Frame rate (FPS)")
			.setDesc("Maximum frames rendered per second.")
			.addSlider((slider) => {
				slider
					.setLimits(FPS_MIN, FPS_MAX, 1)
					.setValue(this.plugin.settings.fps)
					.setInstant(true)
					.setDisplayFormat((value) => `${value} fps`)
					.onChange((value) => {
						this.plugin.updateSettings({ fps: value });
					});
			});

		new Setting(containerEl)
			.setName("Run on mobile")
			.setDesc("Allow the animation to run on mobile devices.")
			.addToggle((toggle) => {
				toggle.setValue(this.plugin.settings.enableOnMobile).onChange((value) => {
					this.plugin.updateSettings({ enableOnMobile: value });
				});
			});
	}
}
