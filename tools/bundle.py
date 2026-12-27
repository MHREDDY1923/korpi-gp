#!/usr/bin/env python3
"""Packs the game into one HTML file:  python3 tools/bundle.py"""
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
read = lambda p: (root / p).read_text(encoding='utf-8')


def script(m):
    code = re.sub(r'</(script)', r'<\\/\1', read(m.group(1)), flags=re.I)
    return '<!-- ===== %s ===== -->\n<script>\n%s\n</script>' % (m.group(1), code)


page = read('index.html')
page, n = re.subn(r'<link[^>]*href="style\.css"[^>]*>', lambda m: '<style>\n' + read('style.css') + '\n</style>', page)
assert n == 1, 'style.css link not found'
page, n = re.subn(r'<script src="(js/[\w.]+)"></script>', script, page)
assert n and 'src="js/' not in page, 'a script was not packed'
(root / 'korpi-gp.html').write_text(page, encoding='utf-8')
print('korpi-gp.html: %d scripts, %d bytes' % (n, len(page.encode())))
