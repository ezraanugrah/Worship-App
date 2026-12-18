import "fake-indexeddb/auto";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteDB } from "idb";
import { canonicalJSON, parseDataset, sha256, unsigned } from "./importFormat";
import {
  editionKey,
  verseKey,
  type Dataset,
  type ScriptureSelection,
  type Translation,
} from "./models";
import { resolveReference } from "./references";
import { INDONESIAN, downloadBible } from "./bundledBible";
import { ScriptureRepository } from "../data/scriptureRepository";
import { Repository } from "../data/repository";
import { PresentationRepository } from "../data/presentationRepository";
import { PresentationController } from "../presentation/controller";
import { validDeck, type Deck, type Style } from "../presentation/models";
import { fitsFrame } from "../presentation/scriptureAdapter";
import type { Measure } from "../presentation/layout";
import { writerFixture } from "../testHelpers";

const style: Style = {
    font: "Arial",
    fontSize: 64,
    safeMargin: 8,
    lines: 6,
    theme: "black",
  },
  measure: Measure = (text, s) => text.length * s.fontSize * 0.5;

// The bundled file exactly as the app serves it (public/scriptures).
const sets: Record<"ayt", Dataset> = {} as never;
beforeAll(async () => {
  const file = await import("../../public/scriptures/ayt.json?raw");
  sets.ayt = (
    await parseDataset(new TextEncoder().encode(file.default))
  ).dataset;
}, 60000);
const text = (d: Dataset, book: string, chapter: number, verse: number) =>
  d.verses.find(
    (v) => v.book === book && v.chapter === chapter && v.verse === verse,
  )?.text;
const asTranslation = (d: Dataset, id: string): Translation => ({
  id,
  format: 1,
  revision: 1,
  info: d.translation,
  books: d.books,
  contentHash: d.integrity.contentHash,
  fileHash: "0".repeat(64),
  verseCount: d.verses.length,
  byteLength: 1,
  createdAt: new Date(0).toISOString(),
  attestedAt: new Date(0).toISOString(),
});

describe("bundled Indonesian Bible (AYT)", () => {
  it("passes the app's import validation and matches its catalog identity", () => {
    expect(editionKey(sets.ayt.translation)).toBe(
      editionKey(INDONESIAN.identity),
    );
    expect(sets.ayt.translation.license.displayAttribution).toBe(
      "AYT © YLSA · CC BY-NC-SA",
    );
  });
  it("is complete from Genesis to Revelation", () => {
    const d = sets.ayt;
    expect(d.books).toHaveLength(66);
    expect(d.verses).toHaveLength(31102);
    expect(d.books.reduce((n, b) => n + b.chapters.length, 0)).toBe(1189);
    expect(d.books[0].name).toBe("Kejadian");
    expect(d.books[65].name).toBe("Wahyu");
    expect(text(d, "Gen", 1, 3)).toBe(
      "Kemudian, Allah berfirman, “Jadilah terang.” Lalu, terang itu jadi.",
    );
    expect(text(d, "Rev", 22, 21)).toBe(
      "Anugerah Tuhan Yesus menyertai kamu semua. Amin.",
    );
  });
  it("finds verses from Indonesian references", () => {
    const ayt = asTranslation(sets.ayt, "scripture:ayt");
    const genesis = resolveReference(ayt, "Kej 1:3-10");
    expect(genesis).toHaveLength(8);
    expect(resolveReference(ayt, "Kejadian 1:3-10")).toEqual(genesis);
    expect(resolveReference(ayt, "Yoh 3:16")).toEqual([
      verseKey(ayt.id, 43, 3, 16),
    ]);
  });
});

/** A small signed dataset with the same identity, for fast IndexedDB tests. */
async function subset(full: Dataset, keep: [string, number][]) {
  const books = full.books
    .filter((b) => keep.some(([id]) => id === b.id))
    .map((b, i) => ({
      ...b,
      order: i + 1,
      chapters: b.chapters.filter((c) =>
        keep.some(([id, ch]) => id === b.id && ch === c.number),
      ),
    }));
  const value: Dataset = {
    ...structuredClone(full),
    translation: { ...full.translation, coverage: "partial" },
    books,
    verses: full.verses.filter((v) =>
      keep.some(([id, ch]) => id === v.book && ch === v.chapter),
    ),
  };
  value.integrity.contentHash = await sha256(canonicalJSON(unsigned(value)));
  return parseDataset(new TextEncoder().encode(JSON.stringify(value)));
}

const DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** Verse numbers written into a packed slide ("⁴ … ⁵ …"). */
const numbersIn = (text: string) =>
  [...text.matchAll(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)\u2009/g)].map((m) =>
    Number([...m[1]].map((c) => DIGITS.indexOf(c)).join("")),
  );
/** Every verse number shown in the deck, in slide order, once each. */
function coverage(deck: Deck) {
  const seen: number[] = [];
  for (const frame of deck.frames) {
    if (frame.kind !== "scripture") continue;
    const packed = numbersIn(deck.pages[frame.page].text),
      verses = packed.length
        ? packed
        : [Number(frame.scripture.reference.split(":")[1])];
    for (const n of verses) if (!seen.includes(n)) seen.push(n);
  }
  return seen;
}
describe("Indonesian-only slides", () => {
  const keep: [string, number][] = [
    ["Gen", 1],
    ["Esth", 8],
  ];
  let name: string,
    writer: ReturnType<typeof writerFixture>,
    repo: ScriptureRepository,
    songs: Repository;
  beforeEach(() => {
    name = crypto.randomUUID();
    writer = writerFixture();
    repo = new ScriptureRepository(writer.gate, name);
    songs = new Repository(writer.gate, name);
  });
  afterEach(async () => {
    writer.stop();
    await deleteDB(name);
  });
  async function prepare(selection: ScriptureSelection, look = style) {
    const data = await repo.resolveWorkspace(await songs.load(), {
      kind: "scripture",
      selection,
    });
    const controller = new PresentationController(
      writer.gate,
      new PresentationRepository(writer.gate, name),
      measure,
    );
    await controller.loadRecovery();
    await controller.prepare(data, { kind: "scripture", selection }, look);
    return { data, deck: controller.snapshot().preview!.deck };
  }
  const choose = (t: Translation, ref: string): ScriptureSelection => ({
    datasetId: t.id,
    checksum: t.contentHash,
    verseIds: resolveReference(t, ref),
    label: ref,
  });
  it("show one column with the AYT reference and attribution", async () => {
    const ayt = await repo.importDataset(await subset(sets.ayt, keep), true);
    const { data, deck } = await prepare(choose(ayt, "Kej 1:3-10"));
    expect(data.scriptureSnapshots?.standalone.parallel).toBeUndefined();
    expect(validDeck(deck)).toBe(true);
    // All 8 verses, in order, whether they share a slide or not.
    expect(coverage(deck)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
    // The whole pick on one slide.
    expect(deck.frames).toHaveLength(1);
    const first = deck.frames[0],
      page = deck.pages[first.page];
    expect(
      page.text.startsWith(`³\u2009${text(sets.ayt, "Gen", 1, 3)} ⁴\u2009`),
    ).toBe(true);
    expect(page.parallel).toBeUndefined();
    expect(first.kind === "scripture" && first.scripture).toMatchObject({
      reference: "Kejadian 1:3–10",
      translation: "AYT · 2024",
      attribution: "AYT © YLSA · CC BY-NC-SA",
    });
    expect(first.kind === "scripture" && first.scripture.parallel).toBe(
      undefined,
    );
    expect(deck.scriptureLicenses?.map((l) => l.translation)).toEqual([
      "AYT · 2024",
    ]);
    expect(deck.frames.every((_, i) => fitsFrame(deck, i, measure))).toBe(true);
  });
  it("puts several picked verses on one slide", async () => {
    const ayt = await repo.importDataset(
      await subset(sets.ayt, [["Num", 4]]),
      true,
    );
    // A smaller font so that several of these verses fit on one slide.
    const { deck } = await prepare(choose(ayt, "Bil 4:4-7"), {
      ...style,
      fontSize: 28,
      lines: 12,
    });
    expect(validDeck(deck)).toBe(true);
    expect(coverage(deck)).toEqual([4, 5, 6, 7]);
    expect(deck.frames.length).toBeLessThan(4);
    let packedSlides = 0;
    for (const frame of deck.frames) {
      if (frame.kind !== "scripture") continue;
      const left = numbersIn(deck.pages[frame.page].text);
      if (!left.length) continue;
      packedSlides++;
      expect(frame.scripture.reference).toBe(
        `Bilangan 4:${left[0]}–${left.at(-1)}`,
      );
    }
    expect(packedSlides).toBeGreaterThan(0);
    expect(deck.frames.every((_, i) => fitsFrame(deck, i, measure))).toBe(true);
  });
  it("puts a picked range on one slide with its exact verses", async () => {
    const ayt = await repo.importDataset(
      await subset(sets.ayt, [["Prov", 3]]),
      true,
    );
    const { deck } = await prepare(choose(ayt, "Amsal 3:3-6"));
    expect(validDeck(deck)).toBe(true);
    expect(deck.frames).toHaveLength(1);
    const [frame] = deck.frames,
      page = deck.pages[frame.page];
    expect(numbersIn(page.text)).toEqual([3, 4, 5, 6]);
    for (const n of [3, 4, 5, 6])
      expect(page.text).toContain(text(sets.ayt, "Prov", 3, n)!.trim());
    expect(frame.kind === "scripture" && frame.scripture).toMatchObject({
      reference: "Amsal 3:3–6",
    });
    expect(fitsFrame(deck, 0, measure)).toBe(true);
  });
  it("shrinks a long verse onto one slide, keeping its exact text", async () => {
    const ayt = await repo.importDataset(await subset(sets.ayt, keep), true);
    const { deck } = await prepare(choose(ayt, "Ester 8:9"));
    expect(deck.frames).toHaveLength(1);
    expect(deck.pages[deck.frames[0].page].fontSize).toBeLessThan(64);
    expect(deck.frames.map((f) => deck.pages[f.page].text).join("")).toBe(
      text(sets.ayt, "Esth", 8, 9),
    );
    expect(deck.frames.every((_, i) => fitsFrame(deck, i, measure))).toBe(true);
    const tampered = structuredClone(deck) as Deck;
    tampered.pages[tampered.frames[0].page].text += " extra";
    expect(validDeck(tampered)).toBe(false);
  });
  it("stays Indonesian even when an English Bible from an older version is still installed", async () => {
    const ayt = await repo.importDataset(await subset(sets.ayt, keep), true);
    // The English KJV the app used to install next to AYT.
    const english = structuredClone(sets.ayt);
    english.translation = {
      ...english.translation,
      publisher: "Public Domain",
      code: "KJV",
      name: "King James Version",
      abbreviation: "KJV",
      edition: "1769",
      language: "en",
    };
    english.integrity.contentHash = await sha256(
      canonicalJSON(unsigned(english)),
    );
    const parsed = await parseDataset(
      new TextEncoder().encode(JSON.stringify(english)),
    );
    await repo.importDataset(await subset(parsed.dataset, keep), true);
    const { data, deck } = await prepare(choose(ayt, "Kej 1:3"));
    expect(data.scriptureSnapshots?.standalone.parallel).toBeUndefined();
    expect(validDeck(deck)).toBe(true);
    expect(deck.pages[deck.frames[0].page].parallel).toBeUndefined();
  });
});

describe("downloading the bundled file", () => {
  it("hands back a JSON File and explains offline and server errors", async () => {
    const file = await downloadBible(
      INDONESIAN,
      (async () => new Response("{}")) as typeof fetch,
    );
    expect([file.name, file.type]).toEqual(["ayt.json", "application/json"]);
    await expect(
      downloadBible(INDONESIAN, (async () => {
        throw new TypeError("Failed to fetch");
      }) as typeof fetch),
    ).rejects.toThrow(/koneksi internet/);
    await expect(
      downloadBible(
        INDONESIAN,
        (async () => new Response("", { status: 503 })) as typeof fetch,
      ),
    ).rejects.toThrow(/HTTP 503/);
  });
});
