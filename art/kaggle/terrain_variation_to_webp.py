"""Convert the Round 129 Kaggle terrain PNGs into the three shipped WebP maps.

The terrain job (art/kaggle/terrain_variation.py) writes albedo, normal and
roughness PNGs on Kaggle; the preview image and JSON report are evidence and
never ship. WebP at quality 90, lossless False keeps these 1024x1024 maps small
enough for the browser preview without touching the downloaded originals.

The input and output directories are arguments so this note can be rerun
against any download location:

    python3 art/kaggle/terrain_variation_to_webp.py INPUT_DIR OUTPUT_DIR

Fully procedural source art; no outside images or datasets to license.
"""

import os
import sys

from PIL import Image

MAPS = ("terrain_albedo", "terrain_normal", "terrain_rough")


def main(input_dir, output_dir):
    """Convert the three maps and print each source and WebP byte size."""
    for name in MAPS:
        source = os.path.join(input_dir, name + ".png")
        target = os.path.join(output_dir, "terrain_v3_" + name[8:] + ".webp")
        with Image.open(source) as image:
            image.save(target, "WEBP", quality=90, lossless=False)
        print(
            "{}: {} PNG bytes -> {} WebP bytes".format(
                os.path.basename(target),
                os.path.getsize(source),
                os.path.getsize(target),
            )
        )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: terrain_variation_to_webp.py INPUT_DIR OUTPUT_DIR")
    main(sys.argv[1], sys.argv[2])
