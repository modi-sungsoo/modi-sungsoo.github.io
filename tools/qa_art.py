"""Optional Pillow check for RGBA revisions; no asset writes."""
import argparse
import json
import sys

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("image")
    p.add_argument("--size", nargs=2, type=int, metavar=("WIDTH","HEIGHT"), required=True)
    p.add_argument("--reference", help="Approved original; require identical pixels outside white mask")
    p.add_argument("--mask", help="Grayscale PNG; white/nonzero pixels may change")
    p.add_argument("--clear-edge", action="store_true", help="Require zero alpha along canvas border")
    a = p.parse_args()
    if bool(a.reference) != bool(a.mask):
        p.error("--reference and --mask must be used together")
    try:
        from PIL import Image, ImageChops, ImageOps
    except ImportError:
        print("UNABLE: Pillow unavailable", file=sys.stderr)
        return 2
    try:
        with Image.open(a.image) as src:
            im = src.convert("RGBA")
        w, h = im.size
        if (w, h) != tuple(a.size):
            print(json.dumps({"status":"FAIL","size":[w,h],"expected":a.size}))
            return 1
        alpha = im.getchannel("A")
        border = sum(bool(alpha.getpixel((x,y))) for x,y in
                     ({(x,y) for x in range(w) for y in (0,h-1)} |
                      {(x,y) for y in range(h) for x in (0,w-1)}))
        outside = None
        if a.reference:
            with Image.open(a.reference) as src:
                ref = src.convert("RGBA")
            with Image.open(a.mask) as src:
                mask = src.convert("L")
            if ref.size != im.size or mask.size != im.size:
                print(json.dumps({"status":"FAIL","reason":"reference/mask size mismatch"}))
                return 1
            diff = ImageChops.difference(im, ref).split()
            any_change = ImageChops.lighter(ImageChops.lighter(diff[0],diff[1]),
                                            ImageChops.lighter(diff[2],diff[3]))
            allowed = mask.point(lambda n:255 if n else 0)
            outside = sum(ImageChops.multiply(any_change,ImageOps.invert(allowed)).histogram()[1:])
        bad = bool(outside) or (a.clear_edge and border > 0)
        print(json.dumps({"status":"FAIL" if bad else "PASS","size":[w,h],
                          "nontransparent_border_pixels":border,"changed_outside_mask":outside}))
        return int(bad)
    except (OSError, ValueError) as exc:
        print(f"UNABLE: {exc}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    sys.exit(main())
