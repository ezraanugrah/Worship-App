import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, X } from "lucide-react";
import { frameText, type Deck } from "../presentation/models";
import { themeFor } from "../presentation/appearance";
import {
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  backgroundBrightness,
  backgroundIdentity,
  dimForBrightness,
} from "../themes/models";
import {
  LYRIC_MAX_PX,
  OUTLINE_MAX_PX,
  fontPx,
  outlinePx,
  percentOf,
} from "../presentation/fonts";
import { SlideCanvas } from "./SlideCanvas";
import {
  PresentationController,
  type PresentationState,
} from "../presentation/controller";
import { usePresentationShortcuts } from "../hooks/usePresentationShortcuts";
/** 75.4 → "1:15" */
const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};
export type LyricPatch = { fontSize?: number; outline?: number };
export function LiveControls({
  controller,
  state,
  editable,
  lyric,
  onLyric,
  onBrightness,
  songPart,
  onSaveText,
}: {
  controller: PresentationController;
  state: PresentationState;
  editable: boolean;
  /** Global lyric size and outline in px (Pengaturan › Tipografi lirik). */
  lyric: { fontSize: number; outline: number };
  /** Save a new size/outline and show the LIVE slide with it. */
  onLyric: (patch: LyricPatch) => void;
  /**
   * A new brightness for the picture/video background on screen (the song's
   * theme or Latar ayat), on every move of the slider: saved at once, and
   * the slide shown again with it once the slider rests.
   */
  onBrightness?: (themeId: string, dim: number) => void;
  /**
   * A song slide's part: its text in the song (all its slides), how many
   * slides it fills, and whether it is the locked empty part 1 of a song.
   */
  songPart?: (
    deck: Deck,
    index: number,
  ) => { text: string; slides: number; locked: boolean } | null;
  /** Edit teks: save the part's new text into the song (throws if not). */
  onSaveText?: (deck: Deck, index: number, text: string) => Promise<void>;
}) {
  const region = useRef<HTMLElement>(null);
  usePresentationShortcuts(controller, editable);
  const run = (action: () => unknown) => {
    try {
      const result = action();
      if (result instanceof Promise)
        void result.catch((e) => controller.report(e));
    } catch (e) {
      controller.report(e);
    }
  };
  const live = state.live;
  // The panel shows what the operator picked (song, slide, theme) until Go
  // Live sends it to the projector; after that it mirrors the projector.
  const staged = state.staged && state.preview ? state.preview : null;
  const shown = staged ?? live;
  // A theme's video background loops silently on the panel too.
  const stagedBackground = staged
    ? themeFor(staged.deck, staged.index)?.spec.background
    : undefined;
  const stagedBackgroundPlayback =
    stagedBackground?.kind === "video"
      ? {
          frameId: backgroundIdentity(stagedBackground),
          revision: 1,
          paused: false,
          position: 0,
          loop: true,
          muted: true,
          volume: 0,
          target: "preview",
        }
      : undefined;
  const frame = shown?.deck.frames[shown.index];
  // The background on screen: only a picture/video can be made brighter.
  const shownTheme = shown ? themeFor(shown.deck, shown.index) : undefined,
    shownBackground = shownTheme?.spec.background,
    picture =
      shownBackground?.kind === "image" || shownBackground?.kind === "video"
        ? shownBackground
        : null,
    pictureTheme = picture ? shownTheme!.id : null,
    pictureDim = picture?.dim ?? 0;
  // Size and outline sliders (1–100 %): shown at once, saved after a pause
  // so dragging does not rebuild the LIVE slide on every step.
  const [size, setSize] = useState(() =>
      percentOf(lyric.fontSize, LYRIC_MAX_PX),
    ),
    [outline, setOutline] = useState(() =>
      percentOf(lyric.outline, OUTLINE_MAX_PX),
    ),
    [light, setLight] = useState(() => backgroundBrightness(pictureDim)),
    commit = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => setLight(backgroundBrightness(pictureDim)),
    [pictureDim, pictureTheme],
  );
  useEffect(
    () => setSize(percentOf(lyric.fontSize, LYRIC_MAX_PX)),
    [lyric.fontSize],
  );
  useEffect(
    () => setOutline(percentOf(lyric.outline, OUTLINE_MAX_PX)),
    [lyric.outline],
  );
  useEffect(() => () => clearTimeout(commit.current), []);
  const later = (patch: LyricPatch) => {
    clearTimeout(commit.current);
    commit.current = setTimeout(() => onLyric(patch), 250);
  };
  // "Edit teks" for the slide on screen. A song slide's text is saved in
  // the song itself, so the change stays when the song is shown again.
  const [editing, setEditing] = useState(false),
    [text, setText] = useState(""),
    [original, setOriginal] = useState(""),
    [saving, setSaving] = useState(false),
    [editError, setEditError] = useState(""),
    // The slide being edited and its part, fixed while the window is open.
    [target, setTarget] = useState<{
      deck: Deck;
      index: number;
      slides: number;
    } | null>(null);
  const textFrame =
    frame && frame.kind !== "media" && frame.kind !== "scripture";
  const part =
    shown && textFrame ? (songPart?.(shown.deck, shown.index) ?? null) : null;
  useEffect(() => {
    if (!textFrame) setEditing(false);
  }, [textFrame]);
  function openEditor() {
    if (!shown || part?.locked) return;
    const value = part ? part.text : frameText(shown.deck, shown.index);
    setText(value);
    setOriginal(value);
    setEditError("");
    setTarget(
      part && onSaveText
        ? { deck: shown.deck, index: shown.index, slides: part.slides }
        : null,
    );
    setEditing(true);
  }
  /** Save the song part's text; the window closes once it is saved. */
  async function saveText(value: string) {
    if (!target || !onSaveText || saving) return;
    setSaving(true);
    setEditError("");
    try {
      await onSaveText(target.deck, target.index, value);
      setEditing(false);
    } catch (e) {
      setEditError(t(e instanceof Error ? e.message : String(e)));
    } finally {
      setSaving(false);
    }
  }
  /** Closing keeps what was typed: a changed song text is saved first. */
  function closeEditor() {
    if (target && text !== original && text.trim()) void saveText(text);
    else setEditing(false);
  }
  async function applyEdit(value: string) {
    try {
      if (staged) {
        // Not on the projector yet: the edit goes with the next Go Live.
        const source = staged.deck.pages[staged.deck.frames[staged.index].page];
        await controller.apply(
          value.trim() ? value : source.text,
          staged.deck.style,
          !value.trim() || value === source.text,
        );
      } else controller.editLive(value);
      setEditing(false);
    } catch (e) {
      controller.report(e);
    }
  }
  const step = (delta: number) =>
    run(() =>
      staged
        ? controller.select(staged.index + delta)
        : controller.navigate(delta),
    );
  const duration =
    frame?.kind === "media" ? (frame.media.duration ?? 0) : undefined;
  // Projector playback in the footer, like "Slide 1 dari 1" under Preview.
  const playbackStatus = live?.playback
    ? state.playbackFeedback?.frameId === live.playback.frameId
      ? `${state.playbackFeedback.paused ? "Dijeda" : "Diputar"} · ${clock(state.playbackFeedback.position)}${duration ? ` / ${clock(duration)}` : ""}${state.playbackFeedback.error ? ` · ${t(state.playbackFeedback.error)}` : ""}`
      : t("Menunggu status pemutaran proyektor")
    : live?.backgroundPlayback
      ? state.backgroundFeedback?.frameId === live.backgroundPlayback.frameId
        ? `Latar ${state.backgroundFeedback.paused ? "Dijeda" : "Diputar"} · ${clock(state.backgroundFeedback.position)}${state.backgroundFeedback.error ? ` · ${t(state.backgroundFeedback.error)}` : ""}`
        : `Latar ${live.backgroundPlayback.paused ? "Dijeda" : t("Putar diminta")}`
      : "";
  return (
    <section
      className="panel live"
      aria-label="Kontrol layar tayang"
      data-staged={staged ? "true" : undefined}
      ref={region}
      tabIndex={0}
    >
      <div className="pane-head">
        <h2 className="pane-title">
          Layar Tayang
          <span className="pane-subject">
            {shown
              ? ` - ${shown.deck.frames[shown.index]?.title || shown.deck.label}`
              : ""}
          </span>
          {staged && (
            <span
              className="staged-badge"
              data-testid="staged-badge"
              title={t(
                "Belum tampil di proyektor. Klik Tayangkan untuk menampilkannya.",
              )}
            >
              {t("Belum tayang · klik Tayangkan")}
            </span>
          )}
        </h2>
        <span
          className="pane-status"
          data-connected={
            state.connection.status === "Tersinkron" ? "true" : undefined
          }
          data-testid="connection-status"
          title={t(
            "Layar penuh: {fs} · Mode: {mode} · Dikirim {sent} · Dirender {shown} · Pintasan ← → PgUp PgDn Spasi B C",
            {
              fs: state.connection.fullscreen ? t("aktif") : t("tidak aktif"),
              mode: live?.mode ?? "black",
              sent: state.sequence,
              shown: state.connection.ack < 0 ? "—" : state.connection.ack,
            },
          )}
        >
          {t(state.connection.status)}
        </span>
      </div>
      {/* Live Output: the monitor, then one row with slide steps, lyric
          size/outline and Edit teks. */}
      <div className="output-area output-fill">
        <div className="output-frame">
          <div className="presentation-canvas">
            {staged ? (
              <SlideCanvas
                deck={staged.deck}
                index={staged.index}
                mode="normal"
                nonce="preview"
                backgroundPlayback={stagedBackgroundPlayback}
              />
            ) : (
              <SlideCanvas
                deck={live?.deck ?? null}
                index={live?.index}
                mode={live?.mode ?? "black"}
                role="monitor"
                playback={live?.playback}
                backgroundPlayback={live?.backgroundPlayback}
                alert={live?.alert?.text}
                transition={live?.transition}
                follow={state.playbackFeedback}
                backgroundFollow={state.backgroundFeedback}
              />
            )}
          </div>
        </div>
        <div className="output-foot">
          <span>
            {shown
              ? `Slide ${shown.index + 1} dari ${shown.deck.frames.length}${
                  !staged && live?.mode === "black"
                    ? " · BLACK"
                    : !staged && live?.mode === "clearText"
                      ? " · CLEAR TEXT"
                      : ""
                }`
              : ""}
          </span>
          <div className="step-buttons">
            <button
              className="step"
              aria-label="Slide tayang sebelumnya"
              disabled={!editable || !shown || shown.index === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              className="step"
              aria-label="Slide tayang berikutnya"
              disabled={
                !editable ||
                !shown ||
                shown.index === shown.deck.frames.length - 1
              }
              onClick={() => step(1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
          <label
            className="foot-range"
            title={t("Ukuran huruf lirik (semua slide)")}
          >
            {t("Ukuran")}
            <input
              type="range"
              aria-label="Ukuran huruf tayangan"
              min="1"
              max="100"
              value={size}
              disabled={!editable}
              onChange={(e) => {
                const value = Number(e.target.value);
                setSize(value);
                later({ fontSize: fontPx(value) });
              }}
            />
            <output>{size}%</output>
          </label>
          <label
            className="foot-range"
            title={t("Tebal garis tepi hitam lirik")}
          >
            Garis tepi
            <input
              type="range"
              aria-label="Garis tepi tayangan"
              min="1"
              max="100"
              value={outline}
              disabled={!editable}
              onChange={(e) => {
                const value = Number(e.target.value);
                setOutline(value);
                later({ outline: outlinePx(value) });
              }}
            />
            <output>{outline}%</output>
          </label>
          <label
            className="foot-range"
            title={
              picture
                ? t(
                    "Kecerahan latar gambar/video di laptop ini (100% = sesuai aslinya)",
                  )
                : t("Kecerahan hanya untuk latar gambar/video")
            }
          >
            {t("Terang")}
            <input
              type="range"
              aria-label="Kecerahan latar tayangan"
              min={BRIGHTNESS_MIN}
              max={BRIGHTNESS_MAX}
              step={5}
              value={picture ? light : 100}
              disabled={!editable || !picture || !onBrightness}
              onChange={(e) => {
                const value = Number(e.target.value);
                setLight(value);
                if (pictureTheme)
                  onBrightness?.(pictureTheme, dimForBrightness(value));
              }}
            />
            <output data-testid="live-brightness">
              {picture ? `${light}%` : "—"}
            </output>
          </label>
          <button
            className="button secondary edit-open"
            aria-haspopup="dialog"
            title={
              !frame
                ? t("Pilih lagu atau slide dulu")
                : frame.kind === "media"
                  ? t("Slide media tidak punya teks")
                  : frame.kind === "scripture"
                    ? t("Teks Alkitab baca-saja")
                    : part?.locked
                      ? t("Bagian Kosong tidak diisi")
                      : part
                        ? t("Ubah teks bagian ini; tersimpan di lagu")
                        : staged
                          ? t("Ubah teks slide ini sebelum Tayangkan")
                          : t("Ubah teks slide yang sedang tayang")
            }
            disabled={!editable || !textFrame || !!part?.locked}
            onClick={openEditor}
          >
            <Pencil size={13} /> {t("Edit teks")}
          </button>
        </div>
        {/* Same slot as under Preview Output, so both monitors keep the
            same size and position whatever is on screen. */}
        <div className="output-slot">
          {playbackStatus && (
            <span
              className="output-status"
              role="status"
              title={playbackStatus}
            >
              {playbackStatus}
            </span>
          )}
          {live?.backgroundPlayback && (
            <fieldset
              className="slot-controls"
              disabled={!editable}
              aria-label="Kontrol latar tayangan"
            >
              <button
                className="button secondary"
                disabled={live.mode === "black"}
                title={t(
                  "Video latar tanpa suara. Setelah dimuat ulang atau dipulihkan, putar lagi.",
                )}
                onClick={() => run(() => controller.background(false))}
              >
                Putar latar
              </button>
              <button
                className="button secondary"
                onClick={() => run(() => controller.background(true))}
              >
                Jeda latar
              </button>
              <span className="field-help">{t("silent")}</span>
            </fieldset>
          )}
          {live?.playback && (
            <fieldset
              className="slot-controls"
              disabled={!editable}
              aria-label="Kontrol video tayangan"
            >
              <button
                className="button secondary"
                disabled={live.mode === "black"}
                onClick={() => run(() => controller.video({ paused: false }))}
              >
                Putar video
              </button>
              <button
                className="button secondary"
                onClick={() => run(() => controller.video({ paused: true }))}
              >
                Jeda video
              </button>
              <label>
                <input
                  type="checkbox"
                  aria-label="Ulangi video"
                  checked={live.playback.loop}
                  onChange={(e) =>
                    run(() => controller.video({ loop: e.target.checked }))
                  }
                />{" "}
                Loop
              </label>
              <label>
                <input
                  type="checkbox"
                  aria-label="Bisukan video"
                  checked={live.playback.muted}
                  onChange={(e) =>
                    run(() => controller.video({ muted: e.target.checked }))
                  }
                />{" "}
                Mute
              </label>
              <label className="slot-volume">
                <input
                  type="range"
                  aria-label="Volume video"
                  min="0"
                  max="200"
                  step="5"
                  title={t(
                    "Volume video. Di atas 100% = penguat volume (suara bisa pecah jika video sudah keras)",
                  )}
                  value={live.playback.volume * 100}
                  onChange={(e) =>
                    run(() =>
                      controller.video({
                        volume: Number(e.target.value) / 100,
                      }),
                    )
                  }
                />
                <output>{Math.round(live.playback.volume * 100)}%</output>
              </label>
            </fieldset>
          )}
        </div>
        {state.connection.error && (
          <p className="save-message live-error" role="status">
            {t(state.connection.error)}
          </p>
        )}
      </div>
      {editing && shown && frame && (
        <div
          className="dialog-backdrop"
          onKeyDown={(e) => {
            if (e.key === "Escape") closeEditor();
          }}
        >
          <div
            className="edit-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Edit teks tayangan"
          >
            <div className="pane-head">
              <h3 className="pane-title">
                {t("Edit teks tayangan")}
                <span className="pane-subject">
                  {` - ${frame.title} · ${frame.label}`}
                </span>
              </h3>
              <button
                className="pane-icon"
                aria-label="Tutup edit teks"
                onClick={closeEditor}
              >
                <X size={14} />
              </button>
            </div>
            <fieldset className="slide-editor" disabled={!editable || saving}>
              <textarea
                autoFocus
                aria-label="Teks slide tayangan"
                maxLength={30000}
                rows={Math.min(10, Math.max(4, text.split("\n").length + 1))}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {target ? (
                <div className="edit-actions">
                  <span className="edit-spacer" />
                  <button
                    className="button secondary"
                    title={t("Kembalikan teks seperti saat dibuka")}
                    disabled={text === original}
                    onClick={() => setText(original)}
                  >
                    {t("Atur ulang")}
                  </button>
                  <button
                    className="button primary"
                    disabled={text === original || !text.trim()}
                    onClick={() => void saveText(text)}
                  >
                    {saving ? t("Menyimpan…") : t("Simpan")}
                  </button>
                </div>
              ) : (
                <div className="edit-actions">
                  <span className="edit-spacer" />
                  <button
                    className="button secondary"
                    title={t("Kembalikan teks sumber")}
                    onClick={() =>
                      void applyEdit(shown.deck.pages[frame.page].text)
                    }
                  >
                    Atur ulang
                  </button>
                  <button
                    className="button primary"
                    disabled={text === frameText(shown.deck, shown.index)}
                    onClick={() => void applyEdit(text)}
                  >
                    {staged ? t("Terapkan") : t("Terapkan ke tayangan")}
                  </button>
                </div>
              )}
              {editError && (
                <p className="save-message live-error" role="alert">
                  {editError}
                </p>
              )}
              <p className="field-help edit-note">
                {target
                  ? target.slides > 1
                    ? t(
                        "Tersimpan di lagu (Musik dan semua jadwal). Bagian ini mengisi {n} slide; teks di sini untuk seluruh bagian.",
                        { n: target.slides },
                      )
                    : t(
                        "Tersimpan di lagu (Musik dan semua jadwal), juga saat lagu dibuka lagi.",
                      )
                  : staged
                    ? t(
                        "Belum tayang: tampil di proyektor setelah Tayangkan. Hanya slide ini; lagu di Musik tidak berubah.",
                      )
                    : t(
                        "Langsung tampil di layar jemaat. Hanya slide ini; lagu di Musik tidak berubah.",
                      )}
              </p>
            </fieldset>
          </div>
        </div>
      )}
    </section>
  );
}
