import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";
import {
  DIRECTION_LABELS,
  TRANSITION_DIRECTIONS,
  TRANSITION_KINDS,
  TRANSITION_LABELS,
  TRANSITION_MAX_MS,
  TRANSITION_MIN_MS,
  usesDirection,
  type SlideTransition,
  type TransitionDirection,
  type TransitionKind,
} from "../presentation/transitions";
import { SlideTransitionLayer } from "./SlideTransition";
import { seconds } from "./TransitionSettings";

const LENGTHS = Array.from(
  { length: (TRANSITION_MAX_MS - TRANSITION_MIN_MS) / 100 + 1 },
  (_, i) => TRANSITION_MIN_MS + i * 100,
);
const IRIS = [
  ["out", "Dari tengah ke luar"],
  ["in", "Dari luar ke tengah"],
] as const;
/** "Blend · 0,5 detik", or "None" for a cut. */
const describe = (x: SlideTransition) =>
  x.kind === "none"
    ? TRANSITION_LABELS.none.name
    : `${TRANSITION_LABELS[x.kind].name} · ${seconds(x.ms)}`;

/**
 * Editor lagu › Transisi lagu: the song's own slide transition, or none of
 * its own (then the one in Pengaturan › Transisi slide is used). Controls
 * are named with aria-label/aria-labelledby, never a <label>: see the note
 * on Latar lagu in SongEditor.
 */
export function SongTransitionField({
  songId,
  value,
  main,
  onChange,
}: {
  songId: string;
  /** The song's own transition; null/undefined = the main one. */
  value: SlideTransition | null | undefined;
  /** Pengaturan › Transisi slide. */
  main: SlideTransition;
  onChange: (next: SlideTransition | null) => void;
}) {
  const own = value ?? null,
    shown = own ?? main,
    [sample, setSample] = useState(0),
    first = useRef(true);
  // Each change plays the small sample once, as in Pengaturan.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSample((n) => 1 - n);
  }, [own?.kind, own?.direction, own?.softEdges, own?.iris]);
  const set = (patch: Partial<SlideTransition>) =>
    own && onChange({ ...own, ...patch });
  const name = `song-transisi-${songId}`;
  return (
    <div className="song-transition">
      <span id={name}>{t("Transisi lagu")}</span>
      <span className="song-transition-row">
        <button
          type="button"
          className="transition-swatch"
          data-testid="song-transition-sample"
          aria-label={t("Putar contoh transisi")}
          title={t("Putar contoh transisi")}
          onClick={() => setSample((n) => 1 - n)}
        >
          <SlideTransitionLayer
            frameKey={`sample:${sample}`}
            normal
            transition={shown}
          >
            <span className="transition-swatch-slide" data-sample={sample}>
              {sample + 1}
            </span>
          </SlideTransitionLayer>
        </button>
        <select
          aria-labelledby={name}
          title={t(
            "Dipakai setiap kali slide lagu ini tampil. Tanpa pilihan, lagu memakai transisi di Pengaturan › Transisi slide.",
          )}
          value={own?.kind ?? ""}
          onChange={(e) =>
            onChange(
              e.target.value
                ? {
                    ...(own ?? main),
                    kind: e.target.value as TransitionKind,
                  }
                : null,
            )
          }
        >
          <option value="">
            {t("Transisi utama ({name})", { name: describe(main) })}
          </option>
          {TRANSITION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {`${TRANSITION_LABELS[kind].name} · ${t(TRANSITION_LABELS[kind].hint)}`}
            </option>
          ))}
        </select>
        {own && usesDirection(own.kind) && (
          <select
            aria-label={t("Arah gerak")}
            value={own.direction}
            onChange={(e) =>
              set({ direction: e.target.value as TransitionDirection })
            }
          >
            {TRANSITION_DIRECTIONS.map((direction) => (
              <option key={direction} value={direction}>
                {t(DIRECTION_LABELS[direction])}
              </option>
            ))}
          </select>
        )}
        {own?.kind === "wipe" && (
          <button
            type="button"
            className="button secondary transition-toggle"
            aria-pressed={own.softEdges}
            onClick={() => set({ softEdges: !own.softEdges })}
          >
            {t("Tepi lembut")}
          </button>
        )}
        {own?.kind === "iris" && (
          <select
            aria-label={t("Arah Iris")}
            value={own.iris}
            onChange={(e) => set({ iris: e.target.value as "out" | "in" })}
          >
            {IRIS.map(([iris, label]) => (
              <option key={iris} value={iris}>
                {t(label)}
              </option>
            ))}
          </select>
        )}
        {own && own.kind !== "none" && (
          <select
            aria-label={t("Lama transisi")}
            value={own.ms}
            onChange={(e) => set({ ms: Number(e.target.value) })}
          >
            {LENGTHS.map((ms) => (
              <option key={ms} value={ms}>
                {seconds(ms)}
              </option>
            ))}
          </select>
        )}
      </span>
    </div>
  );
}
