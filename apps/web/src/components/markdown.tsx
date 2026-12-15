import type { ReactNode } from "react";

// Markdown tối giản, không cần thư viện và không render HTML thô.
// Khối: tiêu đề "#".."###", gạch đầu dòng "- " / "* " (thụt 2 dấu cách mỗi cấp), danh sách "1. ",
// trích dẫn "> ", khối code ```, bảng "| a | b |", đoạn văn (giữ xuống dòng).
// Trong dòng: **đậm**, *nghiêng* / _nghiêng_, ~~gạch~~, `code`, [chữ](https://link), link trần.

type Block =
  | { kind: "h"; text: string; level: number }
  | { kind: "li"; text: string; level: number; num?: string }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "table"; rows: string[][] }
  | { kind: "p"; text: string };

function parse(text: string): Block[] {
  const blocks: Block[] = [];
  const raw = text.replace(/\r/g, "").split("\n");
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i].trimEnd();
    const last = blocks[blocks.length - 1];
    if (/^\s*```/.test(line)) {
      const body: string[] = [];
      while (++i < raw.length && !/^\s*```/.test(raw[i])) body.push(raw[i]);
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      blocks.push({ kind: "p", text: "" }); // ngắt đoạn
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^(\s*)[-*+]\s+(.*)$/.exec(line);
    const ol = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
    if (h) blocks.push({ kind: "h", text: h[2], level: h[1].length });
    else if (li) blocks.push({ kind: "li", text: li[2], level: Math.floor(li[1].length / 2) });
    else if (ol) blocks.push({ kind: "li", text: ol[3], level: Math.floor(ol[1].length / 2), num: ol[2] });
    else if (/^>\s?/.test(line)) {
      const t = line.replace(/^>\s?/, "");
      if (last?.kind === "quote") last.text += `\n${t}`;
      else blocks.push({ kind: "quote", text: t });
    } else if (line.trim().startsWith("|")) {
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // dòng phân cách tiêu đề bảng
      if (last?.kind === "table") last.rows.push(cells);
      else blocks.push({ kind: "table", rows: [cells] });
    } else if (last?.kind === "p" && last.text) last.text += `\n${line}`;
    else blocks.push({ kind: "p", text: line });
  }
  return blocks.filter((b) => b.kind !== "p" || b.text);
}

const INLINE =
  /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g;

/** Định dạng trong một dòng (dùng cho tên task, log, review). */
export function InlineMarkdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    const s = m[0];
    if (m.index > at) out.push(text.slice(at, m.index));
    const k = m.index;
    if (s.startsWith("**") || s.startsWith("__")) out.push(<strong key={k}>{s.slice(2, -2)}</strong>);
    else if (s.startsWith("~~")) out.push(<del key={k}>{s.slice(2, -2)}</del>);
    else if (s.startsWith("`"))
      out.push(
        <code key={k} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {s.slice(1, -1)}
        </code>,
      );
    else if (s.startsWith("[")) {
      const [, label, href] = /^\[([^\]]+)\]\((.+)\)$/.exec(s)!;
      out.push(<Link key={k} href={href} label={label} />);
    } else if (s.startsWith("http")) out.push(<Link key={k} href={s} label={s} />);
    else out.push(<em key={k}>{s.slice(1, -1)}</em>);
    at = k + s.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return <>{out}</>;
}

function Link({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="text-primary underline underline-offset-2 hover:opacity-80"
    >
      {label}
    </a>
  );
}

export function Markdown({ text, className = "space-y-1.5" }: { text: string; className?: string }) {
  const out: ReactNode[] = [];
  parse(text).forEach((b, i) => {
    if (b.kind === "h") {
      const size = b.level === 1 ? "text-base" : "text-sm";
      out.push(
        <h3 key={i} className={`pt-1 font-bold ${size}`}>
          <InlineMarkdown text={b.text} />
        </h3>,
      );
    } else if (b.kind === "p")
      out.push(
        <p key={i} className="whitespace-pre-wrap text-sm">
          <InlineMarkdown text={b.text} />
        </p>,
      );
    else if (b.kind === "quote")
      out.push(
        <blockquote key={i} className="whitespace-pre-wrap border-l-2 border-primary/40 pl-3 text-sm text-muted-foreground">
          <InlineMarkdown text={b.text} />
        </blockquote>,
      );
    else if (b.kind === "code")
      out.push(
        <pre key={i} className="overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs">
          {b.text}
        </pre>,
      );
    else if (b.kind === "li")
      out.push(
        <p key={i} className="relative text-sm" style={{ paddingLeft: `${1.1 + b.level * 1.25}rem` }}>
          <span className="absolute text-muted-foreground tabular-nums" style={{ left: `${0.15 + b.level * 1.25}rem` }}>
            {b.num ? `${b.num}.` : "•"}
          </span>
          <InlineMarkdown text={b.text} />
        </p>,
      );
    else {
      const [head, ...rows] = b.rows;
      out.push(
        <div key={i} className="overflow-x-auto">
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                {head.map((h, j) => (
                  <th key={j} className="px-2 py-1 font-semibold">
                    <InlineMarkdown text={h} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, j) => (
                <tr key={j} className="border-b border-border/50">
                  {r.map((cell, k) => (
                    <td key={k} className="px-2 py-1">
                      <InlineMarkdown text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>,
      );
    }
  });
  return <div className={className}>{out}</div>;
}
