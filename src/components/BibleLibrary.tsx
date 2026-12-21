import { t } from "../i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BookOpen } from "lucide-react";
import type { ScriptureRepository } from "../data/scriptureRepository";
import type {
  ImportCoordinator,
  ImportState,
} from "../scriptures/importCoordinator";
import type { Workspace } from "../domain/models";
import {
  verseKey,
  type ScriptureSelection,
  type Translation,
  type Verse,
} from "../scriptures/models";
import { resolveReference } from "../scriptures/references";
import { scheduleLabel } from "../domain/weeks";
import {
  BUNDLED_BIBLES,
  INDONESIAN,
  downloadBible,
  findBible,
} from "../scriptures/bundledBible";
type Target = { id: string; name: string; revision: number };
/** Waits until the importer reaches one of the given phases. */
function settle(importer: ImportCoordinator, phases: ImportState["phase"][]) {
  return new Promise<ImportState>((resolve) => {
    let stop = () => {};
    const check = () => {
      const state = importer.snapshot();
      if (phases.includes(state.phase)) {
        stop();
        resolve(state);
      }
    };
    stop = importer.subscribe(check);
    check();
  });
}
/**
 * Scriptures tab: the Indonesian Bible (AYT). Pick a book, chapter and verse
 * range (or type "Kej 1:3-10"); the verses show in one column, and Preview /
 * LIVE use the same text.
 */
export function BibleLibrary({
  repo,
  importer,
  importState,
  data,
  editable,
  busy,
  onPreview,
  onChanged,
  onTarget,
  background,
}: {
  /** Latar ayat: the verses' own background (not the Themes one). */
  background?: ReactNode;
  repo: ScriptureRepository;
  importer: ImportCoordinator;
  importState: ImportState;
  data: Workspace;
  editable: boolean;
  busy: boolean;
  onPreview: (selection: ScriptureSelection) => void;
  onChanged: () => void;
  /** The Week verses are added to: the active one, else Week 1. */
  onTarget: () => Promise<Target>;
}) {
  const translations = data.translations ?? [],
    id = findBible(INDONESIAN, translations);
  return (
    <div className="scriptures-content">
      <section className="bible-section" aria-label="Alkitab">
        <div className="bible-heading lib-bar">
          <span className="library-art" aria-hidden="true">
            <BookOpen size={22} />
          </span>
          <div>
            <h3>Indonesia · Alkitab Yang Terbuka (AYT)</h3>
            <p>
              {t(
                "© 2011–2024 YLSA · Creative Commons BY-NC-SA (non-komersial, sebutkan sumber)",
              )}
            </p>
          </div>
        </div>
        {background}
        {id ? (
          <Picker
            repo={repo}
            id={id}
            editable={editable}
            busy={busy}
            onPreview={onPreview}
            onChanged={onChanged}
            onTarget={onTarget}
          />
        ) : (
          <Install
            importer={importer}
            importState={importState}
            translations={translations}
            editable={editable}
          />
        )}
      </section>
    </div>
  );
}

function Install({
  importer,
  importState,
  translations,
  editable,
}: {
  importer: ImportCoordinator;
  importState: ImportState;
  translations: Translation[];
  editable: boolean;
}) {
  const [agreed, setAgreed] = useState(false),
    [working, setWorking] = useState(""),
    [error, setError] = useState("");
  async function install() {
    setError("");
    try {
      for (const bible of BUNDLED_BIBLES) {
        if (findBible(bible, translations)) continue;
        setWorking(t("Mengunduh {name}…", { name: bible.label }));
        const file = await downloadBible(bible);
        setWorking(t("Memeriksa {name}…", { name: bible.label }));
        void importer.choose(file);
        const checked = await settle(importer, ["review", "error", "idle"]);
        if (checked.phase !== "review")
          throw new Error(checked.message || "Validasi gagal.");
        setWorking(t("Menyimpan {name}…", { name: bible.label }));
        await importer.confirm(true);
        const saved = importer.snapshot();
        if (saved.phase !== "done")
          throw new Error(saved.message || "Gagal menyimpan.");
      }
      setWorking("");
    } catch (e) {
      setWorking("");
      setError((e as Error).message);
    }
  }
  const progress =
    importState.phase === "writing" ? ` ${importState.progress}%` : "";
  return (
    <div className="bible-install">
      <ul className="bible-editions">
        <li>
          <strong>Indonesia · Alkitab Yang Terbuka (AYT)</strong>
          <span>
            {t(
              "© 2011–2024 YLSA · Creative Commons BY-NC-SA (non-komersial, sebutkan sumber)",
            )}
          </span>
        </li>
      </ul>
      <p className="field-help">
        {t(
          "Kejadian sampai Wahyu, 66 kitab, 31.102 ayat. Diunduh sekali (sekitar 1,5 MB), lalu tersimpan di perangkat ini.",
        )}
      </p>
      <label className="attestation">
        <input
          type="checkbox"
          checked={agreed}
          disabled={!editable || !!working}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        {t(
          "Alkitab ini dipakai untuk ibadah non-komersial, sesuai lisensi AYT.",
        )}
      </label>
      <button
        className="button primary"
        disabled={!editable || !agreed || !!working}
        onClick={() => void install()}
      >
        {working ? `${working}${progress}` : t("Pasang Alkitab")}
      </button>
      {!editable && (
        <p className="field-help">
          {t("Tab ini hanya baca; pasang dari tab edit.")}
        </p>
      )}
      {error && (
        <p className="error-text" role="alert">
          {t(error)}
        </p>
      )}
    </div>
  );
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

function Picker({
  repo,
  id,
  editable,
  busy,
  onPreview,
  onChanged,
  onTarget,
}: {
  repo: ScriptureRepository;
  id: Translation;
  editable: boolean;
  busy: boolean;
  onPreview: (selection: ScriptureSelection) => void;
  onChanged: () => void;
  onTarget: () => Promise<Target>;
}) {
  const [bookId, setBook] = useState(id.books[0].id),
    [chapter, setChapter] = useState(1),
    [from, setFrom] = useState(1),
    [to, setTo] = useState(1),
    [query, setQuery] = useState(""),
    [rows, setRows] = useState<Verse[]>([]),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const book = id.books.find((b) => b.id === bookId) ?? id.books[0],
    verses =
      book.chapters.find((c) => c.number === chapter)?.verses ??
      book.chapters[0].verses;
  useEffect(() => {
    let current = true;
    setRows([]);
    void repo
      .chapter(id.id, book.id, chapter)
      .then((verses) => {
        if (current) setRows(verses);
      })
      .catch((e) => current && setError((e as Error).message));
    return () => {
      current = false;
    };
  }, [repo, id.id, book.id, chapter]);
  const shown = useMemo(
    () =>
      range(from, to).map((n) => ({
        n,
        text: rows.find((v) => v.verse === n)?.text,
      })),
    [rows, from, to],
  );
  const label = `${book.name} ${chapter}:${from}${to > from ? `–${to}` : ""}`;
  function selection(): ScriptureSelection {
    return {
      datasetId: id.id,
      checksum: id.contentHash,
      verseIds: range(from, to).map((n) =>
        verseKey(id.id, book.order, chapter, n),
      ),
      label,
    };
  }
  function choose(nextBook: string, nextChapter: number, a = 1, b = a) {
    setBook(nextBook);
    setChapter(nextChapter);
    setFrom(a);
    setTo(b);
    setMessage("");
    setError("");
  }
  function lookup() {
    try {
      const keys = resolveReference(id, query);
      const parts = keys.map((key) => key.split("|"));
      const [, , order, ch] = parts[0];
      const numbers = parts.map((p) => Number(p[4]));
      if (
        parts.some((p) => p[2] !== order || p[3] !== ch) ||
        numbers.some((n, i) => i > 0 && n !== numbers[i - 1] + 1)
      )
        throw new Error(
          "Pilih satu rentang dalam satu pasal, misalnya Kej 1:3-10.",
        );
      const target = id.books.find((b) => b.order === Number(order))!;
      choose(target.id, Number(ch), numbers[0], numbers.at(-1));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function add() {
    try {
      const schedule = await onTarget();
      await repo.addToSchedule(schedule.id, selection(), schedule.revision);
      onChanged();
      setError("");
      setMessage(
        t("{label} ditambahkan ke {name}.", {
          label,
          name: scheduleLabel(schedule.name),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <div className="bible-picker" data-live-shortcuts="off">
      {/* Left column: which verses. Middle column: the verses themselves
          with Pratinjau / Tambahkan ke jadwal (Latar ayat is on the right). */}
      <div className="bible-pick">
        <form
          className="bible-reference"
          onSubmit={(e) => {
            e.preventDefault();
            lookup();
          }}
        >
          <label>
            {t("Cari cepat")}
            <input
              aria-label="Cari ayat"
              placeholder={t("Kej 1:3-10 atau Yoh 3:16")}
              maxLength={60}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button className="button secondary" disabled={!query.trim()}>
            {t("Pilih")}
          </button>
        </form>
        <div className="bible-selectors">
          <label>
            {t("Kitab")}
            <select
              aria-label="Kitab"
              value={book.id}
              onChange={(e) => choose(e.target.value, 1)}
            >
              {id.books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Pasal")}
            <select
              aria-label="Pasal"
              value={chapter}
              onChange={(e) => choose(book.id, Number(e.target.value))}
            >
              {book.chapters.map((c) => (
                <option key={c.number} value={c.number}>
                  {c.number}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Ayat")}
            <select
              aria-label="Ayat dari"
              value={from}
              onChange={(e) => {
                const value = Number(e.target.value);
                setFrom(value);
                if (to < value) setTo(value);
              }}
            >
              {verses.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("sampai")}
            <select
              aria-label="Ayat sampai"
              value={to}
              onChange={(e) => setTo(Number(e.target.value))}
            >
              {verses
                .filter((n) => n >= from)
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </div>
      <div className="bible-verses">
        <div className="bible-actions">
          <strong>{label}</strong>
          <button
            className="button secondary"
            disabled={busy}
            onClick={() => onPreview(selection())}
          >
            Pratinjau
          </button>
          <button
            className="button primary"
            disabled={!editable || busy}
            onClick={() => void add()}
          >
            {t("Tambahkan ke jadwal")}
          </button>
        </div>
        {message && (
          <p className="field-help" role="status">
            {t(message)}
          </p>
        )}
        {error && (
          <div className="alert" role="alert">
            {t(error)}
            <button onClick={() => setError("")}>{t("Tutup")}</button>
          </div>
        )}
        <div className="bible-columns" role="table" aria-label="Daftar ayat">
          <div className="bible-row bible-head" role="row">
            <span role="columnheader">{t("Ayat")}</span>
            <span role="columnheader">AYT</span>
          </div>
          {shown.map(({ n, text }) => (
            <div className="bible-row" role="row" key={n}>
              <span role="cell" className="bible-number">
                {chapter}:{n}
              </span>
              <span role="cell" className="exact-text">
                {text ?? "…"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
