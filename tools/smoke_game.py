#!/usr/bin/env python3
from __future__ import annotations

import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://traderxael.github.io/MarcoPolo1937/"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def run_smoke() -> int:
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{port}/index.html?e2e=1"
    failures: list[str] = []
    report: dict[str, object] = {}

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True, args=["--no-proxy-server"])
            context = browser.new_context(viewport={"width": 1440, "height": 900}, has_touch=True)
            page = context.new_page()
            requests: list[str] = []
            console_errors: list[str] = []
            console_warnings: list[str] = []
            page_errors: list[str] = []
            failed_responses: list[str] = []
            page.on("request", lambda request: requests.append(request.url))
            page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else (console_warnings.append(message.text) if message.type == "warning" else None))
            page.on("pageerror", lambda error: page_errors.append(str(error)))
            page.on("response", lambda response: failed_responses.append(f"{response.status} {response.url}") if response.status >= 400 else None)

            page.goto(url, wait_until="load", timeout=60000)
            page.wait_for_function(
                "() => { const el = document.getElementById('intro'); return !!el && !el.classList.contains('hidden'); }",
                polling=500,
                timeout=60000,
            )

            glb_before_intro = [request for request in requests if request.lower().endswith(".glb")]
            report["glb_before_intro"] = glb_before_intro
            if glb_before_intro:
                failures.append(f"Menu waited for {len(glb_before_intro)} GLB requests")

            menu_frame_before = page.evaluate("() => window.__demo?.frameCount?.() ?? null")
            page.wait_for_timeout(250)
            menu_frame_after = page.evaluate("() => window.__demo?.frameCount?.() ?? null")
            report["menu_frames"] = [menu_frame_before, menu_frame_after]
            if menu_frame_before is None:
                failures.append("Frame counter is not exposed for render-idle verification")
            elif menu_frame_before != menu_frame_after:
                failures.append("3D render loop continues while the menu is idle")

            metadata = page.evaluate(
                """() => ({
                  title: document.title,
                  description: document.querySelector('meta[name="description"]')?.content || '',
                  canonical: document.querySelector('link[rel="canonical"]')?.href || '',
                  ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
                  twitterCard: document.querySelector('meta[name="twitter:card"]')?.content || '',
                  sourceLinks: document.querySelectorAll('#historicalSources a[href]').length,
                  jsonLd: JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || '{}'),
                  nativeDialogs: [...document.querySelectorAll('#pause,#gameover,#outro,#codex,#shopModal,#tacticalMapOverlay,#squadWheel')].every(el => el.tagName === 'DIALOG'),
                  redundantDialogRoles: document.querySelectorAll('#pause[role="dialog"],#gameover[role="dialog"],#outro[role="dialog"],#codex[role="dialog"],#shopModal[role="dialog"],#tacticalMapOverlay[role="dialog"],#squadWheel[role="dialog"]').length
                })"""
            )
            report["metadata"] = metadata
            if metadata["title"] != "Marco Polo 1937 — FPS histórico 3D en el navegador":
                failures.append("SEO title is not the agreed Spanish title")
            if not metadata["description"] or not metadata["canonical"] or not metadata["ogImage"] or not metadata["twitterCard"]:
                failures.append("Required SEO/social metadata is missing")
            if metadata["sourceLinks"] < 3:
                failures.append("Historical sources section needs at least three links")
            if metadata["jsonLd"].get("@type") != "VideoGame":
                failures.append("VideoGame JSON-LD is missing or invalid")
            if not metadata["nativeDialogs"] or metadata["redundantDialogRoles"]:
                failures.append("Game dialogs are not native <dialog> elements")

            page.click('#modePills [data-mode="survival"]')
            survival_pressed = page.get_attribute('#modePills [data-mode="survival"]', 'aria-pressed')
            campaign_pressed = page.get_attribute('#modePills [data-mode="campaign"]', 'aria-pressed')
            if survival_pressed != "true" or campaign_pressed != "false":
                failures.append("Mode selector does not expose aria-pressed state")
            page.click('#modePills [data-mode="campaign"]')

            for width, height in ((390, 844), (525, 473)):
                page.set_viewport_size({"width": width, "height": height})
                page.wait_for_timeout(100)
                cta = page.locator("#startBtn").bounding_box()
                report[f"cta_{width}x{height}"] = cta
                if not cta or cta["y"] < 0 or cta["y"] + cta["height"] > height:
                    failures.append(f"Primary CTA is outside the first viewport at {width}x{height}")
                if page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth"):
                    failures.append(f"Horizontal overflow detected at {width}x{height}")
                if width == 390:
                    touch_action = page.evaluate("() => getComputedStyle(document.querySelector('.card')).touchAction")
                    report["card_touch_action"] = touch_action
                    if "pinch-zoom" not in touch_action:
                        failures.append("Card scrolling does not allow pinch zoom")
                    small_targets = page.evaluate("""() => [...document.querySelectorAll('#intro button')]
                      .filter(button => button.offsetParent !== null)
                      .map(button => ({ id: button.id, width: button.getBoundingClientRect().width, height: button.getBoundingClientRect().height }))
                      .filter(button => button.width < 48 || button.height < 48)""")
                    report["small_mobile_targets"] = small_targets
                    if small_targets:
                        failures.append(f"Mobile menu targets below 48px: {small_targets}")

            page.set_viewport_size({"width": 390, "height": 844})
            page.click("#skipIntroStartBtn")
            page.wait_for_function(
                "() => !!window.__demo && document.getElementById('hud')?.style.display === 'block'",
                polling=500,
                timeout=60000,
            )
            resources_before = page.evaluate("() => window.__demo.resourceStats()")
            page.evaluate("() => window.__demo.reapplyAssets()")
            resources_after = page.evaluate("() => window.__demo.resourceStats()")
            report["resource_reapply"] = [resources_before, resources_after]
            if resources_before != resources_after:
                failures.append("Reapplying loaded assets duplicates scene resources")
            dynamic_lang = page.evaluate("""() => ({
              weapon: !!document.querySelector('#wname span[lang="zh-Hans"]'),
              banner: !!document.querySelector('#wbZh span[lang="zh-Hans"]')
            })""")
            report["dynamic_lang"] = dynamic_lang
            if not dynamic_lang["weapon"] or not dynamic_lang["banner"]:
                failures.append("Dynamic Chinese text is missing language markup")
            page.evaluate("() => window.__demo.touch('on')")
            page.wait_for_selector("#touchControls.active")
            pause_box = page.locator("#tPauseBtn").bounding_box()
            hud_box = page.locator("#topright").bounding_box()
            report["pause_hud_boxes"] = [pause_box, hud_box]
            if pause_box and hud_box:
                overlap = not (pause_box["x"] + pause_box["width"] <= hud_box["x"] or hud_box["x"] + hud_box["width"] <= pause_box["x"] or pause_box["y"] + pause_box["height"] <= hud_box["y"] or hud_box["y"] + hud_box["height"] <= pause_box["y"])
                if overlap:
                    failures.append("Touch pause button overlaps the mobile HUD")
            pause_button = page.locator("#tPauseBtn")
            report["touch_pause_visible"] = pause_button.count() == 1 and pause_button.is_visible()
            report["touch_pause_size"] = pause_button.bounding_box() if pause_button.count() == 1 else None
            if not report["touch_pause_visible"]:
                failures.append("Touch pause button is missing or hidden")
            elif report["touch_pause_size"]["width"] < 48 or report["touch_pause_size"]["height"] < 48:
                failures.append("Touch pause button is smaller than 48x48")
            else:
                pause_button.click()
                page.wait_for_function("() => document.getElementById('pause').open", polling=100, timeout=5000)
                small_pause_targets = page.evaluate("""() => [...document.querySelectorAll('#pause button, #pause input, #pause summary')]
                  .filter(element => element.offsetParent !== null)
                  .map(element => ({ id: element.id, width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height }))
                  .filter(element => element.width < 48 || element.height < 48)""")
                report["small_pause_targets"] = small_pause_targets
                if small_pause_targets:
                    failures.append(f"Pause targets below 48px: {small_pause_targets}")
                paused_frame_before = page.evaluate("() => window.__demo?.frameCount?.() ?? null")
                page.wait_for_timeout(250)
                paused_frame_after = page.evaluate("() => window.__demo?.frameCount?.() ?? null")
                report["paused_frames"] = [paused_frame_before, paused_frame_after]
                if paused_frame_before is not None and paused_frame_before != paused_frame_after:
                    failures.append("3D render loop continues while the game is paused")
                page.click("#resumeBtn")
                page.wait_for_function("() => !document.getElementById('pause').open", polling=100, timeout=5000)

            page.evaluate("""() => {
              Object.defineProperty(document, 'hidden', { value: true, configurable: true });
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            page.wait_for_timeout(250)
            visibility_state = page.evaluate("() => ({ hidden: document.hidden, pauseOpen: document.getElementById('pause').open, game: window.__demo?.state?.() })")
            report["visibility_state"] = visibility_state
            if not visibility_state["pauseOpen"]:
                failures.append("Visibility change does not auto-pause active combat")
            page.evaluate("""() => {
              Object.defineProperty(document, 'hidden', { value: false, configurable: true });
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            if visibility_state["pauseOpen"]:
                page.click("#resumeBtn")
                page.wait_for_function("() => !document.getElementById('pause').open", polling=100, timeout=5000)

            page.keyboard.press("i")
            page.wait_for_function("() => document.getElementById('inventoryDialog').open", polling=100, timeout=5000)
            page.keyboard.press("Tab")
            page.wait_for_timeout(150)
            inventory_state = page.evaluate(
                """() => ({
                  open: document.getElementById('inventoryDialog').open,
                  focusInside: document.getElementById('inventoryDialog').contains(document.activeElement)
                })"""
            )
            report["inventory_after_tab"] = inventory_state
            if not inventory_state["open"] or not inventory_state["focusInside"]:
                failures.append("Tab closes the inventory or moves focus outside it")
            page.keyboard.press("Escape")
            page.wait_for_function("() => !document.getElementById('inventoryDialog').open", polling=100, timeout=5000)

            page.evaluate("() => window.__demo.setOrder('advance')")
            squad_pressed = page.evaluate("() => ({ advance: document.querySelector('#squadButtons [data-order=\"advance\"]').getAttribute('aria-pressed'), cover: document.querySelector('#squadButtons [data-order=\"cover\"]').getAttribute('aria-pressed') })")
            report["squad_pressed"] = squad_pressed
            if squad_pressed != {"advance": "true", "cover": "false"}:
                failures.append("Squad order does not update aria-pressed state")
            page.evaluate("() => window.__demo.setOrder('cover')")

            if page.locator("#tPauseBtn").count():
                page.click("#tPauseBtn")
                page.wait_for_function("() => document.getElementById('pause').open", polling=100, timeout=5000)
                page.click("#pauseMenuBtn")
                page.wait_for_function(
                    "() => { const el = document.getElementById('intro'); return !!el && !el.classList.contains('hidden'); }",
                    polling=100,
                    timeout=5000,
                )
                try:
                    page.wait_for_function(
                        "() => ['intro', 'startBtn'].includes(document.activeElement?.id)",
                        polling=50,
                        timeout=2000,
                    )
                except Exception:
                    pass
                menu_focus = page.evaluate("() => document.activeElement?.id || document.activeElement?.tagName")
                report["menu_focus_after_return"] = menu_focus
                if menu_focus not in {"intro", "startBtn"}:
                    failures.append("Returning to the menu does not move focus to a meaningful control")

            for path in ("robots.txt", "sitemap.xml", "favicon.ico"):
                response = context.request.get(f"http://127.0.0.1:{port}/{path}")
                report[path] = response.status
                if response.status != 200:
                    failures.append(f"{path} returned {response.status}")

            try:
                page.evaluate("async () => { await window.__demo.transitionChapter(4); }")
                chapter_assets = page.evaluate("() => window.__demo.assets()")
                report["chapter_4_assets"] = chapter_assets
                for key in ("chinese_8route", "truck", "cannon"):
                    if key not in chapter_assets:
                        failures.append(f"Chapter 4 asset was not loaded on transition: {key}")
                page.evaluate("() => window.__demo.skipCinematic()")
            except Exception as error:
                report["chapter_4_assets"] = f"transition failed: {error}"
                failures.append("Chapter transition API is missing or failed")

            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load", timeout=60000)
            report["debug_api_public"] = page.evaluate("() => ({ capture: typeof window.__capture, demo: typeof window.__demo })")
            if report["debug_api_public"] != {"capture": "undefined", "demo": "undefined"}:
                failures.append("Debug automation API is exposed on the public page")

            report["console_errors"] = console_errors
            report["console_warnings"] = console_warnings
            report["page_errors"] = page_errors
            report["failed_responses"] = failed_responses
            if console_errors or page_errors or failed_responses:
                failures.append("Runtime console, page, or network errors detected")
            if any("willReadFrequently" in warning for warning in console_warnings):
                failures.append("Canvas2D willReadFrequently warning is still present")

            fallback_browser = p.chromium.launch(headless=True, args=["--no-proxy-server", "--disable-webgl"])
            fallback_page = fallback_browser.new_page(viewport={"width": 1280, "height": 720})
            try:
                fallback_page.goto(url, wait_until="load", timeout=60000)
                fallback_page.wait_for_function("() => document.getElementById('webglFallback')?.open", polling=100, timeout=10000)
                report["webgl_fallback"] = fallback_page.locator("#webglFallback").inner_text()
            except Exception as error:
                report["webgl_fallback"] = f"not shown: {error}"
                failures.append("WebGL fallback dialog is not shown when WebGL is unavailable")
            finally:
                fallback_browser.close()

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    print(json.dumps(report, indent=2, ensure_ascii=True))
    if failures:
        print("SMOKE FAILED:", file=sys.stderr)
        for failure in failures:
            print(f"- {failure}", file=sys.stderr)
        return 1
    print("SMOKE PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(run_smoke())
