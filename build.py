"""Baut dist/ha-moon-cards.js: eine einzige Datei mit allen Moon-Karten.

Aufruf:  python build.py
Quellen liegen in src/. ha-moon-common.js kommt zuerst (ohne export), jede Karte
wird in einen eigenen Block { … } gelegt, damit gleichnamige Konstanten nicht kollidieren.
"""
import re
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT / "dist" / "ha-moon-cards.js"

CARDS = [
    "history", "solar", "chart", "consumption", "flow", "devices", "appliance", "vehicle", "entities", "temperature", "weather", "stat-tiles", "camera", "people", "waste", "media-player", "popup",
]

IMPORT_RE = re.compile(r'^import\s*\{[^}]*\}\s*from\s*"[^"]+";\s*$', re.M | re.S)


def main():
    common = (SRC / "ha-moon-common.js").read_text(encoding="utf-8")
    version = re.search(r'export const VERSION = "([^"]+)"', common).group(1)
    common = re.sub(r"^export (const|function|class) ", r"\1 ", common, flags=re.M)
    if re.search(r"^export ", common, re.M):
        raise SystemExit("ha-moon-common.js: unbekannter export")

    parts = [
        f"/* HA Moon Cards v{version} – gebaut aus src/ mit build.py, nicht direkt bearbeiten */\n",
        common.rstrip() + "\n",
    ]
    for name in CARDS:
        src = (SRC / f"ha-moon-{name}-card.js").read_text(encoding="utf-8")
        body, n = IMPORT_RE.subn("", src)
        if n != 1:
            raise SystemExit(f"ha-moon-{name}-card.js: erwartet genau einen Import, gefunden {n}")
        if re.search(r"^(import|export) ", body, re.M):
            raise SystemExit(f"ha-moon-{name}-card.js: weiterer import/export")
        parts.append(f"\n/* ======== ha-moon-{name}-card ======== */\n{{\n{body.strip()}\n}}\n")

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text("".join(parts), encoding="utf-8", newline="\n")
    print(f"{OUT.relative_to(ROOT)}  v{version}  ({OUT.stat().st_size // 1024} KB, {len(CARDS)} Karten)")


if __name__ == "__main__":
    main()
