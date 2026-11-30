"""Render the shared Folio icon into native packaging formats."""
import os
from pathlib import Path

os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")

from PIL import Image
from PySide6.QtCore import QRectF, Qt
from PySide6.QtGui import QGuiApplication, QImage, QPainter
from PySide6.QtSvg import QSvgRenderer


def main():
    app = QGuiApplication([])
    root = Path(__file__).resolve().parents[1]
    output = root / "build" / "icons"
    output.mkdir(parents=True, exist_ok=True)
    svg = QSvgRenderer(str(root / "ui" / "icon.svg"))
    if not svg.isValid():
        raise ValueError("The Folio icon could not be loaded.")
    image = QImage(1024, 1024, QImage.Format.Format_ARGB32)
    image.fill(Qt.GlobalColor.transparent)
    painter = QPainter(image)
    painter.setRenderHint(QPainter.RenderHint.Antialiasing)
    svg.render(painter, QRectF(0, 0, image.width(), image.height()))
    painter.end()
    png = output / "folio.png"
    if not image.save(str(png)):
        raise OSError(f"Could not save {png}")
    with Image.open(png) as icon:
        icon.save(output / "folio.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
        icon.save(output / "folio.icns")


if __name__ == "__main__":
    main()
