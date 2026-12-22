// Where everything lives. One folder holds the studio's data (default: ~/ELVARIS), another holds the finished videos (Desktop).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const HOME = path.resolve(process.env.ELVARIS_HOME || path.join(os.homedir(), 'ELVARIS'));
export const DIRS = {
  home: HOME, data: path.join(HOME, 'data'), jobs: path.join(HOME, 'data', 'videos'), cache: path.join(HOME, 'data', 'cache'), models: path.join(HOME, 'models'),
  skills: path.join(HOME, 'My Skills'), media: path.join(HOME, 'My Media'), music: path.join(HOME, 'My Music'), logos: path.join(HOME, 'data', 'logos'), builtinSkills: path.join(APP, 'skills'),
};
export function ensureDirs() { for (const k of ['data', 'jobs', 'cache', 'models', 'skills', 'media', 'music', 'logos']) fs.mkdirSync(DIRS[k], { recursive: true }); }

/** The real Desktop folder: OneDrive moves it on Windows, and Linux desktops can rename it. */
export function desktopDir() {
  if (process.env.ELVARIS_DESKTOP) return process.env.ELVARIS_DESKTOP;
  const home = os.homedir();
  if (process.platform === 'win32') {
    const r = spawnSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Desktop'], { encoding: 'utf8', windowsHide: true });
    const m = r.stdout && r.stdout.match(/Desktop\s+REG_(?:EXPAND_)?SZ\s+(.+)/);
    if (m) { const p = m[1].trim().replace(/%([^%]+)%/g, (_, v) => process.env[v] || process.env[v.toUpperCase()] || `%${v}%`); if (fs.existsSync(p)) return p; }
    for (const p of [process.env.OneDrive && path.join(process.env.OneDrive, 'Desktop'), path.join(home, 'Desktop')]) if (p && fs.existsSync(p)) return p;
  } else if (process.platform === 'linux') {
    const r = spawnSync('xdg-user-dir', ['DESKTOP'], { encoding: 'utf8' }); const p = r.stdout && r.stdout.trim();
    if (p && p !== home && fs.existsSync(p)) return p;
  }
  return path.join(home, 'Desktop');
}
