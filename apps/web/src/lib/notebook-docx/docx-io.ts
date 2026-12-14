import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { todayVN } from "@notebook/shared";
import { type Block, type Notebook, dayHeading, taskLine } from "./format";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Đọc các đoạn văn của file .docx (bỏ chữ gạch ngang, giữ xuống dòng trong đoạn). */
export async function readDocxBlocks(file: Blob): Promise<Block[]> {
  const zip = await JSZip.loadAsync(file);
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("This file is not a valid .docx document.");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const blocks: Block[] = [];
  const paras = doc.getElementsByTagNameNS(W, "p");
  for (const p of Array.from(paras)) {
    // Đoạn nằm trong bảng: đọc như đoạn thường (mỗi ô một đoạn)
    const style = p.getElementsByTagNameNS(W, "pStyle")[0]?.getAttributeNS(W, "val") ?? "";
    let text = "";
    for (const r of Array.from(p.getElementsByTagNameNS(W, "r"))) {
      if (r.getElementsByTagNameNS(W, "strike").length) continue;
      for (const n of Array.from(r.childNodes)) {
        if (!(n instanceof Element)) continue;
        if (n.localName === "t") text += n.textContent ?? "";
        else if (n.localName === "br" || n.localName === "cr") text += "\n";
        else if (n.localName === "tab") text += "\t";
      }
    }
    blocks.push({ style, text });
  }
  return blocks;
}

const lines = (text: string) => {
  const parts = text.split("\n");
  return parts.map((t, i) => new TextRun({ text: t, break: i > 0 ? 1 : 0 }));
};

export async function buildDocx(nb: Notebook, title: string): Promise<Blob> {
  const children: Paragraph[] = [new Paragraph({ text: title, heading: HeadingLevel.TITLE })];
  const section = (s: string) =>
    new Paragraph({ children: [new TextRun({ text: s, bold: true })], spacing: { before: 120 } });

  for (const d of nb.days) {
    children.push(new Paragraph({ text: dayHeading(d.date), heading: HeadingLevel.HEADING_1 }));
    children.push(section("[TODO]"));
    for (const t of d.tasks) children.push(new Paragraph({ text: taskLine(t, d.date < todayVN()) }));
    children.push(section("[LOG]"));
    for (const e of d.entries) children.push(new Paragraph({ children: lines(`${e.time}  ${e.text}`) }));
    children.push(section("[REVIEW]"));
    for (const para of d.review.split(/\n{2,}/)) if (para.trim()) children.push(new Paragraph({ children: lines(para) }));
  }

  if (nb.notes.length) {
    children.push(new Paragraph({ text: "MONTHLY SUMMARIES", heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
    for (const n of nb.notes) {
      children.push(new Paragraph({ text: n.title, heading: HeadingLevel.HEADING_2 }));
      children.push(new Paragraph({ children: [new TextRun({ text: `Period: ${n.start} → ${n.end}`, italics: true })] }));
      for (const l of n.body.split("\n")) children.push(new Paragraph({ text: l }));
    }
  }

  const doc = new Document({
    creator: "Notebook",
    title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

/** Một ngày ra .docx, cùng bố cục với file xuất cả sổ (nhập lại được). */
export async function buildDayDocx(p: { title: string; tasks: string[]; entries: string[]; review: string }): Promise<Blob> {
  const section = (s: string) => new Paragraph({ children: [new TextRun({ text: s, bold: true })], spacing: { before: 120 } });
  const children: Paragraph[] = [
    new Paragraph({ text: p.title, heading: HeadingLevel.HEADING_1 }),
    section("[TODO]"),
    ...p.tasks.map((t) => new Paragraph({ text: t })),
    section("[LOG]"),
    ...p.entries.map((e) => new Paragraph({ children: lines(e) })),
    section("[REVIEW]"),
    ...p.review.split(/\n{2,}/).filter((x) => x.trim()).map((x) => new Paragraph({ children: lines(x) })),
  ];
  const doc = new Document({
    creator: "Ixxmmivsdrgn Dashboards",
    title: p.title,
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}
