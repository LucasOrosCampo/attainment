import { copyFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument, OPS, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import Tesseract from "tesseract.js";
import { maxPages, type PageText, type ImportError } from "@attainment/core/documents";

const [, , file, temp, mode] = process.argv;
// PDF.js requires a final forward slash on every platform, including Windows.
const pdfRoot = fileURLToPath(new URL("../", import.meta.resolve("pdfjs-dist"))).replaceAll("\\", "/");

async function recognizer() {
  const languages = ["spa", "eng"];
  for (const language of languages) {
    const name = language + ".traineddata.gz";
    const source = import.meta.resolve(`@tesseract.js-data/${language}/4.0.0_best_int/${name}`);
    await copyFile(new URL(source), join(temp, name));
  }
  return Tesseract.createWorker(languages, Tesseract.OEM.LSTM_ONLY, { langPath: temp, cacheMethod: "none" });
}

async function nativeText(page: PDFPageProxy) {
  const { items } = await page.getTextContent();
  return items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("").trim();
}

// A scan can have a small native header or page number.
async function needsOcr(page: PDFPageProxy, text: string) {
  if (!text || mode === "all") return true;
  if (text.length >= 100) return false;
  const ops = await page.getOperatorList();
  return ops.fnArray.some(code => code === OPS.paintImageXObject || code === OPS.paintInlineImageXObject);
}

async function recognize(page: PDFPageProxy, worker: Tesseract.Worker) {
  const { width, height } = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 3200 / Math.max(width, height), Math.sqrt(6_000_000 / (width * height)));
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
  const result = await worker.recognize(canvas.toBuffer("image/png"));
  return result.data.text.trim();
}

async function extract(): Promise<PageText[] | ImportError> {
  const task = getDocument({
    data: new Uint8Array(await readFile(file)), stopAtErrors: true, verbosity: 0,
    cMapUrl: pdfRoot + "cmaps/", cMapPacked: true,
    standardFontDataUrl: pdfRoot + "standard_fonts/", wasmUrl: pdfRoot + "wasm/",
  });
  let worker: Tesseract.Worker | undefined;
  try {
    const pdf = await task.promise;
    if (pdf.numPages > maxPages) return "limit";
    const pages: PageText[] = [];
    let length = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const native = await nativeText(page);
      let result: PageText = { source: "pdf", text: native };
      if (await needsOcr(page, native)) {
        worker ??= await recognizer();
        const text = await recognize(page, worker);
        if (!native || (text && (mode === "all" || text.length > native.length))) result = { source: "ocr", text };
      }
      length += result.text.length;
      if (length > 8_000_000) return "limit";
      pages.push(result);
      page.cleanup();
    }
    return pages;
  } finally {
    await worker?.terminate();
    await task.destroy();
  }
}

const result = await extract().catch(error => {
  if (error.name === "PasswordException") return "encrypted";
  if (error.name === "InvalidPDFException" || error.name === "FormatError") return "invalid";
  return "failed";
});
process.send!(result, () => process.exit(0));
