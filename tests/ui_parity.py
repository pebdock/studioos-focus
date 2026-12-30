#!/usr/bin/env python3
"""Check presentation/rollout source contracts against a Git ref. No dependencies.

Run from any directory: python tests/ui_parity.py --base origin/main
Git's clean filter is used for byte comparisons so checkout CRLF conversion
cannot look like a JavaScript edit. The authorized worker cache VERSION and
the two explicitly approved aesthetic cache assets may differ. The reviewed
pure lensMap function in liquid.js is pinned by SHA256; its decoded pixels
are checked separately by the browser runner. This checks source parity, not every runtime
outcome; the browser checks in docs/QA-INVENTORY.md remain necessary.
"""

import argparse
import base64
from collections import Counter
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
BEHAVIOR = {"id", "role", "name", "type", "for", "href", "src", "value", "min", "max", "step", "required", "disabled", "hidden", "readonly", "multiple", "checked", "selected", "pattern", "maxlength", "autocomplete", "tabindex", "contenteditable", "form", "action", "method"}
VISUAL_FORBIDDEN = re.compile(r"\b(?:localStorage|sessionStorage|fetch|XMLHttpRequest|indexedDB)\b|\b(?:location|history)\s*\.")
LENS_MAP_BLOCK = re.compile(r"^  function lensMap\(\)\{[\s\S]*?(?=^  function installRefraction\(\)\{)", re.M)
APPROVED_LENS_MAP_SHA256 = "8dafb444eb45d0f0d2e038e618dafc0ff5532807b8b503de7d644440c367e808"


# Exact reviewed Git blob pairs for UI-only changes.
# Any future change to these scripts needs a new review; runtime logic remains protected.
REVIEWED_UI_BLOBS = {
    # Exact reviewed exam badge UI and source-read lease; no planner or storage changes.
    ("app.js", "7ef71fda4bdee5fcdede61c0f7fa79fb6bb12b7c", "1b0f4ef0b99a1c4c9c8567288f3a7f7fd36a62d8"),
    ("adapter.js", "1cb2f1cd1ee0cc8459bd770b527b63043b00ea71", "218e1cbd237770709cdf1ab051abe414aa7a5268"),
    ("release.js", "777774d1b364ef4d628f269270e31a34f772b979", "6b97b0e4725e5b33bd86d452d47c39c7f7e66d77"),
    ("ui-glass-effects.js", "102d58df81de3aa58fef4ce894916cc540e97a3c", "4ca6eefa90444d8c0da35c6c9f484d21da05bd79"),
    ("app.js", "6dfd0e0f410c26f234c13abb9647b4cf7ecae657", "3194d53254182d6d9282be4f2182b295248ce456"),
    ("learning-ui.js", "0fc061a0d4eaf9fdee6c248178b3aac677453dcc", "be355196165c041b5911066d07fee4bc59ac077e"),
    ("prerequisites.js", "f5be6d859eaa796dabceb180d416bc50b6d819b2", "94886f2227c1bc6fdbc59956bac01150d300314e"),
    ("app.js", "05f365b568356337e199577536b964443801e231", "32ede8d6739396e979ff2846936ca0c2b40242ce"),
    ("ui-glass-effects.js", "4ca6eefa90444d8c0da35c6c9f484d21da05bd79", "abfeec2a6ff2414963bf42e9f25aec45971c8325"),
    ("app.js", "32ede8d6739396e979ff2846936ca0c2b40242ce", "ec684aad2f4b10d64a9cefad0b3387aed4b14309"),
    ("liquid.js", "c2e9087bbc8812ed9829116fcb43a1b775131e0b", "5de695fb9eae64068901be614635c1b4ce64babd"),
    ("navigation.js", "7064f4bc7b2e42f654991d104d43a17e00f43fa3", "c67e4a9c9dfd8888a4283b9532ea65ef8f158f7a"),
    ("ui-glass-effects.js", "abfeec2a6ff2414963bf42e9f25aec45971c8325", "cbb03105e5d87995e856fe0d70883a074fad4905"),
    ("concentrazione.js", "71ae2efe7c0443d42947d0195ce44d0dbe07d791", "ce6ff603a788a0fc385536cf3ea6cee48e59e7b8"),
    ("adapter.js", "4bbda6736519719c9e2de94b75fc9a70a5f48180", "c792ec4540fa10dee00053e1094fe50d37a07930"),
    ("learning.js", "5b4451adc4c9b80e77b383fac1cab22b129c5696", "c619aadce89bd844a0c0ed3126083e863f04c0a4"),
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def normalized(value):
    return value.replace("\r\n", "\n")


def cache_version_only(before, after):
    """Only the cache identifier and the two approved aesthetic assets may change."""
    pattern = r'^const VERSION = "studioos-focus-[0-9]{12}";$'
    old, old_count = re.subn(pattern, 'const VERSION = "CACHE_VERSION";', before, flags=re.M)
    new, new_count = re.subn(pattern, 'const VERSION = "CACHE_VERSION";', after, flags=re.M)
    core_pattern = r'^const CORE = (\[[\s\S]*?\]);$'
    old_core, new_core = re.search(core_pattern, old, re.M), re.search(core_pattern, new, re.M)
    if old_count != 1 or new_count != 1 or not old_core or not new_core:
        return False
    try:
        original, candidate = json.loads(old_core[1]), json.loads(new_core[1])
    except (json.JSONDecodeError, TypeError):
        return False
    approved = {"./tokens.css", "./ui-glass-effects.js"}
    additions = [name for name in candidate if name not in original]
    if len(candidate) != len(set(candidate)) or not set(additions) <= approved:
        return False
    if [name for name in candidate if name in original] != original:
        return False
    return re.sub(core_pattern, 'const CORE = APPROVED_ASSETS;', old, flags=re.M) == re.sub(core_pattern, 'const CORE = APPROVED_ASSETS;', new, flags=re.M)


def lens_map_only(before, after):
    """The reviewed pure canvas optimization is the only permitted legacy UI edit."""
    old, new = list(LENS_MAP_BLOCK.finditer(before)), list(LENS_MAP_BLOCK.finditer(after))
    if len(old) != 1 or len(new) != 1:
        return False
    if hashlib.sha256(new[0][0].encode("utf-8")).hexdigest() != APPROVED_LENS_MAP_SHA256:
        return False
    return LENS_MAP_BLOCK.sub("APPROVED_PURE_LENS_MAP\n", before) == LENS_MAP_BLOCK.sub("APPROVED_PURE_LENS_MAP\n", after)


def is_hook(name):
    return name in BEHAVIOR or name == "class" or name.startswith(("data-", "aria-", "on"))


class Markup(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.nodes = []
        self.scripts = []
        self.current_script = None
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.nodes.append((tag, attrs))
        if tag == "script":
            self.current_script = {"attrs": attrs, "text": ""}
            self.scripts.append(self.current_script)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self.current_script is not None:
            self.current_script["text"] += data

    def handle_endtag(self, tag):
        if tag == "script":
            self.current_script = None


def retains(old, new):
    for key, value in old.items():
        if not is_hook(key):
            continue
        if key == "class":
            if not set((value or "").split()) <= set((new.get(key) or "").split()):
                return False
        elif key not in new or new[key] != value:
            return False
    return True


def check_markup(before, after, filename, unused_styles=(), approved_functional_ids=(), approved_functional_scripts=()):
    """Allow moving/wrapping nodes and adding UI classes; retain old hooks."""
    errors = []
    old, new = Markup(before), Markup(after)
    ids = Counter(a["id"] for _, a in new.nodes if "id" in a)
    errors.extend(f"{filename}: duplicate id {key}" for key, count in ids.items() if count > 1)
    old_ids = {a["id"] for _, a in old.nodes if "id" in a}
    new_ids = {key for key in ids if key not in old_ids}
    predeclared = {"pwaTop", "lgStatus", "lgStatusPanel"} if filename == "index.html" else set()
    predeclared.update(approved_functional_ids)
    errors.extend(f"{filename}: new id must use ui-glass- namespace: {key}" for key in sorted(new_ids - predeclared) if not key.startswith("ui-glass-"))
    if "pwaTop" in new_ids:
        skeleton = [(tag, attrs) for tag, attrs in new.nodes if attrs.get("id") == "pwaTop"]
        empty = re.search(r'''<div\b[^>]*\bid=["']pwaTop["'][^>]*>\s*</div>''', after)
        if filename != "index.html" or skeleton != [("div", {"id": "pwaTop", "class": "pwatop"})] or not empty:
            errors.append(f"{filename}: pwaTop may only predeclare the existing empty adapter banner hook")

    available = list(enumerate(new.nodes))
    hook_count = 0
    # Check nodes with IDs first. Then use multiset matching for repeated class
    # hooks without IDs; no assumption about newly added wrapper positions.
    originals = sorted(old.nodes, key=lambda node: "id" not in node[1])
    for tag, attrs in originals:
        if tag == "link" and attrs.get("rel") == "stylesheet" and attrs.get("href") in unused_styles:
            continue
        if not any(is_hook(key) for key in attrs):
            continue
        hook_count += 1
        match = next((i for i, (_, (nt, na)) in enumerate(available) if nt == tag and retains(attrs, na)), None)
        if match is None:
            identity = attrs.get("id") or attrs.get("class") or str({k: v for k, v in attrs.items() if is_hook(k)})
            errors.append(f"{filename}: removed/changed hook on <{tag}> {identity}")
        else:
            available.pop(match)

    prior_scripts = []
    added_inline = []
    original_inline_ids = {item["attrs"].get("id") for item in old.scripts if not item["attrs"].get("src")}
    for item in new.scripts:
        src = item["attrs"].get("src", "")
        if src and src in approved_functional_scripts:
            continue
        if src and Path(src.split("?", 1)[0]).name.startswith("ui-glass-"):
            continue
        if not src and item["attrs"].get("id") == "ui-glass-controls" and "ui-glass-controls" not in original_inline_ids:
            added_inline.append(item)
            if VISUAL_FORBIDDEN.search(item["text"]):
                errors.append(f"{filename}: visual inline block touches storage, network, or routing")
            continue
        prior_scripts.append(item)
    if old.scripts != prior_scripts:
        # Verify original <script> bytes, not parser's irrelevant surrounding state.
        raw_scripts = lambda source: re.findall(r"<script\\b[^>]*>[\\s\\S]*?</script\\s*>", source, re.I)
        if raw_scripts(before) != raw_scripts(after):
            errors.append(f"{filename}: original script order, attributes, or inline code changed")

    def policy(markup):
        meta = next((attrs for tag, attrs in markup.nodes if tag == "meta" and attrs.get("http-equiv", "").lower() == "content-security-policy"), None)
        if meta is None:
            return {}
        return {parts[0]: parts[1:] for directive in meta.get("content", "").split(";") if (parts := directive.split())}

    old_policy, new_policy = policy(old), policy(new)
    expected_policy = dict(old_policy)
    hashes = ["'sha256-" + base64.b64encode(hashlib.sha256(item["text"].encode("utf-8")).digest()).decode() + "'" for item in added_inline]
    if hashes:
        expected_policy["script-src"] = old_policy.get("script-src", []) + hashes
    if new_policy != expected_policy:
        errors.append(f"{filename}: CSP must preserve original restrictions and authorize only the exact ui-glass-controls SHA256")
    return errors, {"ids": len(old_ids), "hook_nodes": hook_count, "scripts": len(old.scripts), "new_ui_ids": len(new_ids), "new_inline_ui_blocks": len(added_inline), "inline_csp_sha256": hashes}


# This reviewed functional delta is admitted only as a complete exact base-to-candidate
# release, never by a generic flag, filename prefix, or failed test. Existing visual
# checks remain in force for all other changes.
FUNCTIONAL_CONTRACT_SHA256 = "d9ccf2ba4d6533e6587f5d02c2319e739823bf42348118a8fd0a00a24e666319"
FUNCTIONAL_BASE_SHA = "4e46755b47300522ebd62696981431fbe269c9ca"

def reviewed_functional_scope(sha, paths):
    reviewed = {
        FUNCTIONAL_BASE_SHA: (".github/ui-check/functional-r29.json", FUNCTIONAL_CONTRACT_SHA256),
        "fae9440b081078e3cc3e188c7e9398b6e313383c": (".github/ui-check/functional-r30.json", "d83dc5aad53f100adb59b196f6d798f9701e9ad421dddba0ded89592bfdabbed"),
    }.get(sha)
    if reviewed is None:
        return None
    p = ROOT / reviewed[0]
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest() != reviewed[1]:
        return None
    c = json.loads(p.read_bytes())
    if c.get("schema") != "STUDIOOS_EXACT_FUNCTIONAL_REVIEW_V1" or c.get("base") != sha:
        return None
    expected = set(c["files"]) | set(c["ci_support_paths"])
    changed = set(git("diff", "--name-only", sha, "HEAD").decode().splitlines())
    if changed != expected:
        return None
    for name, hashes in c["files"].items():
        old = git("rev-parse", f"{sha}:{name}").decode().strip() if name in paths else None
        path = ROOT / name
        if not path.is_file() or path.is_symlink() or old != hashes["old"]:
            return None
        new = git("hash-object", f"--path={name}", name).decode().strip()
        if new != hashes["new"]:
            return None
    return c

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default="origin/main", help="Git ref to protect (default: origin/main)")
    parser.add_argument("--json", type=Path, help="Optional machine-readable report path")
    args = parser.parse_args()
    sha = git("rev-parse", args.base).decode().strip()
    paths = git("ls-tree", "-r", "--name-only", sha).decode().splitlines()
    app_scripts = [p for p in paths if Path(p).suffix in {".js", ".mjs"} and not p.startswith((".github/", "tests/"))]
    html_files = [p for p in paths if p.endswith(".html")]
    functional = reviewed_functional_scope(sha, paths)
    errors = []
    protected = []
    stats = {"production_scripts": len(app_scripts), "html": {}, "literal_selector_calls": 0, "event_bindings": 0, "storage_references": 0}
    for name in app_scripts:
        path = ROOT / name
        old_hash = git("rev-parse", f"{sha}:{name}").decode().strip()
        if not path.is_file():
            errors.append(f"Protected runtime missing: {name}")
            continue
        new_hash = git("hash-object", f"--path={name}", name).decode().strip()
        metadata_only = name == "sw.js" and cache_version_only(
            normalized(git("show", f"{sha}:{name}").decode("utf-8")),
            normalized(path.read_text(encoding="utf-8")),
        ) and old_hash != new_hash
        if name == "ripasso/sw.js" and old_hash != new_hash:
            pattern = r'^const VERSION = "studioos-ripasso-[0-9]{12}";$'
            old_worker = normalized(git("show", f"{sha}:{name}").decode("utf-8"))
            new_worker = normalized(path.read_text(encoding="utf-8"))
            old_shell, old_count = re.subn(pattern, "CACHE_VERSION", old_worker, flags=re.M)
            new_shell, new_count = re.subn(pattern, "CACHE_VERSION", new_worker, flags=re.M)
            metadata_only = old_count == new_count == 1 and old_shell == new_shell
        presentation_only = name == "liquid.js" and lens_map_only(
            normalized(git("show", f"{sha}:{name}").decode("utf-8")),
            normalized(path.read_text(encoding="utf-8")),
        ) and old_hash != new_hash
        reviewed_ui_only = (name, old_hash, new_hash) in REVIEWED_UI_BLOBS
        reviewed_functional = bool(functional and name in functional["files"] and functional["files"][name] == {"old": old_hash, "new": new_hash})
        if old_hash != new_hash and not metadata_only and not presentation_only and not reviewed_ui_only and not reviewed_functional:
            errors.append(f"Protected runtime changed: {name}")
        protected.append({"path": name, "git_blob": old_hash, "unchanged": old_hash == new_hash, "cache_version_only": metadata_only, "presentation_lens_map_only": presentation_only, "reviewed_functional": reviewed_functional})
        text = path.read_text(encoding="utf-8")
        stats["literal_selector_calls"] += len(re.findall(r"(?:querySelector(?:All)?|getElementById|closest|matches|\$)\(\s*['\"]", text))
        stats["event_bindings"] += len(re.findall(r"\.addEventListener\s*\(|\.on(?:click|change|input|keydown)\s*=", text))
        stats["storage_references"] += len(re.findall(r"\b(?:localStorage|sessionStorage)\b", text))

    for name in html_files:
        if not (ROOT / name).is_file():
            errors.append(f"Original HTML missing: {name}")
            continue
        before = normalized(git("show", f"{sha}:{name}").decode("utf-8"))
        after = normalized((ROOT / name).read_text(encoding="utf-8"))
        unused_styles = []
        if name == "index.html":
            for style in ("interaction.css", "ios.css"):
                path = ROOT / style
                if path.is_file() and style in paths:
                    original = git("show", f"{sha}:{style}")
                    if path.read_bytes() == original and not re.sub(rb"/\*.*?\*/", b"", original, flags=re.S).strip():
                        unused_styles.append(style)
        ids = functional["new_dom_ids"] if functional and name == "index.html" else ()
        scripts = functional["new_scripts"] if functional and name == "index.html" else ()
        found, stat = check_markup(before, after, name, unused_styles, ids, scripts)
        errors.extend(found)
        stats["html"][name] = stat

    # A new visual-only module must not create a second application data path.
    # New test scripts are deliberately outside this check.
    added_scripts = [p for p in ROOT.glob("*.js") if p.name not in paths]
    for path in added_scripts:
        if functional and path.name in functional["new_scripts"] and path.name in functional["files"] and functional["files"][path.name]["old"] is None:
            continue  # Exact functional code is tested as application logic, not as a visual module.
        if path.name != "ui-glass-effects.js":
            errors.append(f"New production script is not an approved aesthetic asset: {path.name}")
        source = path.read_text(encoding="utf-8")
        if VISUAL_FORBIDDEN.search(source):
            errors.append(f"Visual module touches storage, network, or routing: {path.name}")

    report = {"ok": not errors, "base_ref": args.base, "base_sha": sha, "stats": stats, "reviewed_functional_release": bool(functional), "protected_scripts": protected, "errors": errors, "limits": "Source contracts only. Dynamic DOM, timer behavior, rendered layout, and authenticated Google sync require browser/integration checks."}
    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
