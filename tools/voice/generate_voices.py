"""
Generador de doblaje neural en español para MarcoPolo1937 (edge-tts + ffmpeg).
- 15 pistas de narrador documental limpio (CINE_SCRIPTS en src/config.js).
- 24 pistas de radio militar 1937 (WAVE_RADIOS, MID_WAVE_RADIOS y órdenes de escuadrón).
- Registra automáticamente las 39 rutas bajo "voices" en assets/gflow/manifest.lock.json.
"""

import asyncio
import json
import os
import subprocess
import tempfile
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "assets" / "audio" / "voice"
MANIFEST_PATH = ROOT / "assets" / "gflow" / "manifest.lock.json"

NARRATOR_VOICE = "es-ES-AlvaroNeural"
RADIO_VOICES = [
    "es-ES-AlvaroNeural",
    "es-MX-JorgeNeural",
    "es-AR-TomasNeural",
]

SQUAD_LINES = {
    "squad_cover": "¡Recibido! Tomando cobertura tras los sacos de arena.",
    "squad_advance": "¡A la carga! Avanzando por el puente, cubridnos.",
    "squad_hold": "¡Entendido! Mantendremos la posición a toda costa.",
    "squad_focus": "¡Fuego concentrado sobre el objetivo prioritario!",
}


def load_config_texts():
    node_script = (
        "import { CINE_SCRIPTS, WAVE_RADIOS, MID_WAVE_RADIOS } from './src/config.js';"
        "console.log(JSON.stringify({ CINE_SCRIPTS, WAVE_RADIOS, MID_WAVE_RADIOS }));"
    )
    res = subprocess.run(
        ["node", "--input-type=module", "-e", node_script],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(res.stdout)


def clean_for_tts(text: str) -> str:
    # Limpiar indicaciones de teclado como [E] o [3] para que la locución suene natural
    replacements = {
        "[E]": "",
        "[3]": "",
        "[T]": "",
        "  ": " ",
    }
    out = text.strip()
    for k, v in replacements.items():
        out = out.replace(k, v)
    return " ".join(out.split())


def build_jobs(cfg):
    jobs = []
    # 1. Cinemáticas (narrador limpio)
    for key, scr in cfg["CINE_SCRIPTS"].items():
        shots = scr.get("shots", [])
        for idx, shot in enumerate(shots):
            vkey = key if idx == 0 else f"{key}_{idx}"
            sub = clean_for_tts(shot.get("sub", ""))
            if sub:
                jobs.append({
                    "key": vkey,
                    "text": sub,
                    "voice": NARRATOR_VOICE,
                    "rate": "-4%",
                    "pitch": "-2Hz",
                    "mode": "narrator",
                })

    # 2. Radios de inicio de capítulo (wave_0..wave_9)
    for i, item in enumerate(cfg["WAVE_RADIOS"]):
        text = clean_for_tts(item[1])
        jobs.append({
            "key": f"wave_{i}",
            "text": text,
            "voice": RADIO_VOICES[i % len(RADIO_VOICES)],
            "rate": "+2%",
            "pitch": "+0Hz",
            "mode": "radio",
        })

    # 3. Radios de mitad de capítulo (mid_0..mid_9)
    for i, item in enumerate(cfg["MID_WAVE_RADIOS"]):
        text = clean_for_tts(item[1])
        jobs.append({
            "key": f"mid_{i}",
            "text": text,
            "voice": RADIO_VOICES[(i + 1) % len(RADIO_VOICES)],
            "rate": "+3%",
            "pitch": "+0Hz",
            "mode": "radio",
        })

    # 4. Órdenes del escuadrón
    for idx, (key, text) in enumerate(SQUAD_LINES.items()):
        jobs.append({
            "key": key,
            "text": clean_for_tts(text),
            "voice": RADIO_VOICES[(idx + 1) % len(RADIO_VOICES)],
            "rate": "+4%",
            "pitch": "+0Hz",
            "mode": "radio",
        })

    return jobs


async def synth_one(sem, job, tmp_dir: Path):
    raw_mp3 = tmp_dir / f"{job['key']}_raw.mp3"
    out_mp3 = OUT_DIR / f"{job['key']}.mp3"

    async with sem:
        comm = edge_tts.Communicate(
            job["text"],
            job["voice"],
            rate=job["rate"],
            pitch=job["pitch"],
        )
        await comm.save(str(raw_mp3))

    if job["mode"] == "narrator":
        af = "highpass=f=70,acompressor=threshold=-16dB:ratio=3:attack=10:release=120,loudnorm=I=-16:TP=-1.5"
        bitrate = "48k"
    else:
        af = "highpass=f=360,lowpass=f=3100,acompressor=threshold=-18dB:ratio=4,volume=1.18"
        bitrate = "32k"

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-i",
        str(raw_mp3),
        "-af",
        af,
        "-ac",
        "1",
        "-ar",
        "24000",
        "-b:a",
        bitrate,
        str(out_mp3),
    ]
    subprocess.run(cmd, check=True)
    return job["key"], out_mp3.stat().st_size


async def main_async():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    cfg = load_config_texts()
    jobs = build_jobs(cfg)
    print(f"[generate_voices] Generando {len(jobs)} pistas en {OUT_DIR} ...")

    sem = asyncio.Semaphore(4)
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        results = await asyncio.gather(*(synth_one(sem, j, tmp_dir) for j in jobs))

    total_bytes = sum(sz for _, sz in results)
    print(f"[generate_voices] {len(results)} pistas listas ({total_bytes / 1024:.1f} KB).")

    manifest = {}
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest.setdefault("portraits", {})
    manifest.setdefault("textures", {})
    manifest.setdefault("refs_3d", {})
    manifest.setdefault("videos", {})
    manifest.setdefault("models", {})
    manifest.setdefault("scenes", {})
    voices = manifest.setdefault("voices", {})
    for j in jobs:
        voices[j["key"]] = f"./assets/audio/voice/{j['key']}.mp3"

    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"[generate_voices] Actualizado {MANIFEST_PATH} con {len(voices)} voces.")


if __name__ == "__main__":
    asyncio.run(main_async())
