// Browser side of PDF import: loads pdf.js on demand and hands the positioned
// text to the parser in pdfImporter.ts. Kept apart from the parser so the
// tests (which read the fixture PDFs with pdf.js's Node build) and the app
// (which runs pdf.js in a web worker) share every line of parsing logic.
//
// The PDF never leaves the browser: pdf.js runs locally, the worker is served
// from this origin, and only the extracted text reaches the review screen.

import { PdfImportError, readPdfPages, type PdfjsLike, type PdfPageText } from "./pdfImporter";

let loader: Promise<PdfjsLike> | null = null;

// pdf.js is close to half a megabyte, so it is fetched the first time someone
// picks a PDF rather than on every app load.
function loadPdfjs(): Promise<PdfjsLike> {
  loader ??= (async () => {
    const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs as unknown as PdfjsLike;
  })();
  return loader;
}

// Loads pdf.js through `load` and reads the pages. Exported with the loader as a
// parameter so the tests can stand in a loader that fails.
export async function extractPdfPagesWith(load: () => Promise<PdfjsLike>, data: ArrayBuffer, onLoadFailed?: () => void): Promise<PdfPageText[]> {
  let pdfjs: PdfjsLike;
  try {
    pdfjs = await load();
  } catch {
    // A dropped connection, or a tab left open across a deploy so the old chunk is gone.
    // Forget the failed load so the next try fetches again instead of failing forever.
    onLoadFailed?.();
    throw new PdfImportError("The PDF reader didn’t load. Check your connection and try again. If it keeps happening, reload the page.", "reader_load");
  }
  return readPdfPages(pdfjs, data);
}

export function extractPdfPages(data: ArrayBuffer): Promise<PdfPageText[]> {
  return extractPdfPagesWith(loadPdfjs, data, () => {
    loader = null;
  });
}
