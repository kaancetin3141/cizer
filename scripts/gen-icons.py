# Çizer masaüstü (Tauri) ikon üretimi: icon.png (1024) + icon.ico (çoklu boyut)
# Tasarım: koyu yuvarlatılmış kare üzerine CAD süpürme işareti — turuncu daire,
# merkeze elmas (snap işareti) ve dört yönde kerteriz çizgileri.
from PIL import Image, ImageDraw

S = 1024
BG = (33, 38, 46)        # koyu arduvaz
BG2 = (24, 28, 34)       # hafif koyu kenar tonu
ORANGE = (242, 163, 60)  # vurgu
WHITE = (232, 236, 242)  # çelik beyazı
GREY = (154, 167, 181)

img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)

# yuvarlatılmış kare zemin (tam kare + alfa köşeleri)
d.rounded_rectangle([0, 0, S - 1, S - 1], radius=200, fill=BG)
# iç kenar çerçevesi
d.rounded_rectangle([28, 28, S - 29, S - 29], radius=176, outline=BG2, width=10)

cx, cy = S // 2, S // 2

# dört yönde kerteriz çizgileri (dairenin dışında)
tick = 84
for (x1, y1, x2, y2) in [
    (cx, cy - 330, cx, cy - 330 + tick),  # kuzey
    (cx, cy + 330 - tick, cx, cy + 330),  # güney
    (cx - 330, cy, cx - 330 + tick, cy),  # batı
    (cx + 330 - tick, cy, cx + 330, cy),  # doğu
]:
    d.line([(x1, y1), (x2, y2)], fill=WHITE, width=30)

# süpürme daireleri (compass)
d.ellipse([cx - 260, cy - 260, cx + 260, cy + 260], outline=ORANGE, width=44)
d.ellipse([cx - 176, cy - 176, cx + 176, cy + 176], outline=GREY, width=14)

# merkezde 45° döndürülmüş kare (elmas = snap noktası)
r = 132
diamond = [(cx, cy - r), (cx + r, cy), (cx, cy + r), (cx - r, cy)]
d.polygon(diamond, fill=ORANGE)

# elmasın ortasında küçük beyaz nokta
d.ellipse([cx - 26, cy - 26, cx + 26, cy + 26], fill=WHITE)

# --- kaydet ---
out = "/home/z/my-project/cizer/packages/desktop/src-tauri/icons"
import os

os.makedirs(out, exist_ok=True)
img.save(f"{out}/icon.png", "PNG")

# Windows .ico: 256..16 çoklu boyut
sizes = [256, 128, 64, 48, 32, 16]
icons = [img.resize((s, s), Image.LANCZOS) for s in sizes]
icons[0].save(
    f"{out}/icon.ico",
    format="ICO",
    sizes=[(s, s) for s in sizes],
    append_images=icons[1:],
)
print("OK:", out, "-> icon.png + icon.ico")
