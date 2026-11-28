"""Frame the registered character illustrations for small in-game portraits."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
# Left, top, and side on a guide scaled to 128 pixels high. Each square retains
# the particular headgear, face or equipment that identifies this character.
FRAMES = {
    "600": {
        "aj": (33, 2, 34),
        "arbadacarba": (23, 1, 37),
        "bam": (17, 3, 37),
        "benarc": (29, 5, 35),
        "bk": (42, 4, 43),
        "blackcoffee": (28, 3, 35),
        "cuddy": (20, 0, 39),
        "darren": (23, 0, 38),
        "dni": (28, 3, 39),
        "essex": (30, 2, 33),
        "flx": (22, 1, 48),
        "gadaj": (50, 3, 39),
        "jedai": (26, 2, 36),
        "leon": (36, 0, 36),
        "longy": (30, 0, 34),
        "madmunky": (25, 0, 39),
        "mhb": (21, 2, 37),
        "michael1011": (23, 3, 39),
        "morgs": (20, 0, 37),
        "mtoshi": (25, 3, 40),
        "nc": (26, 0, 37),
        "nind": (31, 0, 34),
        "proton": (21, 1, 39),
        "rootzoll": (25, 0, 40),
        "sat": (22, 4, 40),
        "shillie": (24, 0, 42),
        "snick": (24, 3, 40),
        "tal": (23, 0, 38),
        "tobo": (31, 0, 43),
        "tonichina": (26, 0, 34),
    },
    "street": {
        "bitblitboi": (48, 0, 30),
        "brainorb": (28, 21, 71),
        "farmer": (39, 6, 42),
        "franchovy": (22, 4, 32),
        "gigi": (36, 17, 23),
        "handpacker": (38, 73, 28),
        "honeybadger": (45, 4, 35),
        "jin": (23, 0, 38),
        "megatron": (43, 6, 38),
        "saltmonster": (40, 16, 43),
        "secrab": (1, 2, 123),
        "shadrach": (31, 0, 34),
    },
}


def build_portraits() -> None:
    """Resize each art-directed crop from its read-only source, keeping fine ink visible."""
    for collection, frames in FRAMES.items():
        target = "crew" if collection == "street" else collection
        for actor, (left, top, side) in frames.items():
            source = ROOT / "design/assets/cast" / collection / f"{actor}.webp"
            with Image.open(source) as original:
                # The crab source is a landscape plate. Centre the guide on its body.
                scale = original.height / 128
                offset = (original.width - original.height) / 2 if actor == "secrab" else 0
                box = (
                    left * scale + offset,
                    top * scale,
                    (left + side) * scale + offset,
                    (top + side) * scale,
                )
                image = original.convert("RGBA").resize((160, 160), Image.Resampling.LANCZOS, box)
            base = Image.new("RGB", image.size, "#393028")
            base.paste(image, mask=image.getchannel("A"))
            if actor in {"gadaj", "jedai", "leon"}:
                # These references have a checkerboard baked into their white backdrop.
                # Replace only neutral pixels connected to an edge, preserving pale fur.
                mask = Image.new("L", base.size)
                mask.putdata(
                    [
                        255 if min(rgb) > 213 and max(rgb) - min(rgb) < 14 else 0
                        for rgb in base.getdata()
                    ]
                )
                for pos in range(base.width):
                    for edge in [(0, pos), (pos, 0), (base.width - 1, pos), (pos, base.height - 1)]:
                        if mask.getpixel(edge) == 255:
                            ImageDraw.floodfill(mask, edge, 128)
                base.paste("#e9e0cf", mask=mask.point(lambda v: 255 if v == 128 else 0))
            if actor in {"bitblitboi", "morgs", "honeybadger", "michael1011"}:
                base = ImageEnhance.Brightness(base).enhance(1.16)
            base = base.filter(ImageFilter.UnsharpMask(radius=1, percent=75, threshold=3))
            path = ROOT / "apps/web/src/npc/portraits" / target / f"{actor}.webp"
            base.save(path, quality=83, method=6)


if __name__ == "__main__":
    build_portraits()
