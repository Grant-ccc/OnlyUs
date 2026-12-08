"""Refresh local prototype CSS/JS URLs after edits to prevent mixed cached versions."""
from pathlib import Path
import hashlib
import re

root = Path(__file__).resolve().parents[1] / 'prototypes' / 'only-us-v1'
pattern = re.compile(r'((?:src|href)=")([^"?#]+\.(?:css|js))(?:\?[^"#]*)?("\s)')
for page in sorted(root.glob('*.html')):
    original = page.read_text(encoding='utf-8')
    def stamp(match):
        asset = root / match.group(2)
        if not asset.is_file():
            return match.group(0)
        digest = hashlib.sha256(asset.read_bytes()).hexdigest()[:12]
        return f'{match.group(1)}{match.group(2)}?v={digest}{match.group(3)}'
    updated = pattern.sub(stamp, original)
    if updated != original:
        page.write_text(updated, encoding='utf-8')
        print(f'Updated {page.name}')
