import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Layers,
  Play,
} from "lucide-react";
import { t } from "../i18n";
import {
  DIRECTION_LABELS,
  TRANSITION_DIRECTIONS,
  TRANSITION_KINDS,
  TRANSITION_LABELS,
  TRANSITION_MAX_MS,
  TRANSITION_MIN_MS,
  reducedMotion,
  usesDirection,
  type SlideTransition,
  type TransitionDirection,
} from "../presentation/transitions";
import { SlideTransitionLayer } from "./SlideTransition";

const ARROWS: Record<TransitionDirection, ReactNode> = {
  left: <ArrowLeft size={15} aria-hidden="true" />,
  right: <ArrowRight size={15} aria-hidden="true" />,
  up: <ArrowUp size={15} aria-hidden="true" />,
  down: <ArrowDown size={15} aria-hidden="true" />,
};
const SAMPLES = [
  { part: "Verse 1", text: "Kau Raja di atas segala raja" },
  { part: "Chorus", text: "Kudus, kudus, kudus\nTuhan Allah Mahakuasa" },
];
/** "0,5 detik": a transition length as shown to the operator. */
export const seconds = (ms: number) =>
  `${(ms / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} ${t("detik")}`;

/** Pengaturan › Transisi slide: the effect used when the slide changes. */
export function TransitionSettings({
  value,
  onChange,
  disabled,
}: {
  value: SlideTransition;
  onChange: (next: SlideTransition) => void;
  disabled: boolean;
}) {
  const [sample, setSample] = useState(0),
    first = useRef(true),
    still = reducedMotion();
  const set = (patch: Partial<SlideTransition>) =>
    onChange({ ...value, ...patch });
  // Each change plays the sample once, so the effect is seen at once.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setSample((n) => 1 - n);
  }, [value.kind, value.direction, value.softEdges, value.iris]);
  const shown = SAMPLES[sample];
  return (
    <>
      <section className="panel settings-panel transition-settings">
        <div className="panel-title">
          <span>
            <Layers size={18} aria-hidden="true" />
            {t("Efek transisi")}
          </span>
        </div>
        <fieldset disabled={disabled}>
          <div
            className="transition-kinds"
            role="radiogroup"
            aria-label={t("Efek transisi")}
          >
            {TRANSITION_KINDS.map((kind) => (
              <label
                key={kind}
                className={
                  value.kind === kind
                    ? "transition-kind selected"
                    : "transition-kind"
                }
              >
                <input
                  type="radio"
                  name="transition-kind"
                  value={kind}
                  checked={value.kind === kind}
                  onChange={() => set({ kind })}
                />
                <strong>{TRANSITION_LABELS[kind].name}</strong>
                <small>{t(TRANSITION_LABELS[kind].hint)}</small>
              </label>
            ))}
          </div>
          {usesDirection(value.kind) && (
            <div
              className="transition-options"
              role="radiogroup"
              aria-label={t("Arah gerak")}
            >
              <span className="transition-options-title">
                {t("Arah gerak")}
              </span>
              <span className="transition-segments">
                {TRANSITION_DIRECTIONS.map((direction) => (
                  <label
                    key={direction}
                    className={
                      value.direction === direction ? "selected" : undefined
                    }
                  >
                    <input
                      type="radio"
                      name="transition-direction"
                      value={direction}
                      checked={value.direction === direction}
                      onChange={() => set({ direction })}
                    />
                    {ARROWS[direction]}
                    {t(DIRECTION_LABELS[direction])}
                  </label>
                ))}
              </span>
            </div>
          )}
          {value.kind === "wipe" && (
            <label className="toggle-row transition-soft">
              {t("Tepi lembut (Soft Edges)")}
              <input
                type="checkbox"
                checked={value.softEdges}
                onChange={(e) => set({ softEdges: e.target.checked })}
              />
            </label>
          )}
          {value.kind === "iris" && (
            <div
              className="transition-options"
              role="radiogroup"
              aria-label={t("Arah Iris")}
            >
              <span className="transition-options-title">{t("Arah Iris")}</span>
              <span className="transition-segments">
                {(
                  [
                    ["out", "Dari tengah ke luar"],
                    ["in", "Dari luar ke tengah"],
                  ] as const
                ).map(([iris, label]) => (
                  <label
                    key={iris}
                    className={value.iris === iris ? "selected" : undefined}
                  >
                    <input
                      type="radio"
                      name="transition-iris"
                      value={iris}
                      checked={value.iris === iris}
                      onChange={() => set({ iris })}
                    />
                    {t(label)}
                  </label>
                ))}
              </span>
            </div>
          )}
          {value.kind !== "none" && (
            <label className="transition-length">
              {t("Lama transisi")} <output>{seconds(value.ms)}</output>
              <input
                type="range"
                aria-label={t("Lama transisi")}
                min={TRANSITION_MIN_MS / 100}
                max={TRANSITION_MAX_MS / 100}
                step="1"
                value={Math.round(value.ms / 100)}
                onChange={(e) => set({ ms: Number(e.target.value) * 100 })}
              />
            </label>
          )}
          <p className="field-help">
            {t(
              "Dipakai setiap kali slide berganti, di proyektor dan di Layar Tayang. Hitam dan Kosongkan selalu langsung.",
            )}
          </p>
          {still && (
            <p className="field-help transition-still" role="note">
              {t(
                "Laptop ini memakai setelan “Kurangi gerakan”, jadi slide berganti langsung tanpa animasi. Matikan setelan itu di laptop untuk memakai transisi.",
              )}
            </p>
          )}
        </fieldset>
      </section>
      <section className="panel settings-panel">
        <div className="panel-title">
          <span>
            <Play size={18} aria-hidden="true" />
            {t("Contoh transisi")}
          </span>
        </div>
        <div className="settings-content">
          <div className="transition-demo" data-testid="transition-demo">
            <SlideTransitionLayer
              frameKey={`sample:${sample}`}
              normal
              transition={value}
            >
              <div className="transition-demo-slide" data-sample={sample}>
                <small>{shown.part}</small>
                <span>{shown.text}</span>
              </div>
            </SlideTransitionLayer>
          </div>
          <button
            type="button"
            className="button secondary transition-play"
            onClick={() => setSample((n) => 1 - n)}
          >
            <Play size={14} aria-hidden="true" />
            {t("Putar contoh")}
          </button>
        </div>
      </section>
    </>
  );
}
