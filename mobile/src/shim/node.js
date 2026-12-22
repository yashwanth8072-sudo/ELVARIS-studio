// Small stand-ins for the parts of Node the studio's shared code mentions. What only makes sense on a computer does nothing here.
import { inflateSync } from 'fflate';
import { Buffer } from 'buffer';
export const homedir = () => '/ELVARIS', tmpdir = () => '/tmp', cpus = () => Array(navigator.hardwareConcurrency || 4).fill({}), totalmem = () => (navigator.deviceMemory || 4) * 2 ** 30;
export const fileURLToPath = () => '/app/server/file.mjs', pathToFileURL = (p) => ({ href: p });
/** the only package looked up by name is the pronunciation helper; its file ships beside the app */
export const createRequire = () => ({ resolve: (n) => new URL(`${n}.js`, self.location.href).href });
export const brotliDecompressSync = (b) => Buffer.from(inflateSync(b)), inflateRawSync = (b) => Buffer.from(inflateSync(b));   // the app's own files are repacked at build time
export const spawnSync = () => ({ status: 1, stdout: '', error: new Error('Not on a phone') }), spawn = () => { throw new Error('Not on a phone'); };
export default { homedir, tmpdir, cpus, totalmem, createRequire, brotliDecompressSync, inflateRawSync, spawnSync, spawn };
