#!/usr/bin/env python3
from __future__ import annotations

import argparse
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def run_audit(axe_path: Path) -> int:
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/index.html?e2e=1"
    report: dict[str, object] = {}
    failures: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-proxy-server"])
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.goto(url, wait_until="load", timeout=60000)
            page.wait_for_function(
                "() => !document.getElementById('intro').classList.contains('hidden')",
                polling=500,
                timeout=60000,
            )
            page.add_script_tag(path=str(axe_path))

            def audit(label: str) -> None:
                result = page.evaluate(
                    "async () => await axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa']}})"
                )
                violations = [
                    {key: violation.get(key) for key in ("id", "impact", "help", "nodes")}
                    for violation in result["violations"]
                    if violation.get("impact") in {"serious", "critical"}
                ]
                report[label] = violations
                if violations:
                    failures.append(f"{label}: {len(violations)} serious/critical accessibility violations")

            audit("menu")
            page.set_viewport_size({"width": 390, "height": 844})
            audit("menu_mobile")
            page.set_viewport_size({"width": 1440, "height": 900})
            page.click("#openCodexIntroBtn")
            page.wait_for_function("() => document.getElementById('codex').open", polling=100, timeout=5000)
            audit("codex")
            page.click("#closeCodexBtn")
            page.click("#skipIntroStartBtn")
            page.wait_for_function(
                "() => !!window.__demo && document.getElementById('hud').style.display === 'block'",
                polling=500,
                timeout=60000,
            )
            page.set_viewport_size({"width": 390, "height": 844})
            page.evaluate("() => window.__demo.touch('on')")
            page.wait_for_selector("#touchControls.active")
            audit("game_mobile")
            page.keyboard.press("i")
            page.wait_for_function("() => document.getElementById('inventoryDialog').open", polling=100, timeout=5000)
            audit("inventory")
            page.keyboard.press("Escape")
            page.wait_for_function("() => !document.getElementById('inventoryDialog').open && !window.__demo.state().inventoryOpen", polling=100, timeout=5000)
            page.keyboard.press("t")
            page.wait_for_function("() => document.getElementById('squadWheel').open", polling=100, timeout=5000)
            audit("squad")
            page.keyboard.press("Escape")
            page.wait_for_function("() => !document.getElementById('squadWheel').open", polling=100, timeout=5000)
            page.evaluate("() => window.__demo.openShop()")
            page.wait_for_function("() => document.getElementById('shopModal').open", polling=100, timeout=5000)
            audit("shop")
            page.evaluate("() => window.__demo.closeShop()")
            page.wait_for_function("() => !document.getElementById('shopModal').open", polling=100, timeout=5000)
            page.evaluate("() => window.__demo.showBriefing(0)")
            page.wait_for_function("() => document.getElementById('tacticalMapOverlay').open", polling=100, timeout=5000)
            audit("tactical")
            page.evaluate("() => window.__demo.skipCinematic()")
            page.wait_for_function("() => !document.getElementById('tacticalMapOverlay').open", polling=100, timeout=5000)
            page.click("#tPauseBtn")
            page.wait_for_function("() => document.getElementById('pause').open", polling=100, timeout=5000)
            audit("pause")
            page.click("#resumeBtn")
            page.wait_for_function("() => !document.getElementById('pause').open", polling=100, timeout=5000)
            page.evaluate("() => window.__demo.hurt(999)")
            page.wait_for_function("() => document.getElementById('gameover').open", polling=100, timeout=5000)
            audit("gameover")
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    print(json.dumps(report, indent=2, ensure_ascii=True))
    if failures:
        print("A11Y FAILED:", file=sys.stderr)
        for failure in failures:
            print(f"- {failure}", file=sys.stderr)
        return 1
    print("A11Y PASSED: 0 serious or critical violations across desktop, mobile, and game dialogs")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run axe-core checks on key MarcoPolo1937 screens")
    parser.add_argument("--axe", type=Path, default=ROOT / "outputs" / "axe.min.js")
    args = parser.parse_args()
    if not args.axe.is_file():
        parser.error(f"axe-core script not found: {args.axe}")
    raise SystemExit(run_audit(args.axe))
