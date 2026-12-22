import * as objects from './objects.js';
import * as data from './data.js';
import * as wordy from './words.js';
/** every scene type by name */
export const SCENES = { ...objects, ...data, ...wordy };
export const SCENE_NAMES = Object.keys(SCENES);
