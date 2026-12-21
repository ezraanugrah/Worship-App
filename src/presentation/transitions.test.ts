import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { deleteDB } from "idb";
import { songFixture, writerFixture } from "../testHelpers";
import { Repository } from "../data/repository";
import { PresentationRepository } from "../data/presentationRepository";
import { BackupRepository } from "../data/backupRepository";
import { PresentationController } from "./controller";
import { validLive, type Style } from "./models";
import type { Measure } from "./layout";
import { defaults, validatePreferences } from "../db";
import { validSongInput } from "../domain/models";
import { readSongFile, songFile } from "../data/songTransfer";
import {
  DEFAULT_TRANSITION,
  TRANSITION_DIRECTIONS,
  TRANSITION_KINDS,
  transitionOf,
  transitionPlan,
  validTransition,
  type SlideTransition,
} from "./transitions";

const t = (patch: Partial<SlideTransition>): SlideTransition => ({
  ...DEFAULT_TRANSITION,
  ...patch,
});

describe("slide transitions", () => {
  it("default is Blend, half a second", () => {
    expect(DEFAULT_TRANSITION).toEqual({
      kind: "blend",
      direction: "left",
      softEdges: true,
      iris: "out",
      ms: 500,
    });
    expect(defaults.transition).toEqual(DEFAULT_TRANSITION);
  });
  it("accepts only known effects, directions and lengths", () => {
    for (const kind of TRANSITION_KINDS)
      for (const direction of TRANSITION_DIRECTIONS)
        expect(validTransition(t({ kind, direction }))).toBe(true);
    expect(validTransition(t({ kind: "spin" as never }))).toBe(false);
    expect(validTransition(t({ direction: "diagonal" as never }))).toBe(false);
    expect(validTransition(t({ iris: "side" as never }))).toBe(false);
    expect(validTransition(t({ softEdges: "yes" as never }))).toBe(false);
    expect(validTransition(t({ ms: 99 }))).toBe(false);
    expect(validTransition(t({ ms: 3001 }))).toBe(false);
    expect(validTransition(t({ ms: 250.5 }))).toBe(false);
    expect(validTransition({ ...DEFAULT_TRANSITION, extra: 1 })).toBe(false);
    expect(validTransition(null)).toBe(false);
    // Older preferences without a transition get the default.
    expect(transitionOf(undefined)).toEqual(DEFAULT_TRANSITION);
    expect(transitionOf(t({ kind: "push" })).kind).toBe("push");
  });
  it("plays each effect with the right layer on top", () => {
    expect(transitionPlan(t({ kind: "none" }))).toBeNull();
    const blend = transitionPlan(t({ kind: "blend" }))!;
    expect(blend.oldOnTop).toBe(true);
    expect(blend.old).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(blend.next).toBeUndefined();
    const push = transitionPlan(t({ kind: "push", direction: "left" }))!;
    expect(push.old?.[1]).toEqual({ transform: "translateX(-100%)" });
    expect(push.next?.[0]).toEqual({ transform: "translateX(100%)" });
    const right = transitionPlan(t({ kind: "push", direction: "right" }))!;
    expect(right.old?.[1]).toEqual({ transform: "translateX(100%)" });
    expect(right.next?.[0]).toEqual({ transform: "translateX(-100%)" });
    const cover = transitionPlan(t({ kind: "cover", direction: "up" }))!;
    expect(cover.oldOnTop).toBe(false);
    expect(cover.old).toBeUndefined();
    expect(cover.next?.[0]).toEqual({ transform: "translateY(100%)" });
    const reveal = transitionPlan(t({ kind: "reveal", direction: "down" }))!;
    expect(reveal.oldOnTop).toBe(true);
    expect(reveal.next).toBeUndefined();
    expect(reveal.old?.[1]).toEqual({ transform: "translateY(100%)" });
    const sharp = transitionPlan(
      t({ kind: "wipe", direction: "right", softEdges: false }),
    )!;
    expect(sharp.next).toEqual([
      { clipPath: "inset(0 100% 0 0)" },
      { clipPath: "inset(0 0 0 0)" },
    ]);
    expect(sharp.nextStyle).toBeUndefined();
    const soft = transitionPlan(t({ kind: "wipe", direction: "right" }))!;
    expect(soft.nextStyle?.["mask-image"]).toMatch(/to right/);
    expect(soft.next?.[0]).toMatchObject({ maskPosition: "100% 0%" });
    expect(soft.next?.[1]).toMatchObject({ maskPosition: "0% 0%" });
    const open = transitionPlan(t({ kind: "iris", iris: "out" }))!;
    expect(open.oldOnTop).toBe(false);
    expect(open.next?.[0]).toEqual({ clipPath: "circle(0% at 50% 50%)" });
    const close = transitionPlan(t({ kind: "iris", iris: "in" }))!;
    expect(close.oldOnTop).toBe(true);
    expect(close.old?.[1]).toEqual({ clipPath: "circle(0% at 50% 50%)" });
  });
  it("is kept in the preferences, which still accept older data without it", () => {
    const { transition: _, ...old } = defaults;
    expect(validatePreferences(old)).toBe(true);
    expect(validatePreferences(defaults)).toBe(true);
    expect(
      validatePreferences({
        ...defaults,
        transition: t({ kind: "zoom" as never }),
      }),
    ).toBe(false);
  });
});

describe("the controller sends the transition with every slide", () => {
  const style: Style = {
    font: "Arial",
    fontSize: 64,
    safeMargin: 8,
    theme: "black",
    lines: 6,
  };
  const measure: Measure = (text, s) =>
    Array.from(text).length * s.fontSize * 0.6;
  it("adds the chosen transition to LIVE, and the newest choice to the next slide", async () => {
    const name = crypto.randomUUID(),
      writer = writerFixture(),
      repo = new Repository(writer.gate, name),
      controller = new PresentationController(
        writer.gate,
        new PresentationRepository(writer.gate, name),
        measure,
      );
    try {
      await controller.loadRecovery();
      const input = songFixture("song");
      input.sections.push({
        ...input.sections[0],
        id: "chorus",
        type: "Chorus",
        label: "Chorus",
        text: "Chorus for transisi tests.",
      });
      input.order = [input.sections[0].id, "chorus"];
      await repo.createSong("song", input);
      await controller.prepare(
        await repo.load(),
        { kind: "song", songId: "song" },
        style,
      );
      // Not set yet (tests and older callers): nothing is added.
      controller.goLive();
      expect(controller.snapshot().live?.transition).toBeUndefined();
      controller.setSlideTransition(t({ kind: "push", direction: "up" }));
      controller.command("next");
      const live = controller.snapshot().live!;
      expect(live.transition).toEqual(t({ kind: "push", direction: "up" }));
      expect(validLive(live)).toBe(true);
      expect(validLive({ ...live, transition: { kind: "push" } })).toBe(false);
      controller.setSlideTransition(t({ kind: "none" }));
      controller.command("black");
      expect(controller.snapshot().live?.transition?.kind).toBe("none");
      await controller.settled();
      // A backup made during LIVE keeps the recovery point with its transition.
      const archive = await new BackupRepository(writer.gate, name).create();
      expect(archive.manifest.complete).toBe(true);
    } finally {
      writer.stop();
      await deleteDB(name);
    }
  });
});

describe("Transisi lagu: a song's own transition", () => {
  const style: Style = {
    font: "Arial",
    fontSize: 64,
    safeMargin: 8,
    theme: "black",
    lines: 6,
  };
  const measure: Measure = (text, s) =>
    Array.from(text).length * s.fontSize * 0.6;
  const twoParts = (songId: string, title: string) => {
    const input = songFixture(songId, title);
    input.sections.push({
      ...input.sections[0],
      id: `${songId}-chorus`,
      type: "Chorus",
      label: "Chorus",
      text: `Chorus of ${title}.`,
    });
    input.order = [input.sections[0].id, `${songId}-chorus`];
    return input;
  };
  it("is checked with the song and kept in song files", () => {
    const input = twoParts("song", "Lagu A");
    expect(validSongInput({ ...input, transition: null }, "song")).toBe(true);
    expect(
      validSongInput({ ...input, transition: t({ kind: "push" }) }, "song"),
    ).toBe(true);
    expect(
      validSongInput(
        { ...input, transition: t({ kind: "zoom" as never }) },
        "song",
      ),
    ).toBe(false);
    const now = new Date().toISOString(),
      song = {
        ...input,
        id: "song",
        revision: 1,
        createdAt: now,
        updatedAt: now,
        transition: t({ kind: "iris", iris: "in", ms: 1200 }),
      };
    const file = songFile([song]);
    expect(file.songs[0].transition).toEqual(song.transition);
    const back = readSongFile(JSON.stringify(file));
    expect(back.songs[0].transition).toEqual(song.transition);
    // A transition this version does not know is dropped, not the song.
    const odd = JSON.parse(JSON.stringify(file));
    odd.songs[0].transition = { kind: "zoom" };
    const kept = readSongFile(JSON.stringify(odd));
    expect(kept.songs).toHaveLength(1);
    expect(kept.songs[0].transition).toBeUndefined();
  });
  it("is used for that song's slides; other songs use the main one", async () => {
    const name = crypto.randomUUID(),
      writer = writerFixture(),
      repo = new Repository(writer.gate, name),
      controller = new PresentationController(
        writer.gate,
        new PresentationRepository(writer.gate, name),
        measure,
      );
    try {
      await controller.loadRecovery();
      const own = t({ kind: "push", direction: "right", ms: 800 }),
        main = t({ kind: "blend" });
      await repo.createSong("a", {
        ...twoParts("a", "Lagu A"),
        transition: own,
      });
      await repo.createSong("b", twoParts("b", "Lagu B"));
      const week = await repo.createSchedule("Minggu 1");
      await repo.addSong(week.id, "a", week.revision);
      await repo.addSong(week.id, "b", week.revision + 1);
      const data = await repo.load();
      expect(data.songs.find((x) => x.id === "a")?.transition).toEqual(own);
      controller.setSlideTransition(main);
      controller.setSongTransitions(data.songs);
      await controller.prepare(
        data,
        { kind: "schedule", scheduleId: week.id },
        style,
      );
      controller.goLive();
      const seen = () => {
        const live = controller.snapshot().live!;
        expect(validLive(live)).toBe(true);
        return [live.deck.frames[live.index].songId, live.transition];
      };
      // Lagu A: its own Push, on every slide.
      expect(seen()).toEqual(["a", own]);
      controller.command("next");
      expect(seen()).toEqual(["a", own]);
      // Into Lagu B: the incoming slide decides, so the main Blend.
      controller.command("next");
      expect(seen()).toEqual(["b", main]);
      // Back into Lagu A: Push again.
      controller.command("previous");
      expect(seen()).toEqual(["a", own]);
      // Changed in the editor: the next slide already uses it.
      controller.setSongTransitions([
        { id: "a", transition: t({ kind: "none" }) },
      ]);
      controller.command("previous");
      expect(seen()).toEqual(["a", t({ kind: "none" })]);
      // Cleared: the main one again.
      controller.setSongTransitions([{ id: "a", transition: null }]);
      controller.command("next");
      expect(seen()).toEqual(["a", main]);
      await controller.settled();
      // Backups keep it (song rows and the recovery point).
      const archive = await new BackupRepository(writer.gate, name).create();
      expect(archive.manifest.complete).toBe(true);
    } finally {
      writer.stop();
      await deleteDB(name);
    }
  });
});
