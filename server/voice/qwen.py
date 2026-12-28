"""The emotional narrator: Qwen3-TTS 1.7B CustomVoice on an NVIDIA card. The studio starts this file and talks to it in lines of JSON.

in   {"id": 1, "type": "load", "model": "<folder>", "finder": "<folder>"}
     {"id": 2, "type": "say", "text", "tone", "speaker", "seed", "limit": seconds, "words": ["WHY", "FORTY PERCENT", ...], "out": "<file>"}
out  {"id": 2, "ok": true, "seconds": 3.2, "times": [[start, end] | null, ...], "sure": true}
     {"id": 2, "ok": false, "error": "...", "code": "memory" | "card" | ""}
"""
import json
import os
import sys
import threading

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import numpy as np

RATE = 24000
FRAMES = 12.5  # sound tokens per second
ROOM = 1024  # tokens the card keeps room for: over a minute of speech, in a fraction of the memory of the standard 2048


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
    """wav2vec2, a small speech recogniser that says which letter is heard when; it works on the processor, so the card stays free for the voice"""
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
model = None


def load(folder):
    global model
    import torch

    if not torch.cuda.is_available():
        raise RuntimeError("card")
    from faster_qwen3_tts import FasterQwen3TTS

    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    model = FasterQwen3TTS.from_pretrained(folder, device="cuda", dtype=dtype, max_seq_len=ROOM)


def speak(q):
    import torch

    torch.manual_seed(q["seed"])
    torch.cuda.manual_seed_all(q["seed"])
    # `limit` ends a take that never stops talking
    sounds, rate = model.generate_custom_voice(text=q["text"], speaker=q["speaker"], language="English", instruct=q.get("tone") or None, max_new_tokens=min(ROOM - 300, int(q["limit"] * FRAMES)))
    if rate != RATE:
        raise RuntimeError(f"unexpected sound rate {rate}")
    return np.asarray(sounds[0], dtype=np.float32).reshape(-1)


def handle(q):
    if q["type"] == "load":
        global finder_home
        finder_home = q["finder"]
        load(q["model"])
        return {}
    x = speak(q)
    if len(x) < RATE // 10:
        raise RuntimeError("nothing was said")
    times, sure = placed(x, q["words"])
    x.astype("<f4").tofile(q["out"])
    return {"seconds": len(x) / RATE, "times": times, "sure": sure}


def run(q):
    for again in (True, False):
        try:
            return {"id": q["id"], "ok": True, **handle(q)}
        except Exception as e:
            full = "out of memory" in str(e).lower()
            if full:
                import gc

                import torch

                gc.collect()
                torch.cuda.empty_cache()
                if again and q["type"] == "say":
                    continue
            code = "memory" if full else "card" if str(e) == "card" else ""
            return {"id": q["id"], "ok": False, "error": str(e).strip().split("\n")[0][:300] or type(e).__name__, "code": code}


def main():
    # libraries print to stdout; answers keep a line of their own
    out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)
    if "--check" in sys.argv:
        import torch
        import faster_qwen3_tts  # noqa: F401

        ok = torch.cuda.is_available()
        if ok:
            get_finder(sys.argv[-1])  # fetched once, about 360 MB
        out.write(json.dumps({"card": torch.cuda.get_device_name(0) if ok else "", "torch": torch.__version__}) + "\n")
        out.flush()
        return
    asked, lines = threading.Semaphore(0), []

    def listen():
        for line in sys.stdin:
            lines.append(line)
            asked.release()
        os._exit(0)  # the studio is gone: free the card at once, also in the middle of a sentence

    threading.Thread(target=listen, daemon=True).start()
    while True:
        asked.acquire()
        out.write(json.dumps(run(json.loads(lines.pop(0)))) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
