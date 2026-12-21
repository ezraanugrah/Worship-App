import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { deleteDB } from "idb";
import { Repository } from "./repository";
import { songFixture, writerFixture } from "../testHelpers";
import {
  readSongFile,
  songFile,
  songFileName,
  SONG_FILE_FORMAT,
} from "./songTransfer";

describe("song export and import (Pengaturan › Cadangan lagu)", () => {
  let names: string[], writer: ReturnType<typeof writerFixture>;
  const laptop = () => {
    const name = crypto.randomUUID();
    names.push(name);
    return new Repository(writer.gate, name);
  };
  beforeEach(() => {
    names = [];
    writer = writerFixture();
  });
  afterEach(async () => {
    writer.stop();
    for (const name of names) await deleteDB(name);
  });

  it("moves every song in Musik to another laptop and skips songs it already has", async () => {
    const old = laptop();
    const a = songFixture("song-a");
    a.title = "Kasih Setia";
    a.sections[0].label = "Bait 1";
    a.sections[0].text = "Baris satu\nbaris  dua";
    await old.createSong("song-a", a);
    const b = songFixture("song-b");
    b.title = "Hati Hamba";
    await old.createSong("song-b", b);

    const file = JSON.stringify(songFile((await old.load()).songs));
    expect(JSON.parse(file)).toMatchObject({
      format: SONG_FILE_FORMAT,
      version: 1,
      count: 2,
    });

    const next = laptop();
    const read = readSongFile(file);
    expect(read.invalid).toBe(0);
    expect(await next.importSongs(read.songs)).toEqual({
      added: 2,
      skipped: 0,
    });
    const songs = (await next.load()).songs;
    expect(songs.map((s) => s.title).sort()).toEqual([
      "Hati Hamba",
      "Kasih Setia",
    ]);
    const kasih = songs.find((s) => s.title === "Kasih Setia")!;
    // Lyrics, new lines, spaces and part names arrive exactly.
    expect(kasih.sections[0].text).toBe("Baris satu\nbaris  dua");
    expect(kasih.sections[0].label).toBe("Bait 1");
    expect(kasih.order).toHaveLength(a.order.length);

    // The same file again adds nothing; a song made on both laptops with
    // the same title and lyrics is not doubled either.
    expect(await next.importSongs(readSongFile(file).songs)).toEqual({
      added: 0,
      skipped: 2,
    });
    expect((await next.load()).songs).toHaveLength(2);

    // A song edited after the export comes in as a second song; nothing on
    // this laptop is overwritten.
    const edited = structuredClone(read.songs[0]);
    edited.sections[0].text = "Lirik yang diubah";
    expect(await old.importSongs([edited])).toEqual({ added: 1, skipped: 0 });
    const both = (await old.load()).songs.filter(
      (s) => s.title === edited.title,
    );
    expect(both).toHaveLength(2);
    expect(new Set(both.map((s) => s.id)).size).toBe(2);
  });

  it("refuses files that are not a song export and counts broken songs", () => {
    expect(() => readSongFile("not json")).toThrow(
      "Berkas ini bukan ekspor lagu Worship-App.",
    );
    expect(() => readSongFile(JSON.stringify({ songs: [] }))).toThrow(
      "bukan ekspor lagu",
    );
    expect(() =>
      readSongFile(
        JSON.stringify({ format: SONG_FILE_FORMAT, version: 99, songs: [] }),
      ),
    ).toThrow("lebih baru");
    const good = songFile([
      {
        ...songFixture("x"),
        id: "x",
        title: "Baik",
        revision: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const broken = {
      ...good,
      songs: [
        ...good.songs,
        { ...good.songs[0], id: "y", title: "" },
        { id: "z", title: "Tanpa bagian" },
      ],
    };
    const read = readSongFile(JSON.stringify(broken));
    expect(read.songs.map((s) => s.title)).toEqual(["Baik"]);
    expect(read.invalid).toBe(2);
    expect(songFileName(new Date(2026, 11, 21))).toBe(
      "lagu-worship-app-2026-12-21.json",
    );
  });
});
