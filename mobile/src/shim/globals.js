// Names that Node code expects to find everywhere.
export { Buffer } from 'buffer';
export const process = { platform: 'mobile', env: {}, pid: 1, execPath: '', exit() {} };
export const setImmediate = (f) => setTimeout(f, 0);
