from pathlib import Path
from PIL import Image, ImageDraw

output = Path(__file__).resolve().parent / "baros.ico"
size = 256
image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((8, 8, 248, 248), radius=58, fill=(20, 20, 22, 255))
draw.ellipse((30, 30, 88, 88), fill=(255, 103, 13, 255))
for index, width in enumerate((132, 96, 116)):
    y = 102 + index * 36
    draw.rounded_rectangle((48, y, 48 + width, y + 14), radius=7, fill=(247, 250, 252, 255))
image.save(output, format="ICO", sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print(output)
