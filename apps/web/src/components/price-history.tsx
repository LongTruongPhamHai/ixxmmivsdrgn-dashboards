"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { deletePricePoint, formatDate, formatVND, getPriceHistory, investValue, type Investment, type PricePoint } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

const W = 560;
const H = 160;
const PAD = { l: 8, r: 8, t: 12, b: 20 };

/** Chi tiết một khoản: biểu đồ giá + lịch sử cập nhật giá. */
export function PriceHistory({ item, version }: { item: Investment; version: string }) {
  const [points, setPoints] = useState<PricePoint[] | null>(null);
  const load = () => void getPriceHistory(supabase, item.id).then(setPoints, () => setPoints([]));
  useEffect(load, [item.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!points) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (!points.length) return <p className="text-xs text-muted-foreground">No price updates yet. Use “Update price” to start the history.</p>;

  const avg = investValue(item).avgCost;
  const vals = points.map((p) => p.price).concat(avg != null ? [avg] : []);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || hi || 1;
  const t0 = Date.parse(points[0].at);
  const t1 = Date.parse(points[points.length - 1].at);
  const x = (at: string) => (points.length === 1 ? W / 2 : PAD.l + ((Date.parse(at) - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - (v - lo) / span) * (H - PAD.t - PAD.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.price).toFixed(1)}`).join(" ");
  const up = points[points.length - 1].price >= points[0].price;
  const color = up ? "#10b981" : "#f43f5e";

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-40 w-full" role="img" aria-label="Price chart">
        {avg != null && (
          <>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(avg)} y2={y(avg)} stroke="currentColor" strokeOpacity={0.35} strokeDasharray="4 4" />
            <text x={W - PAD.r} y={y(avg) - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
              avg cost {formatVND(Math.round(avg))}
            </text>
          </>
        )}
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
        {points.map((p) => (
          <circle key={p.id} cx={x(p.at)} cy={y(p.price)} r={3} fill={color}>
            <title>
              {formatDate(p.at.slice(0, 10))}: {formatVND(p.price)}
            </title>
          </circle>
        ))}
        <text x={PAD.l} y={H - 4} className="fill-muted-foreground text-[10px]">
          {formatDate(points[0].at.slice(0, 10))}
        </text>
        <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
          {formatDate(points[points.length - 1].at.slice(0, 10))}
        </text>
      </svg>
      <div className="overflow-x-auto"><table className="w-full text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th className="py-1 text-left font-semibold">Date</th>
            <th className="py-1 text-right font-semibold">Price</th>
            <th className="py-1 text-right font-semibold">Change</th>
            <th className="py-1 text-right font-semibold">vs avg cost</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {[...points].reverse().map((p, i, arr) => {
            const prev = arr[i + 1];
            const ch = prev ? ((p.price - prev.price) / (prev.price || 1)) * 100 : null;
            const vs = avg ? ((p.price - avg) / avg) * 100 : null;
            const tone = (n: number | null) => (n == null ? "" : n > 0 ? "text-emerald-600 dark:text-emerald-400" : n < 0 ? "text-rose-500" : "");
            return (
              <tr key={p.id} className="group border-t border-border/50">
                <td className="py-1">{formatDate(p.at.slice(0, 10))}</td>
                <td className="py-1 text-right tabular-nums">{formatVND(p.price)}</td>
                <td className={`py-1 text-right tabular-nums ${tone(ch)}`}>{ch == null ? "—" : `${ch > 0 ? "+" : ""}${ch.toFixed(2)}%`}</td>
                <td className={`py-1 text-right tabular-nums ${tone(vs)}`}>{vs == null ? "—" : `${vs > 0 ? "+" : ""}${vs.toFixed(2)}%`}</td>
                <td className="w-6 text-right">
                  <button
                    type="button"
                    aria-label="Delete this price"
                    onClick={() => confirm("Delete this price point from the history?") && void deletePricePoint(supabase, p.id).then(load)}
                    className="rounded p-0.5 text-muted-foreground opacity-0 hover:text-rose-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </div>
  );
}
