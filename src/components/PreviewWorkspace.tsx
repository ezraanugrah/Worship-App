import { t } from "../i18n";
import { useEffect } from "react";
import type {
  PresentationController,
  PresentationState,
} from "../presentation/controller";
import { frameText, type Deck } from "../presentation/models";
export function PreviewWorkspace({
  state,
  onDirty,
}: {
  controller?: PresentationController;
  state: PresentationState;
  editable?: boolean;
  onDirty?: (dirty: boolean) => void;
}) {
  const preview = state.preview,
    frame = preview?.deck.frames[preview.index];
  // Nothing is edited here any more (Edit teks is under Live Output).
  useEffect(() => onDirty?.(false), [preview, onDirty]);
  // No visible bar under Jadwal Ibadah any more: the Lirik column and Layar
  // Tayang already show what is picked. Screen readers still hear which
  // item and slide is ready, and when slides are being made.
  return (
    <section className="sr-only" aria-label="Ruang pratinjau">
      <span>{preview ? frame?.title || preview.deck.label : ""}</span>
      <span data-testid="preview-position">
        {preview
          ? `Slide ${preview.index + 1} dari ${preview.deck.frames.length}`
          : ""}
      </span>
      {state.preparing && <span role="status">{t("Menyiapkan slide…")}</span>}
    </section>
  );
}

/** One-line description of a slide (Jadwal Ibadah slide list). */
export function slideSummary(deck: Deck, index: number) {
  const frame = deck.frames[index];
  if (frame.kind === "media")
    return frame.media.kind === "video"
      ? "Video"
      : t("Halaman {n}", { n: frame.pageNumber });
  return frameText(deck, index) || t("(slide kosong)");
}
