"""Export launcher densities from the generated artwork; no creative image edits.

Run with Python and Pillow. Source art stays intact in assets/branding/.
"""
from pathlib import Path
import math
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / 'assets' / 'branding'
RES = ROOT / 'apps' / 'web' / 'android' / 'app' / 'src' / 'main' / 'res'
BACKGROUND = '#FFF0D8'


def export():
    source = Image.open(BRAND / 'app-icon-source.png').convert('RGBA')
    alpha = source.getchannel('A')
    if alpha.getextrema()[0] != 0:
        raise ValueError('Icon foreground must have a transparent background.')
    # Ignore near-transparent generation residue when finding the visual bounds.
    art = source.crop(alpha.point(lambda value: 255 if value >= 8 else 0).getbbox())
    # Keep the real silhouette inside a 64dp circle, within Android's 66dp safe zone.
    cx, cy = art.width / 2, art.height / 2
    radius = math.sqrt(max(
        (i % art.width - cx) ** 2 + (i // art.width - cy) ** 2
        for i, value in enumerate(art.getchannel('A').tobytes()) if value >= 8
    ))
    scale = 320 / radius
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.Resampling.LANCZOS)
    foreground = Image.new('RGBA', (1080, 1080))
    foreground.alpha_composite(art, ((1080 - art.width) // 2, (1080 - art.height) // 2))
    foreground.save(BRAND / 'app-icon-foreground.png', optimize=True)

    # The launcher displays the central 72dp viewport of the 108dp adaptive layers.
    face = foreground.crop((180, 180, 900, 900))
    square = Image.new('RGBA', face.size)
    ImageDraw.Draw(square).rounded_rectangle((0, 0, 719, 719), radius=144, fill=BACKGROUND)
    square.alpha_composite(face)
    circle = Image.new('RGBA', face.size)
    ImageDraw.Draw(circle).ellipse((0, 0, 719, 719), fill=BACKGROUND)
    circle.alpha_composite(face)

    public = ROOT / 'apps' / 'web' / 'public'
    public.mkdir(exist_ok=True)
    square.resize((512, 512), Image.Resampling.LANCZOS).save(public / 'app-icon.png', optimize=True)
    square.resize((180, 180), Image.Resampling.LANCZOS).save(public / 'apple-touch-icon.png', optimize=True)
    square.resize((48, 48), Image.Resampling.LANCZOS).save(public / 'favicon.png', optimize=True)
    for density, factor in [('mdpi', 1), ('hdpi', 1.5), ('xhdpi', 2), ('xxhdpi', 3), ('xxxhdpi', 4)]:
        target = RES / f'mipmap-{density}'
        target.mkdir(exist_ok=True)
        foreground.resize((round(108 * factor), round(108 * factor)), Image.Resampling.LANCZOS).save(target / 'ic_launcher_foreground.png', optimize=True)
        square.resize((round(48 * factor), round(48 * factor)), Image.Resampling.LANCZOS).save(target / 'ic_launcher.png', optimize=True)
        circle.resize((round(48 * factor), round(48 * factor)), Image.Resampling.LANCZOS).save(target / 'ic_launcher_round.png', optimize=True)
    square.resize((512, 512), Image.Resampling.LANCZOS).save(BRAND / 'app-icon.png', optimize=True)
    circle.resize((512, 512), Image.Resampling.LANCZOS).save(BRAND / 'app-icon-round.png', optimize=True)
    print('Exported adaptive foreground, five launcher densities, round icon and web icons.')


if __name__ == '__main__':
    export()
