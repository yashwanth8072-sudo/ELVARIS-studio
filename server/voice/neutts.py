"""The emotional narrator: NeuTTS-2E on the processor, never on a graphics card. The studio starts this file and talks to it in lines of JSON.

in   {"id": 1, "type": "load", "model": "<folder>", "finder": "<folder>"}
     {"id": 2, "type": "say", "text", "feeling", "speaker", "seed", "limit": seconds, "words": ["WHY", "FORTY PERCENT", ...], "out": "<file>"}
out  {"id": 2, "ok": true, "seconds": 3.2, "times": [[start, end] | null, ...], "sure": true}
     {"id": 2, "ok": false, "error": "...", "code": "memory" | ""}
"""
import json
import os
import re
import sys
import threading
import unicodedata
from pathlib import Path

os.environ["CUDA_VISIBLE_DEVICES"] = ""
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import numpy as np

RATE = 24000
FRAMES = 50  # sound tokens per second
ROOM = 2048  # tokens the model can hold: the reference, the text and about 30 seconds of speech
CORES = max(1, len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 2)
THREADS = max(1, CORES // 2)  # the real cores: their second threads only slow a small model down


# ── when is each word said ──
def to16k(x):
    """24 kHz → 16 kHz, through the spectrum, so nothing folds back"""
    n = len(x) - len(x) % 3
    f = np.fft.rfft(x[:n])
    m = n // 3 * 2
    return np.fft.irfft(f[: m // 2 + 1], m) * (m / n)


finder = None
finder_home = None


def get_finder(folder):
    """wav2vec2, a small speech recogniser that says which letter is heard when"""
    global finder
    if finder is None:
        from torchaudio.pipelines import WAV2VEC2_ASR_BASE_960H as B

        finder = B.get_model(dl_kwargs={"model_dir": folder, "progress": False}).eval()
    return finder


def letters_heard(x):
    import torch

    net = get_finder(finder_home)
    with torch.inference_mode():
        return torch.log_softmax(net(torch.from_numpy(to16k(x).astype(np.float32))[None])[0], -1)


def align(x, words, heard=None):
    """x: 24 kHz sound, words: what is said for each word, in capital letters → [[start, end] or None]; None for a word without letters"""
    import torch
    from torchaudio.functional import forced_align
    from torchaudio.pipelines import WAV2VEC2_ASR_BASE_960H as B

    heard = letters_heard(x) if heard is None else heard

    ids = {c: i for i, c in enumerate(B.get_labels())}
    target, owner = [], []
    for i, w in enumerate(words):
        said = [ids[c] for c in w.replace(" ", "|") if c in ids and c != "-"]
        if not said:
            continue
        if target:
            target.append(ids["|"])
            owner.append(-1)
        target += said
        owner += [i] * len(said)
    out = [None] * len(words)
    if not target:
        return out
    path = forced_align(heard, torch.tensor([target], dtype=torch.int32), blank=0)[0][0].tolist()
    step = len(x) / RATE / len(path)
    at, last = -1, 0
    for t, c in enumerate(path):
        if c and c != last:
            at += 1
        last = c
        if c and owner[at] >= 0:
            i = owner[at]
            if out[i] is None:
                out[i] = [t * step, (t + 1) * step]
            out[i][1] = (t + 1) * step
    return out


def spread(x, words):
    """the way out when the words could not be placed: share the voiced part by the number of letters in each word"""
    step = RATE // 100
    level = np.sqrt(np.mean(x[: len(x) // step * step].reshape(-1, step) ** 2, axis=1)) if len(x) >= step else np.zeros(1)
    loud = np.nonzero(level > max(1e-4, level.max() * 0.06))[0]
    a, b = (loud[0] / 100, (loud[-1] + 1) / 100) if len(loud) else (0.0, len(x) / RATE)
    total = sum(len(w) + 1 for w in words if w) or 1
    out, at = [], a
    for w in words:
        if not w:
            out.append(None)
            continue
        end = at + (b - a) * (len(w) + 1) / total
        out.append([at, end])
        at = end
    return out


def placed(x, words):
    """→ (times, sure)"""
    try:
        times = align(x, words)
        if all(t is not None for t, w in zip(times, words) if w):
            return times, True
    except Exception as e:  # a wrong guess about a word must never cost the whole narration
        print(f"alignment: {e}", file=sys.stderr)
    return spread(x, words), False


# ── the voice ──
model = decoder = marker = None
people = {}


def get_marker():
    """the inaudible Perth mark that the makers of NeuTTS put into its sound"""
    try:
        import pkg_resources  # noqa: F401
    except ModuleNotFoundError:  # perth 1.0.1 asks for it, new versions of setuptools no longer have it
        import importlib.machinery
        import importlib.resources
        import types

        shim = types.ModuleType("pkg_resources")
        shim.__spec__ = importlib.machinery.ModuleSpec("pkg_resources", None)
        shim.resource_filename = lambda package, name: str(importlib.resources.files(package) / name)
        sys.modules["pkg_resources"] = shim
    import perth

    return perth.PerthImplicitWatermarker()


def person(name):
    """a speaker: the sound tokens and the words of a short recording that comes with the neutts package"""
    if name not in people:
        import importlib.util

        import torch

        home = Path(importlib.util.find_spec("neutts").submodule_search_locations[0]) / "samples"
        codes = torch.load(home / f"{name}.pt", weights_only=True)
        people[name] = [int(c) for c in codes.reshape(-1)], (home / f"{name}.txt").read_text(encoding="utf-8").strip()
    return people[name]


def load(folder):
    global model, decoder, marker
    import onnxruntime
    import torch
    import xllamacpp

    torch.set_num_threads(THREADS)
    p = xllamacpp.CommonParams()
    p.model.path = str(next(Path(folder).glob("*.gguf")))
    p.n_ctx, p.n_parallel, p.n_batch, p.n_ubatch = ROOM, 1, 512, 512
    p.n_gpu_layers, p.fit_params = 0, False
    p.cpuparams.n_threads, p.cpuparams_batch.n_threads = THREADS, CORES
    p.special = True  # sound tokens come back as text
    p.cache_ram_mib, p.ui, p.offline, p.verbosity = 0, False, True, 1
    model = xllamacpp.Server(p)
    o = onnxruntime.SessionOptions()
    o.intra_op_num_threads = THREADS
    decoder = onnxruntime.InferenceSession(str(Path(folder) / "model.onnx"), o, providers=["CPUExecutionProvider"])
    marker = get_marker()


def plain(text):
    return unicodedata.normalize("NFKC", text.translate(str.maketrans({"‘": "'", "’": "'", "“": '"', "”": '"'})))


def prompt(text, feeling, speaker):
    """the form the model was trained on; see NeuTTS._ggml_prompt in the neutts package"""
    codes, said = person(speaker)
    link = f"<|{feeling.upper()}|>" if feeling and feeling != "neutral" else " "
    return f"<|TEXT_PROMPT_START|>{plain(said)}{link}{plain(text)}<|TEXT_PROMPT_END|><|SPEECH_GENERATION_START|>" + "".join(f"<|speech_{c}|>" for c in codes)


def speak(q):
    # `limit` ends a take that never stops talking
    r = model.handle_completions({"prompt": prompt(q["text"], q.get("feeling"), q["speaker"]), "max_tokens": int(q["limit"] * FRAMES), "temperature": 1.0, "top_k": 50, "top_p": 0.95, "min_p": 0.05, "seed": q["seed"], "stop": ["<|SPEECH_GENERATION_END|>"], "cache_prompt": False})
    r = json.loads(r) if isinstance(r, (str, bytes)) else r
    if "choices" not in r:
        raise RuntimeError(str(r.get("error", r)))
    codes = [int(c) for c in re.findall(r"<\|speech_(\d+)\|>", r["choices"][0]["text"])]
    if len(codes) < FRAMES // 10:
        raise RuntimeError("nothing was said")
    x = decoder.run(None, {decoder.get_inputs()[0].name: np.array(codes, dtype=np.int32)[None, None]})[0]
    return np.asarray(marker.apply_watermark(np.asarray(x, dtype=np.float32).reshape(-1), sample_rate=RATE), dtype=np.float32)


def handle(q):
    if q["type"] == "load":
        global finder_home
        finder_home = q["finder"]
        load(q["model"])
        return {}
    x = speak(q)
    times, sure = placed(x, q["words"])
    x.astype("<f4").tofile(q["out"])
    return {"seconds": len(x) / RATE, "times": times, "sure": sure}


def run(q):
    try:
        return {"id": q["id"], "ok": True, **handle(q)}
    except Exception as e:
        full = isinstance(e, MemoryError) or "alloc" in str(e).lower()
        return {"id": q["id"], "ok": False, "error": str(e).strip().split("\n")[0][:300] or type(e).__name__, "code": "memory" if full else ""}


def main():
    # libraries print to stdout; answers keep a line of their own
    out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)
    if "--check" in sys.argv:
        import onnxruntime
        import xllamacpp

        get_finder(sys.argv[-1])  # fetched once, about 360 MB
        get_marker()
        person("emily")
        out.write(json.dumps({"llama": xllamacpp.__version__, "onnx": onnxruntime.__version__}) + "\n")
        out.flush()
        return
    asked, lines = threading.Semaphore(0), []

    def listen():
        for line in sys.stdin:
            lines.append(line)
            asked.release()
        os._exit(0)  # the studio is gone: free the memory at once, also in the middle of a sentence

    threading.Thread(target=listen, daemon=True).start()
    while True:
        asked.acquire()
        out.write(json.dumps(run(json.loads(lines.pop(0)))) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
