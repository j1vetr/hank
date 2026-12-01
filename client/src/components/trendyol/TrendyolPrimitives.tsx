import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";
import { AlertCircle, Check, LoaderCircle, RefreshCw } from "lucide-react";

export function Button({ children, onClick, disabled, variant = "secondary", type = "button", className = "" }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "secondary" | "danger" | "quiet";
  type?: "button" | "submit"; className?: string;
}) {
  const styles = {
    primary: "bg-white text-zinc-950 hover:bg-zinc-200 border border-white",
    secondary: "border border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-zinc-500 hover:bg-zinc-800",
    danger: "border border-rose-900 bg-rose-950/30 text-rose-200 hover:bg-rose-950/60",
    quiet: "border border-transparent text-zinc-400 hover:bg-zinc-900 hover:text-white",
  };
  return <button type={type} onClick={onClick} disabled={disabled} className={`inline-flex min-h-10 max-w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${styles[variant]} ${className}`}>{children}</button>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-medium text-zinc-300"><span>{label}</span>{children}{hint && <span className="text-[11px] font-normal leading-5 text-zinc-500">{hint}</span>}</label>;
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`min-h-10 w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-400 focus:outline-none focus:ring-1 focus:ring-zinc-400 disabled:opacity-50 ${props.className || ""}`} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`min-h-10 w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-zinc-400 focus:outline-none disabled:opacity-50 ${props.className || ""}`} />;
}

export function CheckField({ label, checked, onChange, description, disabled }: {
  label: string; checked: boolean; onChange: (value: boolean) => void; description?: string; disabled?: boolean;
}) {
  return <label className={`flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 ${disabled ? "opacity-55" : "hover:border-zinc-600"}`}>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled} className="mt-0.5 size-4 accent-white" />
    <span className="min-w-0"><span className="block text-xs font-semibold text-zinc-200">{label}</span>{description && <span className="mt-1 block text-[11px] leading-5 text-zinc-500">{description}</span>}</span>
  </label>;
}

export function Notice({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warning" | "error" | "success" }) {
  const style = { neutral: "border-zinc-800 bg-zinc-900/60 text-zinc-300", warning: "border-amber-900/70 bg-amber-950/20 text-amber-100", error: "border-rose-900/70 bg-rose-950/20 text-rose-100", success: "border-emerald-900/70 bg-emerald-950/20 text-emerald-100" };
  return <div className={`flex min-w-0 items-start gap-2.5 rounded-xl border p-3 text-xs leading-5 ${style[tone]}`} role={tone === "error" ? "alert" : "status"}>{tone === "error" || tone === "warning" ? <AlertCircle size={15} className="mt-0.5 shrink-0" /> : tone === "success" ? <Check size={15} className="mt-0.5 shrink-0" /> : null}<div className="min-w-0 break-words">{children}</div></div>;
}

export function LoadingRows({ count = 3 }: { count?: number }) {
  return <div aria-label="Veriler yükleniyor" className="space-y-2">{Array.from({ length: count }, (_, index) => <div key={index} className="h-[62px] animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/70" />)}</div>;
}

export function ErrorRetry({ message, onRetry, busy = false }: { message: string; onRetry: () => void; busy?: boolean }) {
  return <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-900/60 bg-rose-950/20 p-4 sm:flex-row sm:items-center"><p role="alert" className="text-sm leading-6 text-rose-100">{message}</p><Button onClick={onRetry} disabled={busy}><RefreshCw size={14} className={busy ? "animate-spin" : ""} />Yeniden Dene</Button></div>;
}

export function BusyLabel({ busy, children }: { busy: boolean; children: ReactNode }) {
  return <>{busy && <LoaderCircle size={14} className="animate-spin" />}{children}</>;
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="ty-modal-title" className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-zinc-700 bg-zinc-950 shadow-2xl sm:rounded-2xl">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-zinc-800 px-4 py-4 sm:px-6"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Trendyol İşlemi</p><h2 id="ty-modal-title" className="mt-1 text-lg font-semibold text-white">{title}</h2></div><button type="button" aria-label="Pencereyi Kapat" onClick={onClose} className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-zinc-700 text-zinc-300 hover:bg-zinc-800">×</button></header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">{children}</div>
      {footer && <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-zinc-800 px-4 py-3 sm:flex-row sm:justify-end sm:px-6">{footer}</footer>}
    </section>
  </div>;
}
