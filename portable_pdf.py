"""PDFium renderer used by the Windows and macOS editions."""
import base64
from contextlib import closing
from functools import lru_cache
from io import BytesIO
import threading

@lru_cache(maxsize=1)
def pdfium():
    # Loading the native renderer can wait until the first document is opened.
    import pypdfium2
    return pypdfium2

# PDFium does not allow concurrent use, even for different documents.
pdf_lock = threading.Lock()


def page_sizes(source):
    with pdf_lock, closing(pdfium().PdfDocument(source)) as pdf:
        return [pdf.get_page_size(index) for index in range(len(pdf))]


def page_texts(source):
    with pdf_lock:
        pdf = pdfium().PdfDocument(source)
    try:
        with pdf_lock:
            total = len(pdf)
        pages = []
        for index in range(total):
            with pdf_lock, closing(pdf[index]) as page, closing(page.get_textpage()) as text:
                pages.append(text.get_text_bounded())
        return pages
    finally:
        with pdf_lock:
            pdf.close()


def page_words(page, bitmap):
    converter = bitmap.get_posconv(page)
    words, letters, boxes = [], [], []
    line = 0

    def finish_word():
        if boxes:
            left, bottom, right, top = zip(*boxes)
            x1, y1, x2, y2 = min(left), min(bottom), max(right), max(top)
            points = [converter.to_bitmap(x, y) for x in (x1, x2) for y in (y1, y2)]
            xs, ys = zip(*points)
            x, y = max(0, min(xs)), max(0, min(ys))
            width = min(bitmap.width, max(xs)) - x
            height = min(bitmap.height, max(ys)) - y
            if width > 0 and height > 0:
                words.append(["".join(letters), x / bitmap.width, y / bitmap.height,
                              width / bitmap.width, height / bitmap.height, line])
        letters.clear()
        boxes.clear()

    with closing(page.get_textpage()) as text:
        for index in range(text.count_chars()):
            char = text.get_text_range(index, 1, errors="replace")
            if char.isspace():
                finish_word()
                line += int("\n" in char)
            elif char:
                try:
                    boxes.append(text.get_charbox(index))
                except pdfium().PdfiumError:
                    continue
                letters.append(char)
        finish_word()
    return words


@lru_cache(maxsize=12)
def render_page(source, signature, number, resolution):
    with pdf_lock, closing(pdfium().PdfDocument(source)) as pdf, closing(pdf[number - 1]) as page:
        scale = resolution / max(page.get_size())
        with closing(page.render(scale=scale)) as bitmap:
            buffer = BytesIO()
            bitmap.to_pil().save(buffer, format="PNG")
            return {"image": "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii"),
                    "width": bitmap.width, "height": bitmap.height, "words": page_words(page, bitmap)}
