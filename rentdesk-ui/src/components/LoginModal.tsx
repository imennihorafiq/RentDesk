import { LockKeyIcon, XIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { TactileButton } from "@/components/TactileButton";
import { type AuthUser, rentdeskApi } from "@/services/rentdeskApi";

export function LoginModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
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
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Giriş yapılamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-3 backdrop-blur-xs sm:items-center">
      <div className="hardware-panel w-full max-w-sm rounded-[20px] p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="font-mono text-[10px] text-[#eb4f17] uppercase tracking-[0.14em]">
              Madde #13 · PostgreSQL Auth
            </p>
            <h2 className="mt-1 font-semibold text-lg tracking-[-0.02em]">
              RentDesk Giriş
            </h2>
          </div>
          <button
            aria-label="Kapat"
            className="cursor-pointer rounded-lg p-1 text-[#68665f] hover:bg-[#f3f2ee] hover:text-[#181816]"
            onClick={onClose}
            type="button"
          >
            <XIcon size={18} weight="bold" />
          </button>
        </div>

        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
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
            <span className="mb-1 block font-mono text-[10px] text-[#68665f] uppercase tracking-[0.1em]">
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

        <div className="hardware-recess mt-4 rounded-[12px] p-3 font-mono text-[11px] text-[#55534d]">
          <p className="font-semibold text-[#181816]">Demo Hesapları (app_users):</p>
          <div className="mt-1.5 flex justify-between">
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