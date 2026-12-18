import { describe, expect, it } from "vitest";
import { buildDate, buildLabel, isNewer, isSnapshotHost } from "./appUpdate";

describe("keeping every laptop on the newest Worship-App", () => {
  const built = Date.UTC(2026, 10, 29, 3, 21);
  const id = built.toString(36);
  it("reads the build time from the build id", () => {
    expect(buildDate(id)?.getTime()).toBe(built);
    expect(buildDate("dev")).toBeNull();
    expect(buildLabel("dev")).toBe("dev");
    expect(buildLabel(id, "en-GB")).toMatch(/29 Nov/);
  });
  it("only a different server build counts as newer", () => {
    expect(isNewer("other", id)).toBe(true);
    expect(isNewer(id, id)).toBe(false);
    expect(isNewer(null, id)).toBe(false);
    // A development copy never nags.
    expect(isNewer("other", "dev")).toBe(false);
  });
  it("warns only on old Vercel snapshot addresses", () => {
    const main = "myworship.vercel.app";
    expect(isSnapshotHost(main, main)).toBe(false);
    expect(isSnapshotHost("myworship-7ykc8zvvj-team.vercel.app", main)).toBe(
      true,
    );
    expect(isSnapshotHost("localhost", main)).toBe(false);
    expect(isSnapshotHost("127.0.0.1", main)).toBe(false);
    // No main address set for this deployment: nothing is called old.
    expect(isSnapshotHost("myworship-7ykc8zvvj-team.vercel.app", "")).toBe(
      false,
    );
  });
});
