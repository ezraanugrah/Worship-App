import { openDB } from "idb";
import {
  DEFAULT_OUTLINE_PX,
  FONT_VALUES,
  LYRIC_MAX_PX,
  OUTLINE_MAX_PX,
} from "./presentation/fonts";
import {
  DEFAULT_TRANSITION,
  validTransition,
  type SlideTransition,
} from "./presentation/transitions";
export type Preferences = {
  font: string;
  fontSize: number;
  /** Lyric outline width in px (1080p); missing in older data = default. */
  outline?: number;
  safeMargin: number;
  loopPreview: boolean;
  loopLive: boolean;
  muted: boolean;
  volume: number;
  theme: string;
  /** Slide transition; missing in older data = the default (Blend). */
  transition?: SlideTransition;
};
export const defaults: Preferences = {
  font: "Montserrat",
  fontSize: 64,
  outline: DEFAULT_OUTLINE_PX,
  safeMargin: 8,
  loopPreview: false,
  loopLive: true,
  muted: false,
  volume: 80,
  theme: "black",
  transition: DEFAULT_TRANSITION,
};
export const stores = [
  "songs",
  "song_sections",
  "scripture_translations",
  "scripture_verses",
  "media_assets",
  "themes",
  "schedules",
  "schedule_items",
  "slide_overrides",
  "settings",
  "live_session_state",
  "backup_manifest",
] as const;
function notifyDatabaseUnavailable() {
  if (typeof window !== "undefined")
    window.dispatchEvent(new Event("worship-db-blocked"));
}
export function openDatabase(name = "worship-app") {
  return openDB(name, 1, {
    upgrade(db) {
      for (const store of stores)
        if (!db.objectStoreNames.contains(store))
          db.createObjectStore(store, { keyPath: "id" });
    },
    blocked() {
      notifyDatabaseUnavailable();
    },
    terminated() {
      notifyDatabaseUnavailable();
    },
    blocking(_a, _b, event) {
      (event.target as IDBDatabase).close();
      notifyDatabaseUnavailable();
    },
  });
}
export function validatePreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== "object") return false;
  const p = value as Preferences;
  return (
    FONT_VALUES.includes(p.font) &&
    Number.isFinite(p.fontSize) &&
    p.fontSize >= 1 &&
    p.fontSize <= LYRIC_MAX_PX &&
    (p.outline === undefined ||
      (Number.isFinite(p.outline) &&
        p.outline >= 0 &&
        p.outline <= OUTLINE_MAX_PX)) &&
    Number.isFinite(p.safeMargin) &&
    p.safeMargin >= 0 &&
    p.safeMargin <= 20 &&
    Number.isFinite(p.volume) &&
    p.volume >= 0 &&
    p.volume <= 200 &&
    ["black", "sunset", "ocean", "purple"].includes(p.theme) &&
    (p.transition === undefined || validTransition(p.transition)) &&
    [p.loopPreview, p.loopLive, p.muted].every((v) => typeof v === "boolean")
  );
}
export async function loadPreferences() {
  const db = await openDatabase();
  try {
    const row = await db.get("settings", "preferences");
    if (!row) return { ...defaults };
    if (!validatePreferences(row.value))
      throw new Error(
        "Preferensi lokal tidak valid. Data dipertahankan; muat ulang atau pulihkan dari cadangan pada fase berikutnya.",
      );
    // Sunset/Ocean/Purple presets were removed: only black stays.
    return { ...(row.value as Preferences), theme: "black" } as Preferences;
  } finally {
    db.close();
  }
}
