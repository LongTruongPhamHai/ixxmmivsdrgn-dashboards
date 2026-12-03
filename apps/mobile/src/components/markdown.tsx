import type { ReactNode } from "react";
import { Linking, Text, View, type TextStyle } from "react-native";
import type { Colors } from "@/lib/theme";

// Markdown tối giản cho app (giống bản web): tiêu đề "#", gạch đầu dòng "- ", danh sách "1. ",
// trích dẫn "> ", bảng "| a | b |" (hiện thành một dòng), đoạn văn; trong dòng: **đậm**,
// *nghiêng*, ~~gạch~~, `code`, [chữ](https://link) và link trần.

const INLINE =
  /(\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g;

export function inlineMarkdown(text: string, c: Colors): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    const s = m[0];
    const k = m.index;
    if (k > at) out.push(text.slice(at, k));
    if (s.startsWith("**") || s.startsWith("__")) out.push(<Text key={k} style={{ fontWeight: "700" }}>{s.slice(2, -2)}</Text>);
    else if (s.startsWith("~~")) out.push(<Text key={k} style={{ textDecorationLine: "line-through" }}>{s.slice(2, -2)}</Text>);
    else if (s.startsWith("`"))
      out.push(
        <Text key={k} style={{ fontFamily: "monospace", backgroundColor: c.muted }}>
          {s.slice(1, -1)}
        </Text>,
      );
    else if (s.startsWith("[") || s.startsWith("http")) {
      const [, label, href] = /^\[([^\]]+)\]\((.+)\)$/.exec(s) ?? [s, s, s];
      out.push(
        <Text key={k} style={{ color: c.primary, textDecorationLine: "underline" }} onPress={() => void Linking.openURL(href)}>
          {label}
        </Text>,
      );
    } else out.push(<Text key={k} style={{ fontStyle: "italic" }}>{s.slice(1, -1)}</Text>);
    at = k + s.length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export function Markdown({ text, c, style }: { text: string; c: Colors; style?: TextStyle }) {
  const base: TextStyle = { color: c.text, fontSize: 15, ...style };
  const rows: ReactNode[] = [];
  let code: string[] | null = null;
  text.replace(/\r/g, "").split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    if (/^\s*```/.test(line)) {
      if (code) {
        rows.push(
          <Text key={i} style={[base, { fontFamily: "monospace", fontSize: 13, backgroundColor: c.muted, padding: 6 }]}>
            {code.join("\n")}
          </Text>,
        );
        code = null;
      } else code = [];
      return;
    }
    if (code) return void code.push(raw);
    if (!line.trim()) return void rows.push(<View key={i} style={{ height: 4 }} />);
    if (/^\|[\s:|-]+\|$/.test(line.trim())) return;

    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (h) {
      rows.push(
        <Text key={i} style={[base, { fontWeight: "700", fontSize: h[1].length === 1 ? 17 : 15, marginTop: 4 }]}>
          {inlineMarkdown(h[2], c)}
        </Text>,
      );
    } else if (li) {
      const level = Math.floor(li[1].length / 2);
      rows.push(
        <View key={i} style={{ flexDirection: "row", paddingLeft: level * 16, gap: 6 }}>
          <Text style={[base, { color: c.subtle }]}>{li[3] ? `${li[3]}.` : "•"}</Text>
          <Text style={[base, { flex: 1 }]}>{inlineMarkdown(li[4], c)}</Text>
        </View>,
      );
    } else if (/^>\s?/.test(line)) {
      rows.push(
        <Text key={i} style={[base, { color: c.subtle, borderLeftWidth: 2, borderLeftColor: c.border, paddingLeft: 8 }]}>
          {inlineMarkdown(line.replace(/^>\s?/, ""), c)}
        </Text>,
      );
    } else if (line.trim().startsWith("|")) {
      const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((s) => s.trim());
      rows.push(
        <Text key={i} style={base}>
          {inlineMarkdown(cells.join("  ·  "), c)}
        </Text>,
      );
    } else rows.push(<Text key={i} style={base}>{inlineMarkdown(line, c)}</Text>);
  });
  return <View style={{ gap: 2 }}>{rows}</View>;
}
