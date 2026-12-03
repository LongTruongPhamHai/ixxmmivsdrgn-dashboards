// Nút định dạng markdown cho ô nhập (web và app dùng chung): nhận nội dung + vùng chọn,
// trả về nội dung mới + vùng chọn mới. Bấm lại lần nữa thì bỏ định dạng.

export type MdFormat = "bold" | "italic" | "strike" | "code" | "link" | "heading" | "bullet" | "number" | "quote";

export interface MdEdit {
  value: string;
  start: number;
  end: number;
}

const WRAP: Partial<Record<MdFormat, [string, string, string]>> = {
  // [mở, đóng, chữ mẫu khi chưa chọn gì]
  bold: ["**", "**", "bold"],
  italic: ["*", "*", "italic"],
  strike: ["~~", "~~", "text"],
  code: ["`", "`", "code"],
};

const LINE_PREFIX: Partial<Record<MdFormat, RegExp>> = {
  heading: /^#{1,3}\s+/,
  bullet: /^\s*[-*+]\s+/,
  number: /^\s*\d+[.)]\s+/,
  quote: /^>\s?/,
};

export function applyMdFormat(value: string, start: number, end: number, format: MdFormat): MdEdit {
  const wrap = WRAP[format];
  if (wrap) {
    const [open, close, sample] = wrap;
    const sel = value.slice(start, end);
    // Đã bọc sẵn (ngay quanh vùng chọn) → bỏ bọc
    if (value.slice(start - open.length, start) === open && value.slice(end, end + close.length) === close) {
      return {
        value: value.slice(0, start - open.length) + sel + value.slice(end + close.length),
        start: start - open.length,
        end: end - open.length,
      };
    }
    const text = sel || sample;
    return {
      value: value.slice(0, start) + open + text + close + value.slice(end),
      start: start + open.length,
      end: start + open.length + text.length,
    };
  }

  if (format === "link") {
    const text = value.slice(start, end) || "link text";
    const url = "https://";
    const inserted = `[${text}](${url})`;
    const urlAt = start + text.length + 3;
    return { value: value.slice(0, start) + inserted + value.slice(end), start: urlAt, end: urlAt + url.length };
  }

  // Định dạng theo dòng: áp cho mọi dòng trong vùng chọn
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", Math.max(end, start + (end > start && value[end - 1] === "\n" ? -1 : 0)));
  const lineEnd = nl === -1 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const re = LINE_PREFIX[format]!;
  const allHave = lines.every((l) => !l.trim() || re.test(l));
  const prefix = (i: number) =>
    format === "heading" ? "## " : format === "bullet" ? "- " : format === "number" ? `${i + 1}. ` : "> ";
  let n = 0;
  const next = lines.map((l) => {
    if (allHave) return l.replace(re, "");
    if (!l.trim() && lines.length > 1) return l;
    // Bỏ tiền tố của kiểu dòng khác trước khi thêm (vd. đổi gạch đầu dòng sang đánh số)
    const bare = l.replace(/^(#{1,3}\s+|\s*[-*+]\s+|\s*\d+[.)]\s+|>\s?)/, "");
    return prefix(n++) + bare;
  });
  const out = next.join("\n");
  return {
    value: value.slice(0, lineStart) + out + value.slice(lineEnd),
    start: lineStart,
    end: lineStart + out.length,
  };
}

/** Enter trong danh sách: tự thêm "- " / "2. " cho dòng mới; dòng mục rỗng thì thoát danh sách. */
export function continueMdList(value: string, cursor: number): MdEdit | null {
  const lineStart = value.lastIndexOf("\n", cursor - 1) + 1;
  const line = value.slice(lineStart, cursor);
  const m = /^(\s*)(?:([-*+])|(\d+)([.)]))\s+(.*)$/.exec(line);
  if (!m) return null;
  if (!m[5].trim()) {
    // mục rỗng: xoá tiền tố, kết thúc danh sách
    return { value: value.slice(0, lineStart) + value.slice(cursor), start: lineStart, end: lineStart };
  }
  const prefix = m[2] ? `${m[1]}${m[2]} ` : `${m[1]}${Number(m[3]) + 1}${m[4]} `;
  const ins = `\n${prefix}`;
  return { value: value.slice(0, cursor) + ins + value.slice(cursor), start: cursor + ins.length, end: cursor + ins.length };
}
