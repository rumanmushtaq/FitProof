import "server-only";
import { AppError } from "@/lib/result";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type DocKind = "pdf" | "docx";

/** Identify by magic bytes, never by extension or client-provided MIME. */
export function sniff(buf: Uint8Array): DocKind | null {
  if (buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d) return "pdf";
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return "docx";
  return null;
}

/** Extract plain text from an untrusted PDF/DOCX. No macros, scripts or embedded objects are executed. */
export async function extractText(buf: Uint8Array): Promise<{ kind: DocKind; text: string }> {
  if (buf.byteLength > MAX_UPLOAD_BYTES) throw new AppError("VALIDATION", "File is larger than 5 MB.");
  const kind = sniff(buf);
  if (!kind) throw new AppError("VALIDATION", "Only PDF and DOCX files are supported.");
  let text = "";
  try {
    if (kind === "pdf") {
      // pdfjs legacy build: runs on Node 20+ (the modern build needs Node 22's global Iterator).
      // Evaluation and font loading are disabled: the PDF is treated as data only.
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      // pdfjs loads its worker with a computed import path, which Vercel's file tracing misses
      // ("Cannot find module .../pdf.worker.mjs"). Importing it here gets it bundled, and pdfjs
      // uses globalThis.pdfjsWorker instead of loading the file itself.
      const g = globalThis as { pdfjsWorker?: unknown };
      g.pdfjsWorker ??= await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false }).promise;
      const pages: string[] = [];
      for (let i = 1; i <= Math.min(doc.numPages, 20); i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        pages.push(content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : "") : "")).join(""));
      }
      await doc.destroy();
      text = pages.join("\n");
    } else {
      const mammoth = await import("mammoth");
      const res = await mammoth.extractRawText({ buffer: Buffer.from(buf) });
      text = res.value;
    }
  } catch (e) {
    console.warn(`[extractText] ${kind} parse failed:`, e instanceof Error ? e.message : e);
    throw new AppError("VALIDATION", `Could not read this ${kind.toUpperCase()}. It may be corrupted or password-protected.`);
  }
  text = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 50) {
    throw new AppError("VALIDATION", "Almost no text could be extracted. If this is a scanned document, paste the text instead.");
  }
  return { kind, text };
}
