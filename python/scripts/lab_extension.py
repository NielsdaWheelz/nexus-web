"""the nexus extension, installed temporarily in a lab's stock firefox and driven as a reader.

gestures are trusted widget events sent from chrome, the path marionette's own actions take.
click_toolbar and press return chrome's Date.now() just before dispatch; popup scripts read the
same clock. to time a press, arm a MutationObserver in the popup with the awaited text absent;
after click_toolbar the popup's document is new, so text already shown is bounded by that read.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlencode

from lab_firefox import NativeFirefox
from pydantic import JsonValue

_BUTTON = """const button = document.getElementById(arguments[0])?.querySelector(".unified-extensions-item-action-button");
const box = button?.getBoundingClientRect();
if (!box?.width) throw new Error("lab: the extension button is not on the toolbar");
const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
"""
_KEY = """const browser = document.querySelector('browser[webextension-view-type="popup"]');
const panel = browser?.closest("panel");
if (!panel) throw new Error("lab: no extension popup is open");
const key = (key, keyCode) => {
  // keys go to the focused element; a headless panel opens without taking focus.
  browser.focus();
  if (Services.focus.focusedElement !== browser) throw new Error("lab: the extension popup did not take focus");
  const tip = Components.classes["@mozilla.org/text-input-processor;1"].createInstance(Components.interfaces.nsITextInputProcessor);
  if (!tip.beginInputTransactionForTests(window)) throw new Error("lab: no input transaction");
  const event = new KeyboardEvent("", { key, code: key, keyCode });
  const at = Date.now();
  tip.keydown(event);
  tip.keyup(event);
  return at;
};
"""
_MENU = """const run = (menu, label) => {
  const items = [...menu.querySelectorAll("menuitem")].filter(item => !item.hidden);
  const item = items.find(item => item.getAttribute("label") === label);
  if (item) item.doCommand();
  menu.hidePopup();
  if (!item) throw new Error(`lab: no menu item ${label} among ${items.map(item => item.getAttribute("label"))}`);
};
const shown = menu => menu.state === "open" ? Promise.resolve(menu) : new Promise(resolve => menu.addEventListener("popupshown", () => resolve(menu), { once: true }));
"""
# driver-written messages ("lab: …") carry no credential, unlike lab_firefox.WebDriverError's.
_CAUGHT = 'e => { const m = String(e?.message ?? e), at = m.indexOf("lab: "); if (at < 0) throw e; return { error: m.slice(at + 5) }; }'


def chrome(firefox: NativeFirefox, script: str, *args: JsonValue) -> JsonValue:
    """run script as an async function body in chrome context, then return to content."""
    wrapped = f"return (async function () {{\n{script}\n}}).apply(this, arguments).then(value => ({{ value }}), {_CAUGHT});"
    firefox.command("POST", "/moz/context", {"context": "chrome"})
    try:
        result = firefox.command("POST", "/execute/sync", {"script": wrapped, "args": list(args)})
    finally:
        firefox.command("POST", "/moz/context", {"context": "content"})
    if not isinstance(result, dict):
        raise RuntimeError("chrome returned no result")
    if "error" in result:
        raise RuntimeError(str(result["error"]))
    return result.get("value")


def _stamp(value: JsonValue) -> int:
    if not isinstance(value, int):
        raise RuntimeError("chrome returned no dispatch time")
    return value


def install(firefox: NativeFirefox, dist: Path, state_dir: Path) -> Extension:
    """zip dist to <state_dir>/nexus.xpi, install it temporarily and pin its button."""
    archive = shutil.make_archive(str(state_dir / "nexus"), "zip", dist)
    xpi = Path(archive).replace(state_dir / "nexus.xpi")
    addon = firefox.command("POST", "/moz/addon/install", {"path": str(xpi), "temporary": True})
    if not isinstance(addon, str):
        raise RuntimeError("firefox returned no add-on id")
    # firefox's makeWidgetId: lowercase, then every other character becomes _.
    widget = re.sub(r"[^a-z0-9_-]", "_", addon.lower()) + "-browser-action"
    pin = """const { CustomizableUI } = ChromeUtils.importESModule("moz-src:///browser/components/customizableui/CustomizableUI.sys.mjs");
// justify-polling: add-on startup creates the widget with no event to await; every 10 ms, inside the script timeout.
while (CustomizableUI.getWidget(arguments[0])?.provider !== CustomizableUI.PROVIDER_API) await new Promise(r => setTimeout(r, 10));
CustomizableUI.addWidgetToArea(arguments[0], CustomizableUI.AREA_NAVBAR);"""
    chrome(firefox, pin, widget)
    return Extension(firefox, addon, widget)


def offline(firefox: NativeFirefox, on: bool) -> None:
    """take firefox off the network, pruning the h2 session that outlives offline alone; or back."""
    prune = 'if (arguments[0]) Services.obs.notifyObservers(null, "net:prune-all-connections");'
    chrome(firefox, "Services.io.offline = arguments[0];\n" + prune, on)


def held(extension: Extension, url: str, origin: str, ca_file: Path, wire_revision: int) -> int:
    """items the signed-in reader holds at url by nexus's own lookup: 0, 1, or 2 for more.
    curl asks from outside firefox, which may be offline; headers go in on stdin, off argv."""
    stored = "return browser.storage.local.get().then(s => s.nexusCaptureCredential?.token);"
    token = extension.background(stored)
    if not isinstance(token, str):
        raise RuntimeError("the extension holds no credential")
    lookup = f"{origin}/api/extension/save-target?" + urlencode({"source_url": url})
    argv = ["curl", "-sS", "--cacert", str(ca_file), "-H", "@-", "-w", "\n%{http_code}", lookup]
    head = f"authorization: Bearer {token}\nx-nexus-wire: {wire_revision}\n"
    out = subprocess.run(argv, input=head, capture_output=True, text=True, check=True, timeout=30)
    body, _, status = out.stdout.rpartition("\n")
    if status == "409" and json.loads(body)["error"]["code"] == "E_SOURCE_TARGET_AMBIGUOUS":
        return 2
    if status != "200":
        raise RuntimeError(f"save-target answered {status}")
    return 0 if json.loads(body)["data"]["target"] is None else 1


@dataclass
class Extension:
    firefox: NativeFirefox
    id: str
    widget: str

    def click_toolbar(self) -> int:
        """a left click on the pinned button; returns the epoch ms just before mousedown."""
        click = """const at = Date.now();
window.synthesizeMouseEvent("mousedown", x, y, { button: 0, clickCount: 1 });
window.synthesizeMouseEvent("mouseup", x, y, { button: 0, clickCount: 1 });
return at;"""
        return _stamp(chrome(self.firefox, _BUTTON + click, self.widget))

    def popup(self, script: str, *args: JsonValue) -> JsonValue:
        """run in the open popup's document once it has committed; raises when none is open."""
        run = """const [script, args] = arguments;
const popup = document.querySelector('browser[webextension-view-type="popup"]');
if (popup === null) throw new Error("lab: no extension popup is open");
// justify-polling: the browser exists from mousedown and commits popup.html later, with no event to await.
while (!popup.browsingContext?.currentWindowGlobal?.documentURI?.spec.endsWith("/popup.html")) {
  if (!popup.isConnected) throw new Error("lab: the extension popup closed");
  await new Promise(r => setTimeout(r, 10));
}
// 20 s, inside the session's default 30 s script timeout; a null timeout returns before the promise.
return popup.browsingContext.currentWindowGlobal.getActor("MarionetteCommands").executeScript(script, args, { timeout: 20000 });"""
        return chrome(self.firefox, run, script, list(args))

    def press(self, name: str) -> int:
        """focus the one visible popup button named name (aria-label, else trimmed text), send a
        real Enter and check its keydown reached that button; returns the ms just before keydown."""
        focus = """const named = [...document.querySelectorAll("button")]
  .filter(b => b.checkVisibility() && (b.getAttribute("aria-label") ?? b.textContent).trim() === arguments[0]);
if (named.length !== 1) throw new Error(`lab: ${named.length} visible buttons named ${arguments[0]}`);
named[0].focus();
if (document.activeElement !== named[0]) throw new Error(`lab: ${arguments[0]} did not take focus`);
// the shared extension storage outlives a press that closes the popup.
localStorage.removeItem("lab-press");
document.addEventListener("keydown", e => localStorage.setItem("lab-press", e.target === named[0]), { capture: true, once: true });"""
        self.popup(focus, name)
        at = _stamp(chrome(self.firefox, _KEY + 'return key("Enter", 13);'))
        # justify-polling: the popup's keydown has no event the background can await; 10 ms steps.
        landed = """return new Promise(function check(resolve) {
  const reached = localStorage.getItem("lab-press");
  if (reached === null) setTimeout(check, 10, resolve); else resolve(reached);
});"""
        if self.background(landed) != "true":
            raise RuntimeError(f"Enter did not reach {name}")
        return at

    def close_popup(self) -> None:
        """a real Escape; returns once the panel has hidden."""
        escape = """const hidden = new Promise(resolve => panel.addEventListener("popuphidden", resolve, { once: true }));
key("Escape", 27);
await hidden;"""
        chrome(self.firefox, _KEY + escape)

    def link_menu(self, css: str, label: str) -> None:
        """context-click the page element at css, then run the labelled item."""
        link = self.firefox.command("POST", "/element", {"using": "css selector", "value": css})
        # webdriver's pointer actions never scroll; a reader brings the link into view first.
        scroll = "arguments[0].scrollIntoView({ block: 'center' });"
        self.firefox.command("POST", "/execute/sync", {"script": scroll, "args": [link]})
        click: list[JsonValue] = [{"type": "pointerMove", "origin": link, "x": 0, "y": 0}]
        click += [{"type": "pointerDown", "button": 2}, {"type": "pointerUp", "button": 2}]
        mouse: JsonValue = {"type": "pointer", "id": "mouse", "actions": click}
        self.firefox.command("POST", "/actions", {"actions": [mouse]})
        opened = 'return shown(document.getElementById("contentAreaContextMenu"))'
        chrome(self.firefox, _MENU + opened + ".then(menu => run(menu, arguments[0]));", label)

    def toolbar_menu(self, label: str) -> None:
        """context-click the pinned button, then run the labelled item of its own menu."""
        click = """const opened = shown(document.getElementById("toolbar-context-menu"));
window.synthesizeMouseEvent("contextmenu", x, y, { button: 2, clickCount: 1 });
return opened.then(menu => run(menu, arguments[1]));"""
        chrome(self.firefox, _BUTTON + _MENU + click, self.widget, label)

    def background(self, script: str, *args: JsonValue) -> JsonValue:
        """run in the extension's background page."""
        run = """const [id, script, args] = arguments;
const { ExtensionParent } = ChromeUtils.importESModule("resource://gre/modules/ExtensionParent.sys.mjs");
const page = ExtensionParent.GlobalManager.getExtension(id)?.backgroundContext;
if (!page) throw new Error("lab: the extension's background is not running");
return page.browsingContext.currentWindowGlobal.getActor("MarionetteCommands").executeScript(script, args, { timeout: 20000 });"""
        return chrome(self.firefox, run, self.id, script, list(args))
