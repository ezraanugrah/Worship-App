import { t } from "../i18n";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  Eraser,
  Image as ImageIcon,
  ListMusic,
  Music,
  X,
} from "lucide-react";
import { move, type Schedule, type Workspace } from "../domain/models";
import { SONG_DRAG_TYPE } from "./SongsLibrary";
import { scheduleLabel, weekName } from "../domain/weeks";
import { AssetThumbnail, MEDIA_DRAG_TYPE } from "./MediaLibrary";

/** A slide of the item open in Preview (listed in the Lirik column). */
export type ScheduleSlide = {
  index: number;
  label: string;
  text: string;
  current: boolean;
  /**
   * Song slides: which song (in which schedule item) and which place in its
   * presentation order the slide belongs to. Dragging a slide in the Lirik
   * column moves that whole part within the song's order.
   */
  part?: { song: string; at: number };
};

/**
 * Schedule (left column): the active Week, one row per item with its title.
 * The item open in Preview is highlighted; its slides and lyrics show in the
 * Lirik column next to it (SlidesPanel), so this list stays short. Songs and
 * media are added by dragging them here from the library below.
 */
export function SchedulePanel({
  data,
  editable,
  busy,
  onClear,
  onRemove,
  onReorder,
  onInspect,
  slideCounts,
  onAddSong,
  onAddMedia,
  openItemId,
  footer,
}: {
  data: Workspace;
  slideCounts?: Record<string, number>;
  editable: boolean;
  busy: boolean;
  /** Remove every item from the Week (songs stay in Musik). */
  onClear: (s: Schedule) => void;
  onRemove: (s: Schedule, itemId: string) => void;
  onReorder: (s: Schedule, ids: string[]) => void;
  onInspect: (itemId: string) => void;
  /** A song dragged from the SONGS tab was dropped (null: no Week yet). */
  onAddSong: (s: Schedule | null, songId: string) => void;
  /** A media card (JSON MediaSelection) was dropped (null: no Week yet). */
  onAddMedia: (s: Schedule | null, payload: string) => void;
  /** Schedule item currently shown in Preview (highlighted). */
  openItemId?: string | null;
  /** Shown at the bottom of the panel: what Go Live will show next. */
  footer?: ReactNode;
}) {
  const schedule = data.schedules.find((s) => s.id === data.activeId),
    [announcement, setAnnouncement] = useState(""),
    [dropping, setDropping] = useState(false);
  const dragKind = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer.types);
    return types.includes(SONG_DRAG_TYPE)
      ? "song"
      : types.includes(MEDIA_DRAG_TYPE)
        ? "media"
        : null;
  };
  // Drops always work: without an active Week the dashboard creates one.
  const accepts = (e: React.DragEvent) =>
    editable && !busy && dragKind(e) !== null;
  const drag = useRef<string | null>(null),
    // Row being dragged and the row it would land on (drop marker).
    [dragging, setDragging] = useState<number | null>(null),
    [dropOn, setDropOn] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null),
    pendingFocus = useRef<string | null>(null);
  // After Alt+Up/Down the moved item keeps the keyboard focus.
  useLayoutEffect(() => {
    if (!busy && pendingFocus.current && schedule) {
      listRef.current
        ?.querySelector<HTMLButtonElement>(
          `[data-item-id="${CSS.escape(pendingFocus.current)}"] .item-inspect`,
        )
        ?.focus();
      pendingFocus.current = null;
    }
  }, [busy, schedule]);
  function endDrag() {
    drag.current = null;
    setDragging(null);
    setDropOn(null);
  }
  function reorder(from: number, to: number, keepFocus = false) {
    if (!schedule) return;
    const ids = move(schedule.itemIds, from, to);
    if (ids === schedule.itemIds) return;
    if (keepFocus) pendingFocus.current = schedule.itemIds[from];
    onReorder(schedule, ids);
    setAnnouncement(t("Item dipindahkan ke posisi {n}.", { n: to + 1 }));
  }
  return (
    <section
      className="panel schedule"
      aria-label="Jadwal ibadah"
      aria-busy={busy || undefined}
      data-dropping={dropping ? "true" : undefined}
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDropping(false);
      }}
      onDrop={(e) => {
        setDropping(false);
        if (!editable || busy) return;
        const song = e.dataTransfer.getData(SONG_DRAG_TYPE),
          media = e.dataTransfer.getData(MEDIA_DRAG_TYPE);
        if (!song && !media) return;
        e.preventDefault();
        if (song) {
          onAddSong(schedule ?? null, song);
          setAnnouncement(t("Lagu ditambahkan ke jadwal."));
        } else {
          onAddMedia(schedule ?? null, media);
          setAnnouncement(t("Media ditambahkan ke jadwal."));
        }
      }}
    >
      <div className="pane-head">
        <h2 className="pane-title">
          {t("Jadwal Ibadah")}
          <span className="pane-subject">
            {` - ${scheduleLabel(schedule?.name ?? weekName(1))}`}
          </span>
        </h2>
        <span
          className="pane-status"
          data-testid="schedule-count"
          title={t("Tarik dari Musik/Media · seret untuk urutkan")}
        >
          {t("{n} item", { n: schedule?.itemIds.length ?? 0 })}
        </span>
        <div className="pane-actions">
          <button
            className="pane-icon danger"
            aria-label="Kosongkan jadwal"
            title={t("Kosongkan jadwal (lagu di Musik tidak dihapus)")}
            disabled={
              !editable || busy || !schedule || schedule.itemIds.length === 0
            }
            onClick={() => schedule && onClear(schedule)}
          >
            <Eraser size={13} />
          </button>
        </div>
      </div>
      <div className="pane-body schedule-list" data-testid="week-drop-zone">
        <div className="drop-hint" aria-hidden="true">
          {t("Lepas di sini")} → {scheduleLabel(schedule?.name ?? weekName(1))}
        </div>
        {!schedule || schedule.itemIds.length === 0 ? (
          <div className="empty-schedule">
            <span className="empty-icon">
              <ListMusic size={22} />
            </span>
            <h3>{t("Tarik lagu dari Musik ke sini")}</h3>
            <p>
              {t(
                "Pilih Minggu 1–4 di tab Lagu · media dari tab Media juga bisa",
              )}
            </p>
          </div>
        ) : (
          <ol
            ref={listRef}
            className="schedule-items"
            aria-label="Urutan jadwal"
          >
            {schedule.itemIds.map((itemId, index) => {
              const item = data.items.find((i) => i.id === itemId),
                song = data.songs.find((s) => s.id === item?.songId);
              const asset =
                item?.type === "media"
                  ? data.mediaAssets?.find((a) => a.id === item.media.assetId)
                  : undefined;
              const available =
                !!song ||
                !!asset ||
                (item?.type === "scripture" &&
                  data.translations?.some(
                    (t) => t.id === item.selection.datasetId,
                  ));
              const title =
                item?.type === "media"
                  ? item.label
                  : item?.type === "scripture"
                    ? item.selection.label
                    : song?.title;
              const open = itemId === openItemId;
              const detail =
                item?.type === "media"
                  ? t("Media · {n} halaman/bingkai", {
                      n: item.media.pages.length,
                    })
                  : item?.type === "scripture"
                    ? t("Alkitab · {n} ayat", {
                        n: item.selection.verseIds.length,
                      })
                    : song
                      ? slideCounts?.[itemId] !== undefined
                        ? t("Lagu · {n} slide", { n: slideCounts[itemId] })
                        : t("Lagu · {n} bagian", { n: song.order.length })
                      : t("Sumber tidak tersedia");
              return (
                <li
                  key={itemId}
                  data-testid="schedule-item"
                  data-item-id={itemId}
                  data-open={open ? "true" : undefined}
                  draggable={editable && !busy}
                  data-dragging={dragging === index ? "true" : undefined}
                  // Dragged down it lands below this row, dragged up above it.
                  data-drop={
                    dragging !== null && dropOn === index && dragging !== index
                      ? dragging < index
                        ? "after"
                        : "before"
                      : undefined
                  }
                  onDragStart={(e) => {
                    drag.current = itemId;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", itemId);
                    setDragging(index);
                  }}
                  onDragOver={(e) => {
                    if (!editable || busy || !drag.current) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dropOn !== index) setDropOn(index);
                  }}
                  onDrop={(e) => {
                    if (!drag.current) return;
                    e.preventDefault();
                    e.stopPropagation();
                    if (editable && !busy)
                      reorder(schedule.itemIds.indexOf(drag.current), index);
                    endDrag();
                  }}
                  onDragEnd={endDrag}
                >
                  <div className="schedule-item-top">
                    <button
                      className="item-inspect"
                      disabled={!available}
                      aria-current={open ? "true" : undefined}
                      aria-keyshortcuts={
                        editable ? "Alt+ArrowUp Alt+ArrowDown" : undefined
                      }
                      onClick={() => available && onInspect(itemId)}
                      onKeyDown={(e) => {
                        if (
                          !editable ||
                          busy ||
                          !e.altKey ||
                          (e.key !== "ArrowUp" && e.key !== "ArrowDown")
                        )
                          return;
                        e.preventDefault();
                        reorder(
                          index,
                          index + (e.key === "ArrowUp" ? -1 : 1),
                          true,
                        );
                      }}
                    >
                      <span className="sched-thumb" data-kind={item?.type}>
                        {asset ? (
                          <AssetThumbnail refValue={asset.thumbnail} />
                        ) : item?.type === "scripture" ? (
                          <BookOpen size={16} />
                        ) : item?.type === "media" ? (
                          <ImageIcon size={16} />
                        ) : (
                          <Music size={16} />
                        )}
                      </span>
                      <span className="sched-text">
                        <strong>
                          {index + 1}. {title ?? t("Sumber tidak tersedia")}
                        </strong>
                        <small>{detail}</small>
                      </span>
                    </button>
                    <div className="item-controls">
                      <button
                        className="pane-icon danger"
                        aria-label={`Hapus item ${index + 1} dari jadwal`}
                        disabled={!editable || busy}
                        onClick={() => onRemove(schedule, itemId)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <span className="sr-only" aria-live="polite">
          {announcement}
        </span>
      </div>
      {footer}
    </section>
  );
}
