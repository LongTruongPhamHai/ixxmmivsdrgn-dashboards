"use client";

import { AndroidDownload } from "@/components/android-download";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Mail } from "lucide-react";
import { beginPasswordLogin, cancelPasswordLogin, markPasswordLogin } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

// Chỉ đăng nhập, không có đăng ký: notebook chỉ có một tài khoản.
// Đăng ký mới cũng được tắt ở Supabase (Auth → Sign In / Providers → tắt "Allow new users to sign up").
export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  // "forgot": chỉ hỏi email để gửi link đặt lại mật khẩu
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const router = useRouter();

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setLoading(false);
      if (error) setError(error.message);
      else setNotice("Email sent. Open the link in it to set a new password.");
      return;
    }

    beginPasswordLogin();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (data.user) markPasswordLogin(data.user.id);
    else cancelPasswordLogin();

    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      router.push("/");
    }
  };

  const switchMode = (next: "signin" | "forgot") => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const inputClass =
    "w-full pl-10 pr-4 py-2.5 rounded-lg border border-border text-sm font-medium placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-muted/20";

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md bg-card border border-border rounded-2xl p-8 shadow-xl space-y-6 animate-in fade-in duration-300">
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-bold text-2xl shadow-inner">
            N
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">Notebook</h1>
            <p className="text-muted-foreground text-xs font-medium mt-1">
              {mode === "forgot"
                ? "Enter your email to get a password reset link"
                : "Sign in to log today"}
            </p>
          </div>
        </div>

        {error && (
          <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-semibold px-4 py-3 rounded-lg leading-relaxed">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-primary/10 border border-primary/20 text-primary text-xs font-semibold px-4 py-3 rounded-lg leading-relaxed">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-muted-foreground/70 pointer-events-none" />
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>

          {mode === "signin" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Password
              </label>
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-muted-foreground/70 pointer-events-none" />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-bold text-primary-foreground bg-primary hover:bg-primary/95 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none rounded-lg transition-all shadow-xs"
          >
            {loading ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
            ) : mode === "forgot" ? (
              "Send reset link"
            ) : (
              "Sign in"
            )}
          </button>
        </form>

        {mode === "forgot" && (
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className="w-full text-center text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            ← Back to sign in
          </button>
        )}

        {mode !== "forgot" && <AndroidDownload compact />}
      </div>
    </div>
  );
}
