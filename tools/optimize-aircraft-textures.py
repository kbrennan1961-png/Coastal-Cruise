#!/usr/bin/env python3
"""Resize/re-encode baseColor textures extracted from aircraft GLBs."""
import sys, json, os
from PIL import Image

spec_path, out_path = sys.argv[1], sys.argv[2]
spec = json.load(open(spec_path))
results = {}
for item in spec:
    key = item['key']
    src = item['src']
    dst = item['dst']
    im = Image.open(src)
    w, h = im.size
    small_palette = h <= 8
    # Detect meaningful alpha (0..255 variation) or transparency metadata.
    has_alpha = False
    if im.mode in ('RGBA', 'LA') or 'transparency' in im.info:
        rgba = im.convert('RGBA')
        lo, hi = rgba.getchannel('A').getextrema()
        has_alpha = lo < 250
    # Cap dimensions for big photographic skins; palette strips stay untouched.
    if not small_palette and max(w, h) > 1024:
        scale = 1024.0 / max(w, h)
        im = im.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)
        w, h = im.size
    if has_alpha or small_palette:
        dst = os.path.splitext(dst)[0] + '.png'
        if im.mode == 'P' and small_palette:
            # Keep palette + transparency; optimize losslessly.
            im.save(dst, 'PNG', optimize=True)
        else:
            if im.mode != 'RGBA':
                im = im.convert('RGBA')
            im.save(dst, 'PNG', optimize=True)
        mime = 'image/png'
    else:
        dst = os.path.splitext(dst)[0] + '.jpg'
        im = im.convert('RGB')
        im.save(dst, 'JPEG', quality=82, optimize=True)
        mime = 'image/jpeg'
    results[key] = {'path': dst, 'mime': mime, 'width': w, 'height': h}
json.dump(results, open(out_path, 'w'))
