"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { markPasswordLogin } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

// Trang mở từ link "đặt lại mật khẩu" trong email.
// supabase-js tự đọc token trên URL và tạo phiên đăng nhập tạm, nên ở đây chỉ cần đặt mật khẩu mới.
export default function ResetPasswordPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Mật khẩu cần ít nhất 6 ký tự.");
    if (password !== confirm) return setError("Hai mật khẩu không khớp.");

    setSaving(true);
    const { data, error } = await supabase.auth.updateUser({ password });
    if (data.user) markPasswordLogin(data.user.id);
    setSaving(false);
    if (error) setError(error.message);
    else router.replace("/");
  };

  const inputClass =
    "w-full pl-10 pr-4 py-2.5 rounded-lg border border-border text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-muted/20";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-8 shadow-xl space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-xl font-bold tracking-tight">Đặt mật khẩu mới</h1>
          {user?.email && <p className="text-muted-foreground text-xs font-medium">{user.email}</p>}
        </div>

        {loading ? (
          <p className="text-center text-sm text-muted-foreground">Đang kiểm tra link…</p>
        ) : !user ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-muted-foreground">
              Link không hợp lệ hoặc đã hết hạn. Hãy gửi lại link mới.
            </p>
            <Link href="/login" className="text-sm font-semibold text-primary hover:underline">
              Về trang đăng nhập
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-4 py-3 rounded-lg">
                {error}
              </div>
            )}
            {[
              { id: "new-password", label: "Mật khẩu mới", value: password, set: setPassword },
              { id: "confirm-password", label: "Nhập lại mật khẩu", value: confirm, set: setConfirm },
            ].map((f) => (
              <div key={f.id} className="space-y-1.5">
                <label htmlFor={f.id} className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                  {f.label}
                </label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-muted-foreground/70 pointer-events-none" />
                  <input
                    id={f.id}
                    type="password"
                    autoComplete="new-password"
                    value={f.value}
                    onChange={(e) => f.set(e.target.value)}
                    className={inputClass}
                    required
                  />
                </div>
              </div>
            ))}
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 text-sm font-bold text-primary-foreground bg-primary hover:bg-primary/95 disabled:opacity-50 rounded-lg transition-all"
            >
              {saving ? "Đang lưu…" : "Lưu mật khẩu"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
