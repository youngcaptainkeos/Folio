"""Generate a legacy PowerPoint fixture using the packaged converter."""
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from pptx import Presentation


if __name__ == "__main__":
    converter, destination = sys.argv[1:]
    deck = Path(destination).resolve()
    with TemporaryDirectory() as temporary:
        work = Path(temporary)
        source = work / deck.with_suffix(".pptx").name
        presentation = Presentation()
        slide = presentation.slides.add_slide(presentation.slide_layouts[0])
        slide.shapes.title.text = "Folio installer check"
        presentation.save(str(source))
        subprocess.run([
            str(Path(converter).resolve()), f"-env:UserInstallation={(work / 'profile').as_uri()}",
            "--headless", "--convert-to", "ppt:MS PowerPoint 97", "--outdir", str(deck.parent), str(source),
        ], check=True, timeout=120)
    with deck.open("rb") as file:
        if file.read(8) != bytes.fromhex("d0 cf 11 e0 a1 b1 1a e1"):
            raise ValueError(f"Expected a legacy PowerPoint presentation at {deck}")
