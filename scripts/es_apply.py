#!/usr/bin/env python3
"""Add Spanish translations to data/i18n.json, the file the GitHub copy reads in Spanish mode.

Usage: python3 -I scripts/es_apply.py <translations.json> data/i18n.json

<translations.json> is {"English text exactly as scripts/es_missing.js listed it": "Texto en español", ...}.
Each entry is stored under the same key the page computes (i18n.js `key`): FNV-1a over the text's UTF-16 code
units, as 8 hex digits, then "-" and the text's length. Entries whose Spanish is empty or equal to the English
are skipped. Existing entries are kept unless the same English text is given again.
"""
import json, os, sys


def key(t):
    units = t.encode("utf-16-le")
    h = 0x811C9DC5
    for i in range(0, len(units), 2):
        h ^= units[i] | (units[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return "%08x-%d" % (h, len(units) // 2)


def main():
    src, dest = sys.argv[1], sys.argv[2]
    new = json.load(open(src, encoding="utf-8"))
    cur = {"es": {}}
    if os.path.exists(dest):
        cur = json.load(open(dest, encoding="utf-8"))
        cur.setdefault("es", {})
    added = 0
    for en, es in new.items():
        if not isinstance(en, str) or not isinstance(es, str) or not es.strip() or es == en:
            continue
        k = key(en)
        if cur["es"].get(k) != es:
            cur["es"][k] = es
            added += 1
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(cur, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{added} added or changed, {len(cur['es'])} translations in {dest}")


if __name__ == "__main__":
    main()
