import { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import type { TyDashboard } from "@shared/trendyol";
import { tyRequest } from "./api";
import { Button, Notice } from "./TrendyolPrimitives";
import { TrendyolSetup } from "./TrendyolSetup";

const dateText = (value: string | null) => value ? new Date(value).toLocaleString("tr-TR") : "Henüz Yok";

export function SettingsSection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  return <TrendyolSetup dashboard={dashboard} refresh={refresh} />;
}

const jobStatus: Record<string, string> = {
  running: "İşleniyor", polling: "Sonuç Bekliyor", succeeded: "Tamamlandı", superseded: "Güncel Bilgi Bekliyor", blocked: "İnceleme Gerekli",
  queued: "Sırada", processing: "İşleniyor", pending: "Bekliyor", success: "Tamamlandı",
  completed: "Tamamlandı", failed: "Başarısız", rejected: "Reddedildi", uncertain: "Sonucu Kontrol Et",
};

export function HistorySection({ dashboard, refresh }: { dashboard: TyDashboard; refresh: () => void }) {
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const retry = async (id: string) => {
    setBusyId(id); setMessage("");
    try { await tyRequest(`/jobs/${encodeURIComponent(id)}/retry`, { method: "POST" }); setMessage("İş yeniden kuyruğa alındı."); refresh(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "İş yeniden denenemedi."); }
    finally { setBusyId(""); }
  };
  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-zinc-500">Aktarım Günlüğü</p><h3 className="mt-1 text-base font-semibold text-white">İşlem Geçmişi</h3><p className="mt-1 text-xs leading-5 text-zinc-500">Başarısız işlerde hata ve deneme sayısını inceleyin. Belirsiz sonuçta körlemesine göndermek yerine Trendyol durumunu kontrol edin.</p></div><Button onClick={refresh}><RefreshCw size={14} />Yenile</Button></div>
    {message && <Notice>{message}</Notice>}
    {dashboard.jobs.length ? <div className="space-y-2">{dashboard.jobs.map((job) => {
      const uncertain = job.status === "uncertain" || job.status === "unknown";
      const canRetry = !uncertain && ["failed", "rejected"].includes(job.status);
      return <article key={job.id} className="min-w-0 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 sm:p-4"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-zinc-100">{job.action}</strong><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${uncertain ? "border-amber-900 text-amber-200" : job.status === "failed" || job.status === "rejected" ? "border-rose-900 text-rose-200" : job.status === "completed" || job.status === "success" ? "border-emerald-900 text-emerald-200" : "border-zinc-700 text-zinc-300"}`}>{uncertain ? "Sonucu Kontrol Et" : jobStatus[job.status] || job.status}</span></div><p className="mt-1 break-all font-mono text-[10px] text-zinc-500">İş {job.id}{job.batchId ? ` · Grup ${job.batchId}` : ""}{job.productId ? ` · Ürün ${job.productId}` : ""}</p><p className="mt-1 text-[11px] text-zinc-500">{new Date(job.createdAt).toLocaleString("tr-TR")} · {job.attempts} deneme</p>{job.error && <p className="mt-2 break-words text-xs leading-5 text-rose-200">{job.error}</p>}</div>{uncertain ? <Notice tone="warning">Sonuç belirsiz. Önce Trendyol durumunu inceleyin.</Notice> : canRetry && <Button onClick={() => void retry(job.id)} disabled={!!busyId}><RotateCcw size={14} />{busyId === job.id ? "Yeniden Kuyrukta" : "Yeniden Dene"}</Button>}</div></article>;
    })}</div> : <div className="rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/40 px-5 py-12 text-center"><p className="text-sm font-semibold text-zinc-200">Henüz Aktarım Kaydı Yok</p><p className="mt-2 text-xs text-zinc-500">Önizleme onaylandığında işler burada görünür.</p></div>}
  </section>;
}
