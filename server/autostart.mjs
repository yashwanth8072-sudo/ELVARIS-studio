// Shortcuts, and starting quietly with the computer so the daily plan can run.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { APP } from './paths.mjs';

const CLI = path.join(APP, 'bin', 'elvaris.mjs'), xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), quiet = ['start', '--no-open', '--background'];
/** a Windows shortcut; the values travel as environment variables, so no path can break the command */
export function winShortcut(file, args, icon) {
  const ps = '$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:EL_FILE);$s.TargetPath=$env:EL_EXE;$s.Arguments=$env:EL_ARGS;$s.WorkingDirectory=$env:EL_DIR;$s.WindowStyle=7;$s.Description="ELVARIS studio";if($env:EL_ICON){$s.IconLocation=$env:EL_ICON};$s.Save()';
  fs.mkdirSync(path.dirname(file), { recursive: true }); const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8', windowsHide: true, env: { ...process.env, EL_FILE: file, EL_EXE: process.execPath, EL_ARGS: [`"${CLI}"`, ...args].join(' '), EL_DIR: APP, EL_ICON: icon || '' } }); if (r.status !== 0 || !fs.existsSync(file)) throw new Error(`Windows did not create the shortcut. ${String(r.stderr || '').split('\n')[0]}`);
}
export const desktopEntry = (args, icon) => ['[Desktop Entry]', 'Type=Application', 'Name=ELVARIS studio', 'Comment=Writes, voices and builds YouTube videos', `Exec=${[process.execPath, CLI, ...args].map((a) => `"${a.replace(/(["\\`$])/g, '\\$1')}"`).join(' ')}`, `Icon=${icon || 'video-x-generic'}`, 'Terminal=false', 'Categories=AudioVideo;Video;', ''].join('\n');
const place = () => { const h = os.homedir(); return process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(h, 'AppData', 'Roaming'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'ELVARIS studio.lnk') : process.platform === 'darwin' ? path.join(h, 'Library', 'LaunchAgents', 'com.elvaris.studio.plist') : path.join(process.env.XDG_CONFIG_HOME || path.join(h, '.config'), 'autostart', 'elvaris-studio.desktop'); };
export const startsWithComputer = () => fs.existsSync(place());
export function startWithComputer(on) {
  const f = place(); if (!on) { fs.rmSync(f, { force: true }); return false; } fs.mkdirSync(path.dirname(f), { recursive: true }); if (process.platform === 'win32') winShortcut(f, quiet);
  else if (process.platform === 'darwin') fs.writeFileSync(f, `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>Label</key><string>com.elvaris.studio</string><key>RunAtLoad</key><true/><key>ProgramArguments</key><array>${[process.execPath, CLI, ...quiet].map((a) => `<string>${xml(a)}</string>`).join('')}</array></dict></plist>\n`);
  else fs.writeFileSync(f, desktopEntry(quiet)); return true;
}
