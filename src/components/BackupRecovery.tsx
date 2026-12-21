import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { ArchiveRestore } from "lucide-react";
import { WriterGate } from "../data/writer";
import { BackupRepository, type Stage } from "../data/backupRepository";
import { RestoreRepository } from "../data/restoreRepository";
import { HealthRepository } from "../data/healthRepository";
import { type RestorePlan, type RestoreMode } from "../recovery/restorePlan";
import { type Health } from "../recovery/diagnostics";
import { LIMITS } from "../backup/models";
import type { PresentationController } from "../presentation/controller";
export function BackupRecovery({
  gate,
  presentation,
  editable,
}: {
  gate: WriterGate;
  presentation: PresentationController;
  editable: boolean;
}) {
  const [services] = useState(() => ({
    backup: new BackupRepository(gate),
    restore: new RestoreRepository(gate, () =>
      presentation.assertMaintenanceReady(),
    ),
    health: new HealthRepository(gate, () =>
      presentation.assertMaintenanceReady(),
    ),
  }));
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [stage, setStage] = useState<Stage | null>(null),
    [plan, setPlan] = useState<RestorePlan | null>(null),
    [mode, setMode] = useState<RestoreMode>("existing"),
    [confirmed, setConfirmed] = useState(false),
    [health, setHealth] = useState<(Health & { id: string }) | null>(null),
    [stages, setStages] = useState<any[]>([]),
    [candidates, setCandidates] = useState<any[]>([]);
  const abort = useRef<AbortController | null>(null),
    mounted = useRef(true);
  const refresh = async () => {
    const [s, c] = await Promise.all([
      services.backup.stages(),
      services.restore.candidates(),
    ]);
    if (mounted.current) {
      setStages(s);
      setCandidates(c);
    }
  };
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);
  const run = async (fn: (signal: AbortSignal) => Promise<string>) => {
    if (busy) return;
    const operation = new AbortController();
    abort.current = operation;
    setBusy(true);
    setStatus("Memproses lokal…");
    try {
      const message = await fn(operation.signal);
      if (mounted.current) setStatus(message);
    } catch (e) {
      if (mounted.current) setStatus((e as Error).message);
    } finally {
      if (mounted.current) {
        setBusy(false);
        void refresh();
      }
      if (abort.current === operation) abort.current = null;
    }
  };
  async function save(blob: Blob, id: string, signal: AbortSignal) {
    const picker = (window as any).showSaveFilePicker;
    if (picker) {
      // Picker must be requested in the click gesture; export action obtains it before hashing below.
      throw new Error(
        "Gunakan pilihan streaming yang dimulai sebelum pemrosesan.",
      );
    }
    if (blob.size > LIMITS.fallback)
      throw new Error(
        "Peramban ini memerlukan File System Access untuk cadangan di atas 256 MiB.",
      );
    if (signal.aborted) throw new DOMException("Dibatalkan", "AbortError");
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `Worship-App-${id}.worshipbak`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const exportBackup = () => {
    // Acquire the optional save handle synchronously from this user action.
    const picker = (window as any).showSaveFilePicker;
    const handle = picker
      ? picker({
          suggestedName: "Worship-App-cadangan.worshipbak",
          types: [
            {
              description: "Cadangan Worship-App",
              accept: { "application/octet-stream": [".worshipbak"] },
            },
          ],
        })
      : null;
    void run(async (signal) => {
      const target = handle ? await handle : null;
      const archive = await services.backup.create(signal);
      if (
        archive.manifest.omissions.length &&
        !window.confirm(
          `CADANGAN PARSIAL: ${archive.manifest.omissions.join("\n")}\nLanjutkan tanpa konten tersebut?`,
        )
      )
        return "Cadangan parsial dibatalkan; ruang kerja tidak berubah.";
      if (target) {
        const writable = await target.createWritable();
        try {
          const reader = archive.blob.stream().getReader();
          while (true) {
            if (signal.aborted)
              throw new DOMException("Dibatalkan", "AbortError");
            const { done, value } = await reader.read();
            if (done) break;
            await writable.write(value);
          }
          await writable.close();
        } catch (e) {
          await writable.abort().catch(() => {});
          throw e;
        }
      } else await save(archive.blob, archive.manifest.id, signal);
      return `${archive.manifest.complete ? "Cadangan lengkap" : "Cadangan PARSIAL"} diserahkan ke peramban. Buka kembali berkas melalui Verifikasi; unduhan saja belum membuktikan berkas tersimpan.`;
    });
  };
  return (
    <section className="panel settings-panel">
      <div className="panel-title">
        <span>
          <ArchiveRestore size={18} />
          Cadangan & Pemulihan
        </span>
      </div>
      <div className="settings-content backup-recovery">
        <p>
          {t(
            "Semua proses lokal dan offline. Cadangan berisi data pribadi; simpan berkas di tempat aman. Tidak dienkripsi.",
          )}
        </p>
        <button
          className="button secondary"
          disabled={busy}
          onClick={exportBackup}
        >
          {t("Buat cadangan .worshipbak")}
        </button>
        <label>
          {t("Berkas cadangan")}
          <input
            aria-label="Berkas cadangan"
            type="file"
            accept=".worshipbak"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setStage(null);
              setPlan(null);
              setConfirmed(false);
            }}
          />
        </label>
        <button
          className="button secondary"
          disabled={busy || !file}
          onClick={() =>
            void run(async (signal) => {
              const a = await services.backup.verify(file!, signal);
              return `Verifikasi lulus: ${a.rows.length} data; ${a.manifest.complete ? "lengkap" : "PARSIAL: " + a.manifest.omissions.join("; ")}`;
            })
          }
        >
          {t("Verifikasi berkas")}
        </button>
        <button
          className="button secondary"
          disabled={busy || !file || !editable}
          onClick={() =>
            void run(async (signal) => {
              const s = await services.backup.stage(file!, signal);
              setStage(s);
              setPlan(null);
              return `Staging tervalidasi. ${s.manifest.complete ? "Lengkap" : "PARSIAL: " + s.manifest.omissions.join("; ")}`;
            })
          }
        >
          {t("Siapkan pemulihan")}
        </button>
        {stage && (
          <>
            <p>
              {stage.manifest.complete
                ? t("Arsip lengkap menurut manifest tervalidasi.")
                : t(
                    "CADANGAN SEBAGIAN — konten berikut tidak tersedia dalam pemulihan:",
                  )}
            </p>
            {!stage.manifest.complete && (
              <ul>
                {stage.manifest.omissions.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            )}
            <label>
              {t("Mode pemulihan")}
              <select
                aria-label="Mode pemulihan"
                disabled={busy}
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as RestoreMode);
                  setPlan(null);
                  setConfirmed(false);
                }}
              >
                <option value="fresh">{t("Workspace kosong")}</option>
                <option value="existing">
                  {t("Gabung · pertahankan data tujuan")}
                </option>
                <option value="both">
                  {t("Gabung · simpan keduanya jika aman")}
                </option>
              </select>
            </label>
            <button
              className="button secondary"
              disabled={busy || !editable}
              onClick={() =>
                void run(async () => {
                  const p = await services.restore.preview(stage, mode);
                  setPlan(p);
                  setConfirmed(false);
                  return "Periksa dampak pemulihan sebelum konfirmasi.";
                })
              }
            >
              {t("Tinjau konflik pemulihan")}
            </button>
          </>
        )}
        {plan && (
          <>
            <p className="field-help">
              {t(
                "Konfirmasi menyatakan Anda berhak menyimpan, memproyeksikan dan memulihkan konten ini pada profil tujuan sesuai lisensinya. Gabung mempertahankan pengaturan tujuan yang sudah ada. Perubahan tujuan atau Akhiri Sesi mewajibkan pratinjau ulang.",
              )}
            </p>
            <div className="backup-impact" aria-label="Dampak pemulihan">
              <ul>
                {plan.summary.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              {t("Saya memahami dampak pemulihan dan pilihan konflik")}
            </label>
            <button
              className="button primary"
              disabled={busy || !editable || !confirmed}
              onClick={() =>
                void run(async (signal) => {
                  await services.restore.publish(plan.id, confirmed, signal);
                  setPlan(null);
                  setConfirmed(false);
                  window.dispatchEvent(new Event("worship-restored"));
                  return "Pemulihan atomik selesai. Muat ulang aplikasi sebelum mengedit atau melanjutkan; tidak ada keluaran otomatis.";
                })
              }
            >
              {t("Jalankan pemulihan")}
            </button>
          </>
        )}
        <button
          className="button secondary"
          disabled={busy || !editable}
          onClick={() =>
            void run(async () => {
              if (
                !window.confirm(
                  t(
                    "Akhiri Sesi: layar hitam, tutup proyektor milik sesi ini, dan hentikan tayangan. Titik pulih tetap dipertahankan.",
                  ),
                )
              )
                return "Akhiri Sesi dibatalkan.";
              await presentation.endSession();
              setPlan(null);
              setConfirmed(false);
              return "Sesi berakhir dan proyektor ditutup. Pemulihan/perbaikan dapat dipublikasikan setelah validasi.";
            })
          }
        >
          {t("Akhiri Sesi untuk pemulihan / perbaikan")}
        </button>
        <p className="field-help">
          {t(
            "Hitam bukan Akhiri Sesi. Pemulihan tidak mengaktifkan tayangan. Tutup juga jendela keluaran lama yang tidak dimiliki sesi ini.",
          )}
        </p>
        {candidates.map((c) => (
          <div key={c.id}>
            <p>
              {t("Kandidat pemulihan")} {c.createdAt}
            </p>
            <button
              className="button secondary"
              disabled={busy || !editable}
              onClick={() =>
                void run(async (signal) => {
                  if (
                    !window.confirm(
                      t(
                        "Pilih titik pulih ini untuk tawaran Lanjutkan? Titik pulih sebelumnya dipertahankan sebagai kandidat lain; tidak ada Tayangkan otomatis.",
                      ),
                    )
                  )
                    return "Pemilihan dibatalkan";
                  await services.restore.activateCandidate(c.id, true, signal);
                  await presentation.loadRecovery();
                  return "Kandidat tersedia untuk Lanjutkan/Buang eksplisit. Video tetap dijeda.";
                })
              }
            >
              {t("Pilih kandidat pemulihan")}
            </button>
          </div>
        ))}
        <hr />
        <h3>Kesehatan Penyimpanan</h3>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            void run(async (signal) => {
              setHealth(await services.health.scan(false, signal));
              return "Periksa metadata selesai; bukan verifikasi semua byte.";
            })
          }
        >
          {t("Periksa metadata")}
        </button>
        <button
          className="button secondary"
          disabled={busy}
          onClick={() =>
            void run(async (signal) => {
              setHealth(await services.health.scan(true, signal));
              return "Periksa integritas penuh selesai.";
            })
          }
        >
          {t("Periksa integritas penuh")}
        </button>
        {health && (
          <>
            <p>
              {(health.bytes / 1048576).toFixed(1)} MiB payload ·{" "}
              {health.full ? t("hash diperiksa") : t("metadata saja")}
            </p>
            <div className="backup-impact">
              {health.findings.map((f) => (
                <div key={f.id}>
                  <p>
                    {f.severity}: {f.message}
                  </p>
                  {f.repair && (
                    <button
                      className="button secondary"
                      disabled={busy || !editable}
                      onClick={() =>
                        void run(async (signal) => {
                          if (
                            !window.confirm(
                              t(
                                "Bangun ulang hanya pin {id}? Tidak ada bytes dihapus.",
                                { id: f.id },
                              ),
                            )
                          )
                            return "Perbaikan dibatalkan";
                          await services.health.repair(
                            health.id,
                            f.id,
                            true,
                            signal,
                          );
                          setHealth(null);
                          return "Pin diperbaiki secara atomik. Jalankan pemeriksaan ulang.";
                        })
                      }
                    >
                      {t("Tinjau & konfirmasi perbaikan pin")}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        {stages.length > 0 && (
          <>
            <h3>{t("Staging tersimpan")}</h3>
            <p>
              {t(
                "Gangguan tidak memublikasikan data parsial. Verifikasi ulang berkas untuk melanjutkan; penghapusan sementara selalu eksplisit.",
              )}
            </p>
            {stages.map((s) => (
              <div key={s.id}>
                <span>{s.id}</span>
                <button
                  className="button secondary"
                  disabled={busy || !editable}
                  onClick={() =>
                    void run(async () => {
                      if (
                        !window.confirm(
                          t(
                            "Hapus hanya database sementara ini? Ruang kerja tidak dihapus.",
                          ),
                        )
                      )
                        return "Dibatalkan";
                      await services.backup.removeStage(s.id);
                      if (stage?.name === s.id) {
                        setStage(null);
                        setPlan(null);
                      }
                      return "Staging dihapus.";
                    })
                  }
                >
                  {t("Hapus sementara")}
                </button>
              </div>
            ))}
          </>
        )}
        <p role="status">{t(status)}</p>
        {busy && (
          <button
            className="button secondary"
            onClick={() => abort.current?.abort()}
          >
            {t("Batalkan operasi")}
          </button>
        )}
      </div>
    </section>
  );
}
