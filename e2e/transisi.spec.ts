import { test, expect, type Page } from "@playwright/test";
import { dropBlankSlide } from "./songHelpers";
import { previewReady } from "./previewHelpers";
import { projectorWindow } from "./projectorHelpers";

const verse = "Kau Raja di atas segala raja",
  chorus = "Kudus kudus kudus Tuhan Allah";

async function settings(page: Page) {
  await page.getByRole("link", { name: "Pengaturan", exact: true }).click();
  await page.getByRole("tab", { name: "Transisi slide", exact: true }).click();
  return page.getByRole("tabpanel", { name: "Transisi slide" });
}
async function song(
  page: Page,
  more?: (editor: ReturnType<Page["getByRole"]>) => Promise<void>,
) {
  await page.getByRole("button", { name: "Tambah lagu", exact: true }).click();
  const editor = page.getByRole("region", { name: "Editor lagu" });
  await dropBlankSlide(editor);
  await editor.getByLabel("Judul lagu", { exact: true }).fill("Lagu Transisi");
  await editor.getByLabel("Lirik bagian 2", { exact: true }).fill(verse);
  await editor
    .getByRole("button", { name: "Tambah bagian", exact: true })
    .click();
  await editor.getByLabel("Lirik bagian 3", { exact: true }).fill(chorus);
  await more?.(editor);
  await expect(editor.getByRole("status")).toHaveText("Tersimpan di perangkat");
  await editor
    .getByRole("button", { name: "Simpan sekarang", exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  await page
    .getByTestId("song-row")
    .getByRole("button", { name: /^Lagu Transisi/ })
    .click();
  await previewReady(page);
}
/** The live slide's lyric (the old copy draws its text with CSS only). */
const live = (p: Page) =>
  p.locator(".slide-reference > .slide-layer .slide-lines");

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("Pengaturan chooses the transition; the projector and Layar Tayang play it", async ({
    page,
  }) => {
    await page.goto("/");
    let pane = await settings(page);
    const kind = (name: RegExp) => pane.getByRole("radio", { name });
    // Default: Blend, half a second.
    await expect(kind(/^Blend/)).toBeChecked();
    await expect(pane.getByText("0,5 detik")).toBeVisible();
    await expect(pane.getByText("Kurangi gerakan")).toHaveCount(0);
    // Each effect shows only its own choices.
    await pane.getByText("Wipe", { exact: true }).click();
    await expect(pane.getByLabel("Tepi lembut (Soft Edges)")).toBeChecked();
    await expect(
      pane.getByRole("radiogroup", { name: "Arah gerak" }),
    ).toBeVisible();
    await pane.getByText("Iris", { exact: true }).click();
    await expect(
      pane.getByRole("radiogroup", { name: "Arah Iris" }),
    ).toBeVisible();
    await expect(
      pane.getByRole("radiogroup", { name: "Arah gerak" }),
    ).toHaveCount(0);
    await pane.getByText("None", { exact: true }).click();
    await expect(pane.getByLabel("Lama transisi")).toHaveCount(0);
    // Push to the right, 3 seconds: long enough to look at.
    await pane.getByText("Push", { exact: true }).click();
    await pane.getByText("Ke kanan", { exact: true }).click();
    await pane.getByRole("slider", { name: "Lama transisi" }).fill("30");
    await expect(pane.getByText("3 detik")).toBeVisible();
    // The sample plays the effect at once.
    const demo = pane.getByTestId("transition-demo");
    await pane.getByRole("button", { name: "Putar contoh" }).click();
    await expect(
      demo.locator(".slide-old[data-active] .ghost-text").first(),
    ).toBeAttached();
    // Kept after a reload.
    await page.reload();
    pane = await settings(page);
    await expect(kind(/^Push/)).toBeChecked();
    await expect(pane.getByRole("radio", { name: "Ke kanan" })).toBeChecked();
    await expect(pane.getByText("3 detik")).toBeVisible();

    await page.getByRole("link", { name: "Beranda", exact: true }).click();
    await song(page);
    const output = await projectorWindow(page);
    await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
    await expect(live(output)).toHaveText(verse);
    // The first slide appears without a transition.
    await expect(output.locator(".slide-old[data-active]")).toHaveCount(0);

    await page
      .getByRole("button", { name: "Slide tayang berikutnya", exact: true })
      .click();
    for (const screen of [output, page]) {
      await expect(live(screen)).toHaveText(chorus);
      // The old slide is still there as a copy, sliding out to the right.
      const old = screen.locator(".slide-old[data-active]");
      await expect(old).toHaveCount(1);
      await expect(
        old.locator(`.ghost-text[data-text="${verse}"]`),
      ).toHaveCount(1);
      // Its text is drawn by CSS, so the page reads only the new slide.
      expect(await old.evaluate((e) => e.textContent)).toBe("");
      const moves = await screen.evaluate(() =>
        document
          .getAnimations()
          .flatMap((a) =>
            (a.effect as KeyframeEffect).getKeyframes().map((k) => k.transform),
          ),
      );
      expect(moves).toEqual(
        expect.arrayContaining(["translateX(100%)", "translateX(-100%)"]),
      );
    }
    await expect(page.getByTestId("connection-status")).toHaveText(
      "Tersinkron",
    );
    // When it ends the copy is gone.
    await expect(output.locator(".slide-old > *")).toHaveCount(0, {
      timeout: 8000,
    });
    await expect(page.locator(".slide-old > *")).toHaveCount(0, {
      timeout: 8000,
    });

    // Black always switches at once, also in the middle of a transition.
    await page
      .getByRole("button", { name: "Slide tayang sebelumnya", exact: true })
      .click();
    await expect(output.locator(".slide-old[data-active]")).toHaveCount(1);
    await page.getByRole("button", { name: "Hitam", exact: true }).click();
    await expect(output.getByTestId("slide-canvas")).toHaveAttribute(
      "data-mode",
      "black",
    );
    await expect(output.locator(".slide-old > *")).toHaveCount(0);
    await page.getByRole("button", { name: "Hitam", exact: true }).click();
    await expect(output.getByTestId("slide-canvas")).toHaveAttribute(
      "data-mode",
      "normal",
    );
    await expect(output.locator(".slide-old > *")).toHaveCount(0);

    // None: the next slide appears at once.
    pane = await settings(page);
    await pane.getByText("None", { exact: true }).click();
    await page.getByRole("link", { name: "Beranda", exact: true }).click();
    await page
      .getByRole("button", { name: "Slide tayang berikutnya", exact: true })
      .click();
    await expect(live(output)).toHaveText(chorus);
    await expect(output.locator(".slide-old[data-active]")).toHaveCount(0);
  });
});

test.describe("Transisi lagu, with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  /** Keyframe values the screen is animating now (transform / opacity). */
  const playing = (p: Page) =>
    p.evaluate(() =>
      document.getAnimations().flatMap((a) =>
        (a.effect as KeyframeEffect).getKeyframes().map((k) => ({
          transform: k.transform as string | undefined,
          opacity: k.opacity as string | undefined,
        })),
      ),
    );

  test("a song's own transition is used for its slides instead of the main one", async ({
    page,
  }) => {
    await page.goto("/");
    await song(page, async (editor) => {
      const own = editor.getByRole("combobox", {
        name: "Transisi lagu",
        exact: true,
      });
      // Nothing of its own yet: the main one (Pengaturan) is named.
      await expect(own).toHaveValue("");
      await expect(own.locator("option:checked")).toHaveText(
        "Transisi utama (Blend · 0,5 detik)",
      );
      await expect(
        editor.getByRole("combobox", { name: "Arah gerak" }),
      ).toHaveCount(0);
      // Each effect shows only its own choices.
      await own.selectOption("wipe");
      await expect(
        editor.getByRole("button", { name: "Tepi lembut", exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      await own.selectOption("iris");
      await expect(
        editor.getByRole("combobox", { name: "Arah Iris", exact: true }),
      ).toHaveValue("out");
      await expect(
        editor.getByRole("button", { name: "Tepi lembut", exact: true }),
      ).toHaveCount(0);
      // Push upwards, 2 seconds.
      await own.selectOption("push");
      await editor
        .getByRole("combobox", { name: "Arah gerak", exact: true })
        .selectOption("up");
      await editor
        .getByRole("combobox", { name: "Lama transisi", exact: true })
        .selectOption("2000");
      // The small sample plays it.
      await editor.getByTestId("song-transition-sample").click();
      await expect(
        editor.locator(".transition-swatch .slide-old[data-active]"),
      ).toHaveCount(1);
    });
    // Kept with the song.
    await page.reload();
    await page
      .getByRole("button", { name: "Edit Lagu Transisi", exact: true })
      .click();
    let editor = page.getByRole("region", { name: "Editor lagu" });
    await expect(
      editor.getByRole("combobox", { name: "Transisi lagu", exact: true }),
    ).toHaveValue("push");
    await expect(
      editor.getByRole("combobox", { name: "Arah gerak", exact: true }),
    ).toHaveValue("up");
    await expect(
      editor.getByRole("combobox", { name: "Lama transisi", exact: true }),
    ).toHaveValue("2000");
    await editor.getByRole("button", { name: "Tutup editor" }).click();
    await page
      .getByTestId("song-row")
      .getByRole("button", { name: /^Lagu Transisi/ })
      .click();
    await previewReady(page);

    const output = await projectorWindow(page);
    await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
    await expect(live(output)).toHaveText(verse);
    await page
      .getByRole("button", { name: "Slide tayang berikutnya", exact: true })
      .click();
    // The song's Push upwards, not the main Blend, on both screens.
    for (const screen of [output, page]) {
      await expect(live(screen)).toHaveText(chorus);
      await expect(screen.locator(".slide-old[data-active]")).toHaveCount(1);
      const frames = await playing(screen);
      expect(frames.map((f) => f.transform)).toEqual(
        expect.arrayContaining(["translateY(100%)", "translateY(-100%)"]),
      );
    }
    await expect(output.locator(".slide-old > *")).toHaveCount(0, {
      timeout: 8000,
    });

    // Back to the main transition while LIVE: the next slide blends.
    await page
      .getByRole("button", { name: "Edit Lagu Transisi", exact: true })
      .click();
    editor = page.getByRole("region", { name: "Editor lagu" });
    await editor
      .getByRole("combobox", { name: "Transisi lagu", exact: true })
      .selectOption("");
    await expect(editor.getByRole("status")).toHaveText(
      "Tersimpan di perangkat",
    );
    await editor.getByRole("button", { name: "Tutup editor" }).click();
    await expect(editor).toHaveCount(0);
    await page
      .getByRole("button", { name: "Slide tayang sebelumnya", exact: true })
      .click();
    await expect(live(output)).toHaveText(verse);
    await expect(output.locator(".slide-old[data-active]")).toHaveCount(1);
    const frames = await playing(output);
    expect(frames.map((f) => f.opacity)).toEqual(
      expect.arrayContaining(["1", "0"]),
    );
    expect(frames.some((f) => f.transform && f.transform !== "none")).toBe(
      false,
    );
  });
});

test("a laptop set to reduce motion switches slides at once and says so", async ({
  page,
}) => {
  await page.goto("/");
  const pane = await settings(page);
  await expect(pane.getByText(/Kurangi gerakan/)).toBeVisible();
  await pane.getByRole("button", { name: "Putar contoh" }).click();
  await expect(pane.locator(".slide-old[data-active]")).toHaveCount(0);
});
