import { ValidationError } from "../errors";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const ACCEPTED: Record<string, { label: string; mimes: string[] }> = {
  pdf: { label: "PDF", mimes: ["application/pdf"] },
  docx: { label: "Word", mimes: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] },
  xlsx: { label: "Excel", mimes: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] },
  csv: { label: "CSV", mimes: ["text/csv", "application/vnd.ms-excel"] },
  txt: { label: "Text", mimes: ["text/plain"] },
  md: { label: "Text", mimes: ["text/markdown", "text/plain"] },
};

export function kindOf(filename: string): keyof typeof ACCEPTED | null {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  return ext in ACCEPTED ? (ext as keyof typeof ACCEPTED) : null;
}

/** Turns an uploaded file into plain text. Throws ValidationError for files we can't read. */
export async function extractText(bytes: Uint8Array, filename: string): Promise<string> {
  const kind = kindOf(filename);
  if (!kind) throw new ValidationError("Unsupported file type. Upload PDF, Word (.docx), Excel (.xlsx), CSV or text files.");
  // Check magic bytes so a renamed file can't slip through.
  const head = Buffer.from(bytes.slice(0, 5)).toString("latin1");
  if (kind === "pdf" && !head.startsWith("%PDF")) throw new ValidationError("This file isn't a valid PDF.");
  if ((kind === "docx" || kind === "xlsx") && !head.startsWith("PK")) throw new ValidationError(`This file isn't a valid ${ACCEPTED[kind].label} file.`);

  switch (kind) {
    case "pdf": {
      const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await pdfText(pdf, { mergePages: false });
      return (Array.isArray(text) ? text : [text]).join("\n\n");
    }
    case "docx": {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      return value;
    }
    case "xlsx": {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
      const out: string[] = [];
      wb.eachSheet((sheet) => {
        const rows: string[][] = [];
        sheet.eachRow((row) => rows.push((row.values as unknown[]).slice(1).map(cellText)));
        out.push(tableToText(sheet.name, rows));
      });
      return out.join("\n\n");
    }
    case "csv":
      return tableToText("", parseCsv(Buffer.from(bytes).toString("utf8")));
    default:
      return Buffer.from(bytes).toString("utf8");
  }
}

function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text) return o.text;
    if (o.result != null) return String(o.result);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

/** Price lists read best as "Header: value" lines, one row per line. */
function tableToText(title: string, rows: string[][]): string {
  const clean = rows.filter((r) => r.some((c) => c));
  if (!clean.length) return "";
  const [header, ...body] = clean;
  const lines = body.length
    ? body.map((r) => r.map((c, i) => (c ? `${header[i] || `Column ${i + 1}`}: ${c}` : "")).filter(Boolean).join(", "))
    : [header.join(", ")];
  return (title ? `${title}\n` : "") + lines.join("\n");
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}

/** Splits text into overlapping chunks of roughly `size` characters on paragraph and sentence boundaries. */
export function chunkText(text: string, size = 900, overlap = 150): string[] {
  const clean = text.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (!clean) return [];
  const parts = clean.split(/(?<=[.!?؟。])\s+|\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of parts) {
    if (p.length > size) {
      if (cur) { chunks.push(cur); cur = ""; }
      for (let i = 0; i < p.length; i += size - overlap) chunks.push(p.slice(i, i + size));
      continue;
    }
    if ((cur + " " + p).length > size && cur) {
      chunks.push(cur);
      cur = cur.slice(Math.max(0, cur.length - overlap)).replace(/^\S*\s/, "") + " " + p;
    } else cur = cur ? cur + " " + p : p;
  }
  if (cur) chunks.push(cur);
  return chunks.slice(0, 2000);
}
