import { t } from "../i18n";
import type { PresentationController } from "../presentation/controller";
import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { useThemes } from "../hooks/useThemes";
import {
  SCRIPTURE_THEME_ID,
  validAdvanced,
  advancedDefaults,
} from "../themes/models";
export function AdvancedSettings({
  services,
  editable,
  onCalibration,
}: {
  services: ReturnType<typeof useThemes>;
  editable: boolean;
  onCalibration: () => void;
  /** Kept for callers; projector windows are opened from the top bar. */
  controller?: PresentationController;
}) {
  const [draft, setDraft] = useState(services.settings),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  useEffect(() => setDraft(services.settings), [services.settings.revision]);
  return (
    <section
      className="panel settings-panel advanced-settings"
      aria-label="Pengaturan lanjutan"
    >
      <div className="panel-title">
        <span>
          <SlidersHorizontal size={18} />
          Latar & Pengaturan Lanjutan
        </span>
      </div>
      <fieldset disabled={!editable || saving}>
        <label>
          Latar bawaan
          <select
            aria-label="Latar bawaan"
            value={draft.defaultThemeId ?? ""}
            onChange={(e) =>
              setDraft({ ...draft, defaultThemeId: e.target.value || null })
            }
          >
            <option value="">{t("Tanpa tema (latar hitam)")}</option>
            {services.themes
              .filter((th) => th.id !== SCRIPTURE_THEME_ID)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Ukuran acuan layar
          <select
            aria-label="Ukuran acuan layar"
            value={draft.reference}
            onChange={(e) =>
              setDraft({
                ...draft,
                reference: Number(e.target.value) as 720 | 1080,
              })
            }
          >
            <option value={1080}>1920 × 1080 · 16:9</option>
            <option value={720}>1280 × 720 · 16:9</option>
          </select>
        </label>
        <label>
          Penyesuaian tampilan
          <select
            aria-label="Penyesuaian tampilan"
            value={draft.scaling}
            onChange={(e) =>
              setDraft({
                ...draft,
                scaling: e.target.value as "fit" | "no-upscale",
              })
            }
          >
            <option value="fit">{t("Pas · rasio tetap")}</option>
            <option value="no-upscale">{t("Pas tanpa memperbesar")}</option>
          </select>
        </label>
        <label>
          <input
            aria-label="Kurangi gerakan"
            type="checkbox"
            checked={draft.reducedMotion}
            onChange={(e) =>
              setDraft({ ...draft, reducedMotion: e.target.checked })
            }
          />{" "}
          {t("Kurangi gerakan di Pratinjau")}
        </label>
        <label>
          <input
            aria-label="Contrast warnings"
            type="checkbox"
            checked={draft.contrastWarnings}
            onChange={(e) =>
              setDraft({ ...draft, contrastWarnings: e.target.checked })
            }
          />{" "}
          {t("Peringatan kontras")}
        </label>
        <p className="field-help">
          {t(
            "Latar bawaan = latar yang sedang dipakai (sama dengan pilihan di tab Latar), untuk lagu yang ditampilkan berikutnya; tayangan tidak berubah. Huruf dan ukuran lirik diatur di Tipografi lirik. Ukuran acuan layar tidak mengubah resolusi monitor fisik. Latar video tema selalu tanpa suara dan berputar sendiri saat tayang.",
          )}
        </p>
        <button
          className="button primary"
          disabled={!validAdvanced(draft)}
          onClick={async () => {
            setSaving(true);
            setError("");
            try {
              await services.repo.saveSettings(
                draft,
                services.settings.revision,
              );
              await services.reload();
              setError(t("Pengaturan lanjutan tersimpan lokal"));
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {t("Simpan pengaturan lanjutan")}
        </button>
      </fieldset>
      <div className="settings-actions">
        <button
          className="button secondary"
          disabled={!editable || saving}
          onClick={async () => {
            if (
              !window.confirm(
                t(
                  "Atur ulang pengaturan lanjutan ke bawaan? Tema, media, lagu, dan tayangan tidak dihapus/diubah.",
                ),
              )
            )
              return;
            setSaving(true);
            try {
              await services.repo.saveSettings(
                { ...advancedDefaults },
                services.settings.revision,
              );
              await services.reload();
              setError(t("Pengaturan lanjutan direset"));
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setSaving(false);
            }
          }}
        >
          {t("Atur ulang pengaturan lanjutan")}
        </button>
        <button className="button secondary" onClick={onCalibration}>
          {t("Siapkan kalibrasi di Pratinjau")}
        </button>
      </div>
      {error && <p role="status">{t(error)}</p>}
      {services.error && <p role="alert">{t(services.error)}</p>}
      <p className="field-help">
        {t(
          "Kalibrasi tampil di panel Layar Tayang dulu; ke proyektor hanya dengan Tayangkan. Buka proyektor dengan tombol Tayang di kanan atas (Layar/Layar penuh di kiri atas); jika izin layar ditolak, pindahkan jendela secara manual.",
        )}
      </p>
    </section>
  );
}
