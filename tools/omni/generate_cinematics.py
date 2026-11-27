#!/usr/bin/env python3
"""
Generador de cinemáticas históricas de video para MarcoPolo1937 con Gemini Omni 1.2 Flash
(`gemini-omni-1.2-flash`) vía el SDK oficial `google-genai` (Interactions + Files API).

Registra automáticamente cada video generado en assets/gflow/manifest.lock.json -> videos
para reproducirse dentro de #cineVideo manteniendo el fallback 3D en tiempo real.

Requisitos:
  pip install -U google-genai
  set GEMINI_API_KEY=tu_clave
  ffmpeg / ffprobe en PATH (opcional para pre-procesar videos de referencia)

Uso:
  python tools/omni/generate_cinematics.py --dry-run
  python tools/omni/generate_cinematics.py --scene intro --resolution 720p --duration 8
  python tools/omni/generate_cinematics.py --scene all --concurrency 2
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
LOCK_PATH = ROOT_DIR / "assets" / "gflow" / "manifest.lock.json"
VIDEO_DIR = ROOT_DIR / "assets" / "gflow" / "videos"
MODEL_ID = "gemini-omni-1.2-flash"

SCENES = {
    "intro": {
        "output": "assets/gflow/videos/intro.mp4",
        "duration": "8s",
        "aspect_ratio": "16:9",
        "first_frame": "assets/gflow/portraits/ji_xingwen.png",
        "prompt": (
            "1937 historical documentary 35mm archival war film, summer night mist drifting over "
            "the stone arches and marble lions of Marco Polo Bridge (Lugouqiao) near Beijing, "
            "Chinese 29th Army sentries defending the sandbag parapet, distant searchlight beams "
            "and artillery flashes lighting dark clouds, subtle film grain, no text overlays."
        ),
    },
    "wanping": {
        "lock_key": "ch1",
        "output": "assets/gflow/videos/wanping_shelling.mp4",
        "duration": "8s",
        "aspect_ratio": "16:9",
        "first_frame": "assets/gflow/portraits/jin_zhenzhong.png",
        "prompt": (
            "Dawn of July 8 1937 archival war footage at Wanping Fortress city wall near Lugouqiao, "
            "heavy artillery shell exploding against ancient grey masonry battlements sending dust "
            "and stone debris flying while Chinese defenders hold position, authentic sepia silver "
            "gelatin wartime newsreel grain, no text overlays."
        ),
    },
    "sihang": {
        "lock_key": "ch5",
        "output": "assets/gflow/videos/sihang_flag.mp4",
        "duration": "8s",
        "aspect_ratio": "16:9",
        "first_frame": "assets/gflow/portraits/xie_jinyuan.png",
        "prompt": (
            "October 1937 night combat documentary footage across dark Suzhou Creek toward the "
            "fortified six-story concrete Sihang Warehouse in Shanghai, tracer fire and searchlights "
            "cutting through smoke as defenders in German M35 helmets defend sandbagged windows, "
            "16mm monochrome wartime newsreel look, no text overlays."
        ),
    },
    "victory": {
        "lock_key": "ch9",
        "output": "assets/gflow/videos/victory_1945.mp4",
        "duration": "8s",
        "aspect_ratio": "16:9",
        "first_frame": None,
        "prompt": (
            "August 1945 archival Victory newsreel footage, dramatic golden morning sun breaking "
            "through storm clouds over stone trenches and battered bunkers in western Hunan, a flag "
            "rising above the stone victory arch as Chinese soldiers raise rifles in triumph, "
            "authentic mid-century film grain, no text overlays."
        ),
    },
}


def prep_reference_video(src_path: Path, out_path: Path, duration_sec: int = 8) -> Path:
    """Normaliza un clip de referencia con ffmpeg (720p, 24fps, sin audio) antes de subirlo."""
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src_path),
        "-t",
        str(duration_sec),
        "-vf",
        "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease,fps=24",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-an",
        str(out_path),
    ]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg error preparando {src_path}: {proc.stderr[-300:]}")
    return out_path


def load_lock() -> dict:
    if LOCK_PATH.exists():
        return json.loads(LOCK_PATH.read_text(encoding="utf-8"))
    return {"portraits": {}, "textures": {}, "refs_3d": {}, "videos": {}, "models": {}, "scenes": {}, "voices": {}}


def save_lock(lock: dict) -> None:
    LOCK_PATH.parent.mkdir(parents=True, exist_ok=True)
    LOCK_PATH.write_text(json.dumps(lock, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def generate_scene(scene_id: str, spec: dict, resolution: str, duration: str, source_image: str | None, dry_run: bool) -> bool:
    out_rel = spec["output"]
    out_abs = ROOT_DIR / out_rel
    lock_key = spec.get("lock_key", scene_id)
    first_frame = source_image or spec.get("first_frame")
    first_abs = (ROOT_DIR / first_frame) if first_frame and not Path(first_frame).is_absolute() else (Path(first_frame) if first_frame else None)
    use_frame = first_abs if (first_abs and first_abs.exists()) else None

    video_config = {
        "type": "video",
        "delivery": "uri",
        "aspect_ratio": spec.get("aspect_ratio", "16:9"),
        "duration": duration or spec.get("duration", "8s"),
        "resolution": resolution,
    }

    if dry_run:
        payload_preview = {
            "model": MODEL_ID,
            "lock_key": lock_key,
            "output": out_rel,
            "first_frame": str(use_frame.relative_to(ROOT_DIR)) if use_frame else None,
            "response_format": video_config,
            "prompt": spec["prompt"],
        }
        print(f"[dry-run] {scene_id}: " + json.dumps(payload_preview, ensure_ascii=False))
        return True

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print(f"[error] Falta GEMINI_API_KEY en el entorno para generar {scene_id}.", file=sys.stderr)
        return False

    try:
        from google import genai
        from google.genai import types
    except ImportError:
        print("[error] Falta el paquete google-genai. Instala con: pip install -U google-genai", file=sys.stderr)
        return False

    client = genai.Client(http_options=types.HttpOptions(timeout=600_000))
    input_parts = []
    if use_frame:
        print(f"[omni] Subiendo frame inicial: {use_frame}")
        uploaded = client.files.upload(file=str(use_frame))
        input_parts.append({"type": "image", "uri": uploaded.uri, "mime_type": uploaded.mime_type or "image/png"})
        prompt_text = f"{spec['prompt']} Use this image as the starting frame."
    else:
        prompt_text = spec["prompt"]

    input_parts.append({"type": "text", "text": prompt_text})

    print(f"[omni] Generando {scene_id} con {MODEL_ID} ({video_config['resolution']}, {video_config['duration']})...")
    interaction = client.interactions.create(
        model=MODEL_ID,
        input=input_parts,
        response_format=video_config,
    )
    out_vid = getattr(interaction, "output_video", None)
    if not out_vid or not getattr(out_vid, "uri", None):
        raise RuntimeError(f"Sin output_video en respuesta de {scene_id}.")

    video_bytes = client.files.download(file=out_vid.uri)
    out_abs.parent.mkdir(parents=True, exist_ok=True)
    out_abs.write_bytes(video_bytes)
    print(f"[omni] Video guardado en {out_rel} ({len(video_bytes) // 1024} KB)")

    lock = load_lock()
    lock.setdefault("videos", {})[lock_key] = f"./{out_rel}"
    save_lock(lock)
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Genera cinemáticas de MarcoPolo1937 con Gemini Omni 1.2 Flash")
    parser.add_argument("--scene", default="all", choices=[*SCENES.keys(), "all"])
    parser.add_argument("--resolution", default="720p", choices=["360p", "720p", "1080p", "4k"])
    parser.add_argument("--duration", default="8s", help="Duración (3s a 15s)")
    parser.add_argument("--source-image", default=None, help="Imagen inicial opcional para image-to-video")
    parser.add_argument("--dry-run", action="store_true", help="Verifica requisitos y muestra payloads sin consumir API")
    args = parser.parse_args()

    has_ffmpeg = shutil.which("ffmpeg") is not None
    has_key = bool(os.environ.get("GEMINI_API_KEY"))
    try:
        import google.genai  # noqa: F401
        has_sdk = True
    except ImportError:
        has_sdk = False

    print(f"[omni] Diagnostico -> GEMINI_API_KEY={'OK' if has_key else 'FALTA'}, google-genai={'OK' if has_sdk else 'FALTA'}, ffmpeg={'OK' if has_ffmpeg else 'FALTA'}")

    targets = list(SCENES.keys()) if args.scene == "all" else [args.scene]
    ok = True
    for sid in targets:
        if not generate_scene(sid, SCENES[sid], args.resolution, args.duration, args.source_image, args.dry_run):
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
