// Edge Function "grammar": chữa ngữ pháp các dòng LOG và REVIEW của một ngày bằng Claude.
// POST { date: "YYYY-MM-DD" } kèm JWT của người dùng → ghi/ghi đè grammar_checks của ngày đó và trả về.
//
// Cài đặt (một lần):
//   supabase secrets set ANTHROPIC_API_KEY=<key>      # bạn tự đặt, không commit
//   supabase functions deploy grammar --no-verify-jwt   # function tự kiểm tra người dùng (getUser)
// Tuỳ chọn: GRAMMAR_MODEL để đổi model (mặc định claude-opus-5-5).
import Anthropic from "npm:@anthropic-ai/sdk";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk/helpers/zod";
import { z } from "npm:zod@4";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = Deno.env.get("GRAMMAR_MODEL") ?? "claude-opus-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const Result = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      fixed: z.string(),
      notes: z.array(z.object({ from: z.string(), to: z.string(), why: z.string() })),
    }),
  ),
});

const SYSTEM = `You are an English teacher correcting a learner's personal work log (they are studying for TOEIC).
For each item, return the corrected text in "fixed".
- Fix grammar, spelling, word choice and punctuation errors only. Keep the author's meaning, tone, wording and length wherever they are already correct; do not rewrite for style.
- Keep markdown, line breaks, list markers, names, product names, code and Vietnamese words exactly as they are.
- If an item has no errors, return it unchanged with an empty "notes" list.
- For each correction add a note: "from" = the wrong words, "to" = the replacement, "why" = a short rule explanation in English (max 12 words), e.g. "Present perfect: have + past participle".
Return every item id you were given, in the same order.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Not signed in" }, 401);
  // Dự án dùng API key mới: lấy publishable key, không có thì dùng anon key cũ
  const publishable = Object.values(JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}"))[0] as string | undefined;
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, publishable ?? Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData } = await sb.auth.getUser(auth.replace(/^Bearer /, ""));
  if (!userData.user) return json({ error: "Not signed in" }, 401);

  const { date } = await req.json().catch(() => ({}));
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "date must be YYYY-MM-DD" }, 400);

  const { data: log } = await sb.from("daily_logs").select("id, review").eq("date", date).maybeSingle();
  const { data: entries } = log
    ? await sb.from("log_entries").select("id, text").eq("log_id", log.id).is("deleted_at", null).order("logged_at")
    : { data: [] };

  const input = [
    ...(entries ?? []).map((e: { id: string; text: string }) => ({ id: `entry:${e.id}`, text: e.text })),
    ...(log?.review?.trim() ? [{ id: "review", text: log.review as string }] : []),
  ];
  if (input.length === 0) return json({ error: "Nothing to check on this day." }, 400);

  if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "ANTHROPIC_API_KEY is not set in Edge Function secrets." }, 500);
  const client = new Anthropic(); // đọc ANTHROPIC_API_KEY
  let parsed: z.infer<typeof Result>;
  try {
    const response = await client.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      output_config: { effort: "low", format: zodOutputFormat(Result) },
      system: SYSTEM,
      messages: [{ role: "user", content: JSON.stringify({ items: input }) }],
    });
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return json({ error: "The AI could not check this day. Try again later." }, 502);
    }
    parsed = response.parsed_output;
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "AI is busy, try again in a minute." }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "ANTHROPIC_API_KEY is missing or invalid." }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `AI error ${e.status}: ${e.message}` }, 502);
    throw e;
  }

  // Ghép kết quả với văn bản gốc theo id (không tin thứ tự trả về)
  const byId = new Map(parsed.items.map((i) => [i.id, i]));
  const items = input.map(({ id, text }) => {
    const r = byId.get(id);
    const fixed = r?.fixed ?? text;
    return { id, original: text, fixed, notes: r?.notes ?? [], status: fixed === text ? "kept" : "open" };
  });

  const { data: row, error } = await sb
    .from("grammar_checks")
    .upsert({ user_id: userData.user.id, date, items, model: MODEL }, { onConflict: "user_id,date" })
    .select()
    .single();
  if (error) return json({ error: error.message }, 500);
  return json(row);
});
