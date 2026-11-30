"""Gera media/icon.png (128x128) a partir de um frame de media/gato-dancando.webm.

Uso: python scripts/make-icon.py [segundo]   (padrão: 1.0)
Requer ffmpeg no PATH e Pillow (pip install pillow).
"""
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parent.parent
src = root / "media" / "gato-dancando.webm"
dst = root / "media" / "icon.png"
second = sys.argv[1] if len(sys.argv) > 1 else "1"

with tempfile.TemporaryDirectory() as tmp:
    frame = Path(tmp) / "frame.png"
    # -c:v libvpx-vp9 antes do -i: o decodificador nativo do ffmpeg descarta o canal alfa.
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-c:v", "libvpx-vp9", "-ss", second,
         "-i", str(src), "-frames:v", "1", str(frame)],
        check=True,
    )
    img = Image.open(frame).convert("RGBA")

bbox = img.getbbox()  # recorta a borda transparente
if bbox:
    img = img.crop(bbox)
img.thumbnail((128, 128), Image.LANCZOS)
canvas = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
canvas.paste(img, ((128 - img.width) // 2, (128 - img.height) // 2), img)
canvas.save(dst)
print(f"Ícone salvo em {dst} (frame em {second}s)")
