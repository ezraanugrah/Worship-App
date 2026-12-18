import { describe, expect, it } from "vitest";
import { t } from "./index";

describe("operator screens in Indonesian only", () => {
  it("returns the text as written", () => {
    expect(t("Tambah lagu")).toBe("Tambah lagu");
  });
  it("fills {placeholders} and leaves unknown ones", () => {
    expect(t("{n} lagu", { n: 3 })).toBe("3 lagu");
    expect(t("Lagu “{title}” tersimpan {x}", { title: "Kudus" })).toBe(
      "Lagu “Kudus” tersimpan {x}",
    );
  });
});
