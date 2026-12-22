// onnxruntime for the phone, with the few calls server/voice/kokoro.mjs makes. Several threads where the browser allows it.
import * as ort from 'onnxruntime-web/wasm';
import { getBlob } from '../shim/fs.js';
ort.env.wasm.wasmPaths = new URL('lib/', new URL('..', self.location.href)).href; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) : 1; ort.env.logLevel = 'error';
export default { Tensor: ort.Tensor, InferenceSession: { async create(file, o) { const real = await ort.InferenceSession.create(new Uint8Array(await (await getBlob(file)).arrayBuffer()), { ...o, executionProviders: ['wasm'] }); return { run: (x) => real.run(x) }; } } };
