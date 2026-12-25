#!/usr/bin/env python3
"""Shorten the supplied hospital sign's support frame, preserving its face."""
import base64
import os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SOURCE = os.path.join(ROOT, 'assets', 'ui', 'harbor-general-sign.png')
OUTPUT = os.path.join(ROOT, 'assets', 'ui', 'harbor-general-sign-short-legs.png')
OUT_JS = os.path.join(ROOT, 'js', 'HarborGeneralSignAssets.js')


def main():
    im = Image.open(SOURCE).convert('RGBA')
    # The supplied board ends at 48.8% of the processed image. Keep that region
    # unchanged and compress only the lattice/catwalk/legs to 45% of their height.
    split = int(round(im.height * 0.488))
    face = im.crop((0, 0, im.width, split))
    legs = im.crop((0, split, im.width, im.height))
    legs = legs.resize((im.width, int(round(legs.height * 0.45))), Image.LANCZOS)
    out = Image.new('RGBA', (im.width, split + legs.height), (255, 255, 255, 0))
    out.paste(face, (0, 0))
    out.paste(legs, (0, split))
    out.save(OUTPUT, optimize=True)
    with open(OUTPUT, 'rb') as f:
        uri = 'data:image/png;base64,' + base64.b64encode(f.read()).decode('ascii')
    body = '/* Embedded Harbor General sign with shortened roof-mount supports. */\n'
    body += '(function () {\n  \'use strict\';\n  const CC = window.CC = window.CC || {};\n'
    body += '  CC.HarborGeneralSignTexture = "' + uri + '";\n})();\n'
    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write(body)
    print('wrote', OUTPUT, out.size, 'aspect', out.width / out.height)
    print('plane height at 20m width:', 20 * out.height / out.width)


if __name__ == '__main__':
    main()
