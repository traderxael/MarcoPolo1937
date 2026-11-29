#!/usr/bin/env python3
"""
Auditoría de runtime en vivo (WebGL, módulos ES y accesibilidad básica) para MarcoPolo1937.
Lanza un servidor estático temporal y comprueba el flujo principal. No sustituye una auditoría WCAG completa.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def run_audit() -> int:
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = srv.server_address[1]
    URL = f"http://127.0.0.1:{port}/index.html?e2e=1"
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-proxy-server"])
            ctx = browser.new_context(viewport={"width": 1280, "height": 720})
            page = ctx.new_page()

            console_errors: list[str] = []
            page_errors: list[str] = []
            failed_reqs: list[str] = []

            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on("response", lambda r: failed_reqs.append(f"{r.status} {r.url}") if r.status >= 400 else None)

            print("[audit] Loading page...", flush=True)
            page.goto(URL, wait_until="load", timeout=60000)
            # Esperar con polling=500 para no bloquearse esperando estabilidad RAF de SwiftShader
            page.wait_for_function(
                "() => { const el = document.getElementById('intro'); return !!el && !el.classList.contains('hidden'); }",
                polling=500,
                timeout=60000,
            )
            page.wait_for_timeout(400)
            print("[audit] #intro visible, running runtime and accessibility checks...", flush=True)
            page.wait_for_function(
                "() => ['enemy','chinese','rifle','pistol','sword','mp18'].every(key => window.__demo?.assets?.().includes(key))",
                polling=500,
                timeout=60000,
            )

            desktop = page.evaluate("""() => {
              const vp = document.querySelector('meta[name=viewport]')?.content || '';
              const mains = document.querySelectorAll('main,[role=main]').length;
              const h1Visible = [...document.querySelectorAll('h1')].filter(h => getComputedStyle(h).display !== 'none').length;
              const h1Total = document.querySelectorAll('h1').length;
              const dialogs = [...document.querySelectorAll('[role=dialog],dialog')].map(d => ({
                id: d.id, modal: d.getAttribute('aria-modal') || d.tagName, labelled: !!(d.getAttribute('aria-labelledby') || d.getAttribute('aria-label'))
              }));
              const unlabeledCanvases = [...document.querySelectorAll('canvas')].filter(c => !c.getAttribute('aria-label') && c.getAttribute('aria-hidden') !== 'true').length;
              const unlabeledBtns = [...document.querySelectorAll('button,a,[role=button]')].filter(b => !b.textContent.trim() && !b.getAttribute('aria-label')).length;
              const unlabeledInputs = [...document.querySelectorAll('input,select,textarea')].filter(i => {
                const id = i.id;
                return !i.getAttribute('aria-label') && !(id && document.querySelector('label[for="' + id + '"]')) && !i.closest('label');
              }).length;
              const assets = window.__demo ? window.__demo.assets() : [];
              const animStats = window.__demo?.animStats ? window.__demo.animStats() : { enemy: [], chinese: [] };
              return { vp, mains, h1Total, h1Visible, dialogs, unlabeledCanvases, unlabeledBtns, unlabeledInputs, assets, animStats };
            }""")

            # Probar botones de accesibilidad y gameplay runtime
            page.evaluate("""() => {
              document.getElementById('highContrastBtn')?.click();
              document.getElementById('largeSubsBtn')?.click();
            }""")
            a11y_classes = page.evaluate("() => ({ hc: document.body.classList.contains('high-contrast'), ls: document.body.classList.contains('large-subs') })")
            # Restaurar toggles para no ensuciar estado
            page.evaluate("""() => {
              document.getElementById('highContrastBtn')?.click();
              document.getElementById('largeSubsBtn')?.click();
            }""")

            # Verificar retrato de comandante en briefing + combate + tanqueta + enemigos riggeados
            page.evaluate("() => { window.__demo.showBriefing(0); }")
            page.wait_for_timeout(300)
            portrait_src = page.eval_on_selector("#tacPortrait img", "img => img ? img.getAttribute('src') : null") if page.query_selector("#tacPortrait img") else None
            page.evaluate("() => { window.__demo.skipCinematic(); }")

            runtime = page.evaluate("""() => {
              window.__demo.beginDirect();
              window.__demo.spawnTankette();
              window.__demo.spawn(2, 'rifleman');
              const pos = window.__demo.positions();
              const sc = window.__demo.sceneCount();
              return { enemyCount: pos.length, sceneCount: sc };
            }""")
            runtime["portraitSrc"] = portrait_src
            page.wait_for_timeout(800)

            # Reutilizar la misma página para vista móvil táctil >= 48px (evita segundo contexto WebGL)
            page.set_viewport_size({"width": 390, "height": 844})
            page.wait_for_timeout(150)
            mobile_touch = page.evaluate("""() => {
              window.__demo.touch('on');
              const btns = [...document.querySelectorAll('#touchControls .tBtn')].map(b => {
                const r = b.getBoundingClientRect();
                return { id: b.id, w: Math.round(r.width), h: Math.round(r.height) };
              });
              const undersized = btns.filter(b => b.w < 48 || b.h < 48);
              return { count: btns.length, undersized };
            }""")

            report = {
                "desktop": desktop,
                "a11y_classes": a11y_classes,
                "runtime": runtime,
                "mobile_touch": mobile_touch,
                "console_errors": console_errors,
                "page_errors": page_errors,
                "failed_reqs": failed_reqs,
            }
            print(json.dumps(report, indent=2, ensure_ascii=False))

            failures = []
            if "user-scalable=no" in desktop["vp"] or "maximum-scale=1" in desktop["vp"]:
                failures.append("Viewport still blocks zoom")
            if desktop["mains"] != 1:
                failures.append(f"Expected 1 <main>, got {desktop['mains']}")
            if desktop["h1Total"] != 1:
                failures.append(f"Expected 1 <h1>, got {desktop['h1Total']}")
            if desktop["unlabeledCanvases"] > 0 or desktop["unlabeledBtns"] > 0 or desktop["unlabeledInputs"] > 0:
                failures.append("Found unlabeled interactive/canvas elements")
            if not all((d["modal"] == "true" or d["modal"] == "DIALOG") and d["labelled"] for d in desktop["dialogs"]):
                failures.append("Dialog missing aria-modal or label")
            if not a11y_classes["hc"] or not a11y_classes["ls"]:
                failures.append("Accessibility toggles failed")
            if runtime["enemyCount"] < 2:
                failures.append(f"Expected at least 2 runtime enemies, got {runtime['enemyCount']}")
            if runtime["sceneCount"] <= 0:
                failures.append("Runtime scene is empty")
            if not runtime["portraitSrc"]:
                failures.append("Commander portrait was not rendered")
            if mobile_touch["undersized"]:
                failures.append(f"Undersized touch buttons: {mobile_touch['undersized']}")
            for req_asset in ("enemy", "chinese", "rifle", "pistol", "sword", "mp18"):
                if req_asset not in desktop["assets"]:
                    failures.append(f"Missing loaded 3D asset: {req_asset}")
            if len(desktop["animStats"].get("enemy", [])) < 6 or len(desktop["animStats"].get("chinese", [])) < 6:
                failures.append(f"Missing skeletal animations: {desktop['animStats']}")
            if console_errors or page_errors or failed_reqs:
                failures.append("Runtime console/page/network errors detected")

            browser.close()
            if failures:
                print("AUDIT FAILED:", failures, file=sys.stderr)
                return 1
            print("AUDIT PASSED: runtime checks completed with 0 errors. This is not a full WCAG certification.")
            return 0
    finally:
        pass


if __name__ == "__main__":
    raise SystemExit(run_audit())
