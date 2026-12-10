"""Gelistirici yardimcisi: en.ts / tr.ts sozluklerine anahtar ekler.

Kullanim: python scripts/i18n-add.py <json-dosyasi>
JSON: { "anahtar": ["English", "Turkce"], ... }
Mevcut bir anahtar tekrar verilirse degeri guncellenir.
"""
import json
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'shared' / 'i18n'
entries = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8'))
BACKSLASH = chr(92)
QUOTE = chr(39)


def esc(value: str) -> str:
    escaped = (
        value.replace(BACKSLASH, BACKSLASH * 2)
        .replace(QUOTE, BACKSLASH + QUOTE)
        .replace(chr(10), BACKSLASH + 'n')
    )
    return QUOTE + escaped + QUOTE


for idx, name in ((0, 'en.ts'), (1, 'tr.ts')):
    path = root / name
    text = path.read_text(encoding='utf-8')
    for key, values in entries.items():
        line = f"  {esc(key)}: {esc(values[idx])},"
        pattern = re.compile(r"^  " + re.escape(esc(key)) + r": .*,$", re.M)
        if pattern.search(text):
            text = pattern.sub(lambda _m: line, text)
        else:
            text = text.replace('  // @@KEYS@@', line + '\n  // @@KEYS@@')
    path.write_text(text, encoding='utf-8', newline=chr(10))
print(f'{len(entries)} keys written')
