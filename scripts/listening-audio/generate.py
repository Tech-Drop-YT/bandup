#!/usr/bin/env python3
"""
Human-sounding Listening audio with Kokoro (open-source neural TTS, Apache-2.0). Free, runs
offline on a normal laptop CPU, no API key, no per-character cost.

Setup once (Python 3.10+, ffmpeg on PATH):
    python3 -m venv .venv-tts && .venv-tts/bin/pip install kokoro-onnx soundfile
    mkdir -p ~/.cache/kokoro && cd ~/.cache/kokoro
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

1) Bundled tests (shipped inside the app, so they play instantly and offline):
    .venv-tts/bin/python scripts/listening-audio/generate.py bundle          # (re)make stale MP3s
    .venv-tts/bin/python scripts/listening-audio/generate.py bundle --all    # remake every MP3
    .venv-tts/bin/python scripts/listening-audio/generate.py check           # fail if any MP3 is stale
   Scripts come from src/content/listening/scripts.json (the app reads the same file), so the
   recording always says exactly what the questions are written from.

2) New Listening rows in Supabase public.tests_bank (uploaded to the "listening-audio" bucket,
   tests_bank.audio_url set). Runs on your computer; the service key never goes into the app:
    SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
      .venv-tts/bin/python scripts/listening-audio/generate.py supabase --missing   # rows without audio
      .venv-tts/bin/python scripts/listening-audio/generate.py supabase --id <uuid> # one row, replaced
   Add --dry-run to only print what would happen.

Scripts: a line starting "Name:" is a speaker turn (the label is not read out). Each speaker
gets their own voice; lines without a label use the narrator voice.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import re
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS_JSON = ROOT / "src/content/listening/scripts.json"
OUT_DIR = ROOT / "assets/audio/listening"
MANIFEST = OUT_DIR / "manifest.json"
MODEL_DIR = Path(os.environ.get("KOKORO_DIR", Path.home() / ".cache/kokoro"))
SR = 24000
BUCKET = "listening-audio"

SENTENCE = re.compile(r"[^.!?]+[.!?]+[\"')\]]*|[^.!?]+$")
LABEL = re.compile(r"^\s*([A-Z][A-Za-z.' ]{0,24}|Speaker [A-Z0-9]|Man|Woman|Narrator)\s*:\s*")
# Voices for Supabase rows: the narrator, then one per new speaker, alternating female/male.
AUTO_VOICES = ["af_heart", "am_michael", "bf_emma", "bm_george", "af_bella", "am_fenrir"]
VOICE_LANG = {"a": "en-us", "b": "en-gb"}

_kokoro = None


def kokoro():
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro  # imported late so `check` works without the model

        onnx, voices = MODEL_DIR / "kokoro-v1.0.onnx", MODEL_DIR / "voices-v1.0.bin"
        if not onnx.exists() or not voices.exists():
            sys.exit(f"✖ Kokoro model files not found in {MODEL_DIR} (see the setup lines at the top of this file).")
        _kokoro = Kokoro(str(onnx), str(voices))
    return _kokoro


def turns_of(script: str) -> list[dict]:
    """[{speaker, text, new_paragraph}]: one entry per line; the label decides the speaker."""
    out, speaker = [], "narrator"
    for line in [l.strip() for l in script.split("\n") if l.strip()]:
        m = LABEL.match(line)
        if m:
            speaker = m.group(1).strip().lower()
            line = line[m.end():]
        out.append({"speaker": speaker, "text": line})
    return out


def apply_say(text: str, say: dict[str, str]) -> str:
    for k, v in say.items():
        text = re.sub(rf"(?<!\w){re.escape(k)}(?!\w)", v, text)
    return text


def trim(samples, threshold=0.004):
    import numpy as np

    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    start = max(0, idx[0] - int(0.03 * SR))
    end = min(len(samples), idx[-1] + int(0.08 * SR))
    return samples[start:end]


def synthesize(script: str, voices: dict[str, str], lang: str | None, say: dict[str, str], seed: str):
    """Returns (samples, timeline). Natural pacing: the model handles commas and sentences
    inside a turn; between turns there's a short, slightly varied gap like real speech."""
    import numpy as np

    rng = random.Random(seed)
    k = kokoro()
    turns = turns_of(script)
    pieces, timeline, t = [np.zeros(int(0.45 * SR), dtype=np.float32)], [], 0.45
    prev = None
    auto = iter([v for v in AUTO_VOICES if v not in voices.values()])
    for i, turn in enumerate(turns):
        voice = voices.get(turn["speaker"])
        if voice is None:
            voice = voices.setdefault(turn["speaker"], next(auto))
        voice_lang = lang or VOICE_LANG.get(voice[0], "en-us")
        if i > 0:
            gap = rng.uniform(0.32, 0.5) if turn["speaker"] != prev else rng.uniform(0.55, 0.75)
            pieces.append(np.zeros(int(gap * SR), dtype=np.float32))
            t += gap
        # One sentence at a time, with the small, uneven breaths people leave between sentences.
        # IELTS recordings run at about 150-160 words a minute, a touch slower than chat speed.
        speed = 0.89 + rng.uniform(-0.015, 0.015)
        sentences = [x.strip() for x in SENTENCE.findall(turn["text"]) if x.strip()] or [turn["text"]]
        for j, sentence in enumerate(sentences):
            if j > 0:
                gap = rng.uniform(0.26, 0.42)
                pieces.append(np.zeros(int(gap * SR), dtype=np.float32))
                t += gap
            samples, sr = k.create(apply_say(sentence, say), voice=voice, speed=speed, lang=voice_lang)
            assert sr == SR, sr
            samples = trim(np.asarray(samples, dtype=np.float32))
            timeline.append({"start": round(t, 2), "end": round(t + len(samples) / SR, 2), "speaker": turn["speaker"], "text": sentence})
            pieces.append(samples)
            t += len(samples) / SR
        prev = turn["speaker"]
    pieces.append(np.zeros(int(0.9 * SR), dtype=np.float32))
    return np.concatenate(pieces), timeline


def to_mp3(samples, out: Path):
    import soundfile as sf

    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "a.wav"
        sf.write(wav, samples, SR)
        # Broadcast loudness (-16 LUFS), mono 64 kbps: about 0.5 MB a minute.
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
             "-ar", str(SR), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", str(out)],
            check=True,
        )


def fingerprint(entry: dict) -> str:
    key = json.dumps({k: entry.get(k) for k in ("script", "voices", "say", "lang")}, sort_keys=True, ensure_ascii=False)
    return hashlib.sha1(key.encode()).hexdigest()


def load_bundle():
    tests = json.loads(SCRIPTS_JSON.read_text())["tests"]
    # Entries without "file" are voiced only by Azure (listening-audio Edge Function), not bundled.
    tests = {k: v for k, v in tests.items() if v.get("file")}
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    return tests, manifest


def cmd_check() -> int:
    tests, manifest = load_bundle()
    bad = []
    for tid, entry in tests.items():
        m = manifest.get(tid)
        if not m or m.get("fingerprint") != fingerprint(entry) or not (OUT_DIR / entry["file"]).exists():
            bad.append(tid)
    if bad:
        print("✖ Stale or missing Listening audio (run `generate.py bundle`):", ", ".join(bad))
        return 1
    print(f"✓ {len(tests)} bundled Listening recordings match their scripts.")
    return 0


def cmd_bundle(all_: bool, dry: bool) -> int:
    tests, manifest = load_bundle()
    for tid, entry in tests.items():
        fp = fingerprint(entry)
        out = OUT_DIR / entry["file"]
        if not all_ and manifest.get(tid, {}).get("fingerprint") == fp and out.exists():
            print(f"• {tid}: up to date")
            continue
        print(f"• {tid}: generating {out.relative_to(ROOT)} ({len(entry['script'].split())} words)")
        if dry:
            continue
        t0 = time.time()
        samples, timeline = synthesize(entry["script"], dict(entry.get("voices", {})), entry.get("lang"), entry.get("say", {}), tid)
        to_mp3(samples, out)
        manifest[tid] = {"file": entry["file"], "fingerprint": fp, "seconds": round(len(samples) / SR, 1), "timeline": timeline}
        print(f"  ✓ {len(samples) / SR:.1f} s of audio in {time.time() - t0:.1f} s")
    if not dry:
        # Drop entries whose test was removed from scripts.json.
        manifest = {k: v for k, v in manifest.items() if k in tests}
        MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
    return 0


# ---------- Supabase rows ----------

SCRIPT_KEYS = ["transcript", "script", "audio_script", "audio_transcript", "tapescript"]


def row_script(row: dict) -> str | None:
    """Same rules as the app (src/lib/tests.ts listeningScript)."""
    content = row.get("content_json") if isinstance(row.get("content_json"), dict) else {}
    for k in SCRIPT_KEYS:
        v = content.get(k)
        if isinstance(v, str) and v.strip():
            return v.strip()
        if isinstance(v, list) and v:
            lines = [
                (f"{t['speaker']}: {t.get('text') or t.get('line') or ''}" if isinstance(t, dict) and t.get("speaker") else (t.get("text") or t.get("line") or "") if isinstance(t, dict) else str(t)).strip()
                for t in v
            ]
            lines = [l for l in lines if l]
            if lines:
                return "\n".join(lines)
    text = (row.get("passage_or_prompt") or "").strip()
    return text if len(text.split()) >= 40 else None


def http(method: str, url: str, headers: dict, body: bytes | None = None):
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as res:
        return res.read()


def cmd_supabase(missing: bool, one: str | None, dry: bool) -> int:
    base = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not base or not key:
        sys.exit("✖ Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.")
    if not missing and not one:
        sys.exit("✖ Pass --missing or --id <tests_bank id>.")
    h = {"apikey": key, "Authorization": f"Bearer {key}"}
    q = {"select": "*", "module": "eq.listening"}
    if one:
        q["id"] = f"eq.{one}"
    rows = json.loads(http("GET", f"{base}/rest/v1/tests_bank?{urllib.parse.urlencode(q)}", h))
    if missing:
        rows = [r for r in rows if not (r.get("audio_url") or "").startswith("http") or "your-supabase-project" in (r.get("audio_url") or "")]
    print(f"{len(rows)} Listening row(s).")
    ok = 0
    for r in rows:
        script = row_script(r)
        if not script:
            print(f"✖ {r['id']} \"{r.get('title')}\": no script (needs the full tapescript in passage_or_prompt), skipped")
            continue
        print(f"• {r['id']} \"{r.get('title')}\": {len(script.split())} words")
        if dry:
            continue
        samples, _ = synthesize(script, {"narrator": AUTO_VOICES[0]}, None, {}, r["id"])
        with tempfile.TemporaryDirectory() as tmp:
            mp3 = Path(tmp) / "a.mp3"
            to_mp3(samples, mp3)
            http("POST", f"{base}/storage/v1/object/{BUCKET}/{r['id']}.mp3",
                 {**h, "Content-Type": "audio/mpeg", "x-upsert": "true", "Cache-Control": "max-age=31536000"}, mp3.read_bytes())
        url = f"{base}/storage/v1/object/public/{BUCKET}/{r['id']}.mp3?v={int(time.time())}"
        http("PATCH", f"{base}/rest/v1/tests_bank?id=eq.{r['id']}",
             {**h, "Content-Type": "application/json", "Prefer": "return=minimal"}, json.dumps({"audio_url": url}).encode())
        print(f"  ✓ {url}")
        ok += 1
    print("Dry run: nothing generated." if dry else f"Done: {ok}/{len(rows)} uploaded.")
    return 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("bundle")
    b.add_argument("--all", action="store_true")
    b.add_argument("--dry-run", action="store_true")
    sub.add_parser("check")
    s = sub.add_parser("supabase")
    s.add_argument("--missing", action="store_true")
    s.add_argument("--id")
    s.add_argument("--dry-run", action="store_true")
    a = p.parse_args()
    if a.cmd == "check":
        return cmd_check()
    if a.cmd == "bundle":
        return cmd_bundle(a.all, a.dry_run)
    return cmd_supabase(a.missing, a.id, a.dry_run)


if __name__ == "__main__":
    sys.exit(main())
