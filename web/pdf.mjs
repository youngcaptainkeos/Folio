import {getDocument, GlobalWorkerOptions, Util} from "./pdfjs/pdf.mjs";

const asset = path => new URL(path, import.meta.url).href;
GlobalWorkerOptions.workerSrc = asset("pdfjs/pdf.worker.mjs");

export async function openPdf(file, onPassword) {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: asset("pdfjs/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: asset("pdfjs/standard_fonts/"),
    iccUrl: asset("pdfjs/iccs/"),
    wasmUrl: asset("pdfjs/wasm/"),
    isEvalSupported: false
  });
  task.onPassword = (updatePassword, reason) => {
    const password = onPassword?.(reason);
    if (password) updatePassword(password);
    else void task.destroy();
  };
  return task.promise;
}

export async function textForPage(page, viewport) {
  const {items} = await page.getTextContent();
  let line = 0;
  let previousY;
  const words = [];
  for (const item of items) {
    if (!("str" in item)) continue;
    const [, , x3, y3, x, y] = Util.transform(viewport.transform, item.transform);
    const height = Math.hypot(x3, y3) || item.height * viewport.scale;
    if (previousY !== undefined && Math.abs(y - previousY) > height * .55) line++;
    previousY = item.hasEOL ? undefined : y;
    const width = item.width * viewport.scale;
    if (height && width && item.str.length) {
      for (const match of item.str.matchAll(/\S+/gu)) {
        const start = item.dir === "rtl"
          ? item.str.length - match.index - match[0].length
          : match.index;
        words.push([match[0], (x + width * start / item.str.length) / viewport.width,
          (y - height) / viewport.height, width * match[0].length / item.str.length / viewport.width,
          height / viewport.height, line]);
      }
    }
    if (item.hasEOL) line++;
  }
  return {words, text: items.map(item => item.str || "").join(" ")};
}

export async function renderPage(pdf, number, resolution) {
  const page = await pdf.getPage(number);
  const size = page.getViewport({scale: 1});
  const viewport = page.getViewport({scale: resolution / Math.max(size.width, size.height)});
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const {words} = await textForPage(page, viewport);
  try {
    await page.render({canvas, canvasContext: canvas.getContext("2d"), viewport}).promise;
    return {image: canvas.toDataURL("image/png"), words, width: canvas.width, height: canvas.height};
  } finally {
    canvas.width = canvas.height = 0;
    page.cleanup();
  }
}
