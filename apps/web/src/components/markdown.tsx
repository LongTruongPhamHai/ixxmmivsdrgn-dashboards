import type { ReactNode } from "react";

// Markdown tối giản cho các bản tổng kết: tiêu đề "## ", gạch đầu dòng "- " (thụt lề 2 dấu cách
// mỗi cấp), bảng "| a | b |" và đoạn văn. Không cần thư viện, và không render HTML thô.

type Block =
  | { kind: "h"; text: string }
  | { kind: "li"; text: string; level: number }
  | { kind: "table"; rows: string[][] }
  | { kind: "p"; text: string };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const line = raw.trimEnd();
    if (line.startsWith("## ")) blocks.push({ kind: "h", text: line.slice(3) });
    else if (/^\s*- /.test(line)) {
      const indent = line.match(/^\s*/)![0].length;
      blocks.push({ kind: "li", text: line.trim().slice(2), level: Math.floor(indent / 2) });
    } else if (line.trim().startsWith("|")) {
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) continue; // dòng phân cách tiêu đề bảng
      const last = blocks[blocks.length - 1];
      if (last?.kind === "table") last.rows.push(cells);
      else blocks.push({ kind: "table", rows: [cells] });
    } else blocks.push({ kind: "p", text: line.trim() });
  }
  return blocks;
}

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  parse(text).forEach((b, i) => {
    if (b.kind === "h") out.push(<h3 key={i} className="pt-2 text-sm font-bold">{b.text}</h3>);
    else if (b.kind === "p") out.push(<p key={i} className="text-sm">{b.text}</p>);
    else if (b.kind === "li")
      out.push(
        <p key={i} className="relative text-sm" style={{ paddingLeft: `${1 + b.level * 1.25}rem` }}>
          <span className="absolute text-muted-foreground" style={{ left: `${0.25 + b.level * 1.25}rem` }}>
            •
          </span>
          {b.text}
        </p>,
      );
    else {
      const [head, ...rows] = b.rows;
      out.push(
        <div key={i} className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {head.map((h, j) => (
                  <th key={j} className="px-2 py-1 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, j) => (
                <tr key={j} className="border-b border-border/50">
                  {r.map((cell, k) => (
                    <td key={k} className="px-2 py-1">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    }
  });
  return <div className="space-y-1.5">{out}</div>;
}
