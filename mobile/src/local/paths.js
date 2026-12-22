// Where everything lives on the phone: the same folders as on a computer, inside the app's own storage.
import fs from '../shim/fs.js';
export const APP = '/app', HOME = '/ELVARIS';
export const DIRS = { home: HOME, data: `${HOME}/data`, jobs: `${HOME}/data/videos`, cache: `${HOME}/data/cache`, models: `${HOME}/models`, skills: `${HOME}/My Skills`, media: `${HOME}/My Media`, music: `${HOME}/My Music`, logos: `${HOME}/data/logos`, builtinSkills: `${APP}/skills` };
export function ensureDirs() { for (const k of ['data', 'jobs', 'cache', 'models', 'skills', 'media', 'music', 'logos']) fs.mkdirSync(DIRS[k], { recursive: true }); }
export const desktopDir = () => HOME;
