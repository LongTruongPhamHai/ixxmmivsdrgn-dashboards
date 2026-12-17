import { useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { addDays, dayStats, dayText, formatDayVN, todayVN } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { useDayQuery } from "@/lib/use-notebook";
import type { Colors } from "@/lib/theme";
import { X } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

const KEY = "yesterday-card-seen";
const SKY = "#0ea5e9";

/** Sang ngày mới: hiện lại snapshot ngày hôm qua (task xong/tổng, task chưa xong, log, review). */
export function YesterdayCard({ c, onOpen }: { c: Colors; onOpen: (date: string) => void }) {
  const yesterday = addDays(todayVN(), -1);
  const [hidden, setHidden] = useState(() => globalThis.localStorage?.getItem(KEY) === yesterday);
  // Đợi hôm nay tải xong (get_today dời task sang hôm nay) rồi mới đọc hôm qua,
  // không thì có thể đọc trước khi task được dời và đếm sai.
  const { isSuccess: todayReady } = useDayQuery(todayVN());
  const { data: day } = useDayQuery(yesterday, todayReady);
  if (hidden || !day) return null;
  const s = dayStats(day);
  if (s.empty) return null;

  const close = () => {
    globalThis.localStorage?.setItem(KEY, yesterday);
    setHidden(true);
  };
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const text = dayText(day);
  const h = { color: c.subtle, fontSize: 11, fontWeight: "700" as const, marginTop: 8 };

  return (
    <View style={{ borderWidth: 1, borderColor: SKY + "66", backgroundColor: SKY + "12", borderRadius: 0, padding: 12, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: SKY, fontSize: 12, fontWeight: "800" }}>YESTERDAY IN REVIEW</Text>
          <Text style={{ color: c.subtle, fontSize: 12 }}>{formatDayVN(yesterday)}</Text>
        </View>
        <Pressable hitSlop={10} onPress={close}>
          <Icon as={X} color={c.subtle} />
        </Pressable>
      </View>

      {s.total > 0 && (
        <>
          <Text style={{ color: c.text, fontWeight: "700", marginTop: 6 }}>
            {s.done}/{s.total} tasks done · {pct}%
          </Text>
          <View style={{ height: 6, borderRadius: 0, backgroundColor: c.muted, overflow: "hidden" }}>
            <View style={{ height: 6, width: `${pct}%`, backgroundColor: SKY }} />
          </View>
        </>
      )}

      <Text style={h}>NOT DONE ({s.unfinished.length})</Text>
      {s.unfinished.length ? (
        s.unfinished.map((t, i) => (
          <Text key={i} style={{ color: c.text }}>
            <Text style={{ color: "#f43f5e" }}>x </Text>
            {t}
          </Text>
        ))
      ) : (
        <Text style={{ color: c.subtle }}>{s.total ? "All done 🎉" : "No tasks"}</Text>
      )}

      <Text style={h}>LOG ({s.entries.length})</Text>
      {s.entries.length ? (
        s.entries.map((e, i) => (
          <Text key={i} style={{ color: c.text }}>
            <Text style={{ color: c.subtle }}>{e.time} </Text>
            {e.text}
          </Text>
        ))
      ) : (
        <Text style={{ color: c.subtle }}>No log</Text>
      )}

      <Text style={h}>REVIEW</Text>
      <Text style={{ color: s.review ? c.text : c.subtle }}>{s.review || "No review written"}</Text>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        <Btn c={c} label="Copy as text" onPress={() => void Clipboard.setStringAsync(text).then(() => Alert.alert("Copied"))} />
        <Btn c={c} label="Share…" onPress={() => void Share.share({ message: text, title: formatDayVN(yesterday) })} />
        <Btn c={c} label="Open" onPress={() => onOpen(yesterday)} />
        <Btn c={c} label="Got it" primary onPress={close} />
      </View>
    </View>
  );
}

function Btn({ c, label, onPress, primary }: { c: Colors; label: string; onPress: () => void; primary?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={{ borderWidth: 1, borderColor: primary ? c.primary : c.border, backgroundColor: primary ? c.primary : "transparent", borderRadius: 0, paddingHorizontal: 12, paddingVertical: 7 }}
    >
      <Text style={{ color: primary ? "#fff" : c.text, fontSize: 13, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}
