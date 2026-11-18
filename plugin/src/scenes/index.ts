import type { Scene } from "../scene";
import { starfieldScene } from "./starfield";
import { testPatternScene } from "./test-pattern";

/**
 * Registered scenes available in the plugin settings.
 * Add new scene modules under `src/scenes/` and append them to this list.
 */
export const SCENES: readonly Scene[] = [
	starfieldScene,
	testPatternScene,
];

export function findSceneById(id: string): Scene {
	return SCENES.find((scene) => scene.id === id) ?? SCENES[0];
}
