import { LockKeyIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { LogoTraceLoader } from "@/components/LogoTraceLoader";
import { TactileButton } from "@/components/TactileButton";
import { type AuthUser, rentdeskApi } from "@/services/rentdeskApi";

export function LoginScreen({
  onSuccess,
}: {
  onSuccess: (user: AuthUser) => void;
}) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await rentdeskApi.login(username, password);
      onSuccess(res.data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="hardware-panel w-full max-w-sm rounded-[22px] p-6 sm:p-7">
        <div className="flex flex-col items-center text-center">
          <div className="flex size-14 items-center justify-center rounded-[15px] border border-[#d4d1c8] bg-white shadow-[inset_0_1px_0_#fff,0_4px_10px_rgb(24_24_22/6%)]">
            <LogoTraceLoader
              ariaLabel="RentDesk"
              isComplete
              loading={false}
              size={34}
              strokeWidth={2.5}
            />
          </div>
          <p className="mt-4 font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.16em]">
            Veritabanı Lab 2627 · PostgreSQL Auth
          </p>
          <h1 className="mt-1 font-semibold text-2xl tracking-[-0.03em]">
            RentDesk
          </h1>
          <p className="mt-1 text-[#68665f] text-xs">
            Devam etmek için lütfen hesabınızla giriş yapın.
          </p>
        </div>

        <form className="mt-6 space-y-3.5" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.12em]">
              Kullanıcı Adı
            </span>
            <input
              autoComplete="username"
              className="h-11 w-full rounded-[10px] border border-[#d4d1c8] bg-[#faf9f6] px-3 font-mono text-sm outline-none focus:border-[#181816]"
              onChange={(e) => setUsername(e.target.value)}
              required
              value={username}
            />
          </label>

          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.12em]">
              Şifre
            </span>
            <input
              autoComplete="current-password"
              className="h-11 w-full rounded-[10px] border border-[#d4d1c8] bg-[#faf9f6] px-3 font-mono text-sm outline-none focus:border-[#181816]"
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              type="password"
              value={password}
            />
          </label>

          {error ? (
            <p className="rounded-[10px] border border-[#e2b4b0] bg-[#fcf2f1] px-3 py-2 text-[#8f211b] text-xs">
              {error}
            </p>
          ) : null}

          <TactileButton
            className="mt-1 w-full"
            disabled={submitting}
            type="submit"
            variant="accent"
          >
            <LockKeyIcon size={15} weight="bold" />
            {submitting ? "Doğrulanıyor..." : "Giriş Yap"}
          </TactileButton>
        </form>

        <div className="hardware-recess mt-5 rounded-[12px] p-3 font-mono text-[11px] text-[#55534d]">
          <p className="font-semibold text-[#181816]">Demo Hesapları (app_users):</p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <button
              className="cursor-pointer underline decoration-dotted hover:text-[#eb4f17]"
              onClick={() => {
                setUsername("admin");
                setPassword("admin123");
              }}
              type="button"
            >
              admin / admin123
            </button>
            <button
              className="cursor-pointer underline decoration-dotted hover:text-[#eb4f17]"
              onClick={() => {
                setUsername("user");
                setPassword("user123");
              }}
              type="button"
            >
              user / user123
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}