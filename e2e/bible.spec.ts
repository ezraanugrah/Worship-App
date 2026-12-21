import { test, expect, type Page } from "@playwright/test";
import { previewPosition } from "./previewHelpers";
import { APPLY_THEME, createTheme } from "./themeHelpers";
import { imageFile } from "./mediaFixtures";
// Scriptures tab: the Indonesian Bible (AYT) installed from
// public/scriptures, picked by book / chapter / verse range.
const bible = (page: Page) => page.getByRole("region", { name: "Alkitab" });
const rows = (page: Page) =>
  page.getByRole("table", { name: "Daftar ayat" }).getByRole("row");
async function scriptures(page: Page) {
  await page.getByRole("tab", { name: /Alkitab/ }).click();
}
async function install(page: Page) {
  await scriptures(page);
  const install = bible(page).getByRole("button", {
    name: "Pasang Alkitab",
    exact: true,
  });
  await expect(install).toBeDisabled();
  await bible(page)
    .getByLabel(/ibadah non-komersial/)
    .check();
  await install.click();
  await expect(page.getByLabel("Kitab", { exact: true })).toBeVisible({
    timeout: 90000,
  });
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Tambah lagu", exact: true }),
  ).toBeEnabled();
});

test("Alkitab sits side by side on a laptop: pick on the left, verses in the middle, Latar ayat on the right, and the tab does not scroll down", async ({
  page,
}) => {
  test.setTimeout(180000);
  await install(page);
  for (const size of [
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
  ]) {
    await page.setViewportSize(size);
    await scriptures(page);
    await page.getByLabel("Cari ayat", { exact: true }).fill("Mzm 119:170-176");
    await page.getByLabel("Cari ayat", { exact: true }).press("Enter");
    await expect(bible(page).locator(".bible-actions strong")).toHaveText(
      "Mazmur 119:170–176",
    );
    const box = async (selector: string) =>
      (await bible(page).locator(selector).boundingBox())!;
    const pick = await box(".bible-pick"),
      verses = await box(".bible-verses"),
      background = await box(".scripture-bg");
    // Three columns next to each other, starting on the same line.
    expect(pick.x + pick.width).toBeLessThanOrEqual(verses.x);
    expect(verses.x + verses.width).toBeLessThanOrEqual(background.x);
    expect(Math.abs(pick.y - verses.y)).toBeLessThan(4);
    expect(Math.abs(pick.y - background.y)).toBeLessThan(4);
    // Kitab, Pasal, Ayat and sampai on one row.
    const tops = await bible(page)
      .locator(".bible-selectors select")
      .evaluateAll((all) => all.map((s) => s.getBoundingClientRect().top));
    expect(new Set(tops.map(Math.round)).size).toBe(1);
    // The library panel needs no scrolling; long verse lists scroll inside.
    const panel = await page
      .locator(".library-panel")
      .evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(panel).toBeLessThanOrEqual(1);
    await expect(rows(page)).toHaveCount(8); // header + 7 verses
    await expect(rows(page).last()).toBeAttached();
  }
});

test("install the Indonesian Bible, pick Kejadian 1:3-10 and show it in one column, with no English", async ({
  page,
}) => {
  test.setTimeout(180000);
  await scriptures(page);
  await expect(bible(page)).toContainText("Alkitab Yang Terbuka (AYT)");
  await expect(bible(page)).not.toContainText("King James");
  await expect(bible(page)).not.toContainText("English");
  await install(page);
  // AYT only: its name and licence in the heading, no other source.
  await expect(bible(page).locator(".bible-heading")).toContainText(
    "Indonesia · Alkitab Yang Terbuka (AYT)",
  );
  await expect(bible(page).locator(".bible-heading")).toContainText(
    "© 2011–2024 YLSA · Creative Commons BY-NC-SA (non-komersial, sebutkan sumber)",
  );
  await expect(bible(page)).not.toContainText("Sumber online");
  await expect(bible(page).getByRole("link")).toHaveCount(0);

  await page.getByLabel("Kitab", { exact: true }).selectOption("Gen");
  await page.getByLabel("Pasal", { exact: true }).selectOption("1");
  await page.getByLabel("Ayat dari", { exact: true }).selectOption("3");
  await page.getByLabel("Ayat sampai", { exact: true }).selectOption("10");
  await expect(rows(page)).toHaveCount(9); // header + 8 verses
  const first = rows(page).nth(1).getByRole("cell");
  await expect(first.nth(0)).toHaveText("1:3");
  await expect(first.nth(1)).toHaveText(
    "Kemudian, Allah berfirman, “Jadilah terang.” Lalu, terang itu jadi.",
  );
  await expect(first).toHaveCount(2); // verse number + Indonesian text only
  await expect(rows(page).last().getByRole("cell").first()).toHaveText("1:10");
  await expect(bible(page).locator(".bible-actions strong")).toHaveText(
    "Kejadian 1:3–10",
  );
  await expect(page.getByLabel("Kitab", { exact: true })).not.toContainText(
    "Genesis",
  );
  await expect(bible(page).getByRole("link", { name: /esv/ })).toHaveCount(0);
  // No licence line under the verses for the bundled AYT (it stays on
  // every slide).
  await expect(bible(page)).not.toContainText("AYT © YLSA");
  await page.screenshot({
    path: test.info().outputPath("bible-tab.png"),
    fullPage: true,
  });

  await bible(page)
    .getByRole("button", { name: "Pratinjau", exact: true })
    .click();
  // The whole pick on one slide, each verse numbered, the font shrunk to
  // fit (bundled Montserrat measures the same on every laptop).
  await expect(previewPosition(page)).toHaveText("Slide 1 dari 1");
  // No Preview monitor: what Go Live shows is checked in Live Output. The
  // first Go Live also opens the projector window.
  const pending = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
  const projector = await pending;
  const live = page.getByRole("region", { name: "Kontrol layar tayang" });
  await expect(live.locator(".slide-lines").first()).toContainText(
    /³\s?Kemudian, Allah berfirman, “Jadilah terang\.”.*⁴\s?Allah melihat/,
  );
  await expect(live.locator(".slide-column")).toHaveCount(0);

  await expect(page.getByTestId("connection-status")).toHaveText("Tersinkron");
  const lines = projector.locator(".slide-lines");
  await expect(lines).toContainText(/³\s?Kemudian, Allah berfirman/);
  await expect(lines).toContainText(/¹⁰\s?Allah menyebut/);
  // One column only: no English on the audience screen.
  await expect(projector.locator(".slide-column")).toHaveCount(0);
  await expect(lines).not.toContainText("Let there be light");
  const footer = projector.locator(".scripture-footer");
  await expect(footer).toHaveText("Kejadian 1:3–10");
  await expect(footer).not.toContainText("AYT");
  await expect(footer).not.toContainText("Genesis");
  await expect(footer).not.toContainText("KJV");
  // Only the reference line: no licence line on the audience screen.
  await expect(footer).not.toContainText("©");
  await projector.screenshot({
    path: test.info().outputPath("bible-projector.png"),
  });
});

test("Preview shows the whole picked range together: Bilangan 4:4–7 on one slide", async ({
  page,
}) => {
  test.setTimeout(180000);
  await install(page);
  await page.getByLabel("Kitab", { exact: true }).selectOption("Num");
  await page.getByLabel("Pasal", { exact: true }).selectOption("4");
  await page.getByLabel("Ayat dari", { exact: true }).selectOption("4");
  await page.getByLabel("Ayat sampai", { exact: true }).selectOption("7");
  await bible(page)
    .getByRole("button", { name: "Pratinjau", exact: true })
    .click();
  await expect(previewPosition(page)).toHaveText("Slide 1 dari 1");
  // No Preview monitor: what Go Live shows is checked in Live Output.
  await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
  const live = page.getByRole("region", { name: "Kontrol layar tayang" });
  await expect(live.locator(".slide-lines")).toContainText(/⁴.*⁵.*⁶.*⁷/);
  await expect(live.locator(".scripture-footer")).toHaveText("Bilangan 4:4–7");
  await page.screenshot({
    path: test.info().outputPath("bible-range.png"),
  });

  // A long range spreads over several slides; the next one carries on.
  await page.getByLabel("Cari ayat", { exact: true }).fill("Mzm 119:1-40");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await bible(page)
    .getByRole("button", { name: "Pratinjau", exact: true })
    .click();
  await expect(previewPosition(page)).toHaveText(/^Slide 1 dari ([2-9]|\d\d)$/);
  await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
  const footer = live.locator(".scripture-footer");
  await expect(footer).toContainText(/Mazmur 119:1–(\d+)/);
  await expect(footer).not.toContainText("AYT");
  const end = Number(
    (await footer.innerText()).match(/Mazmur 119:1–(\d+)/)![1],
  );
  await page
    .getByRole("button", { name: "Slide tayang berikutnya", exact: true })
    .click();
  await expect(footer).toContainText(`Mazmur 119:${end + 1}`);
});

test("quick search, add to the Week, and stay installed after reload", async ({
  page,
}) => {
  test.setTimeout(180000);
  await install(page);
  for (const [query, chapter, from, to] of [
    ["Yoh 3:16", "3", "16", "16"],
    ["Mazmur 23:1-6", "23", "1", "6"],
  ]) {
    await page.getByLabel("Cari ayat", { exact: true }).fill(query);
    await page.getByRole("button", { name: "Pilih", exact: true }).click();
    await expect(page.getByLabel("Pasal", { exact: true })).toHaveValue(
      chapter,
    );
    await expect(page.getByLabel("Ayat dari", { exact: true })).toHaveValue(
      from,
    );
    await expect(page.getByLabel("Ayat sampai", { exact: true })).toHaveValue(
      to,
    );
  }
  await expect(rows(page)).toHaveCount(7);
  await expect(rows(page).nth(1)).toContainText("TUHAN adalah gembalaku");
  await expect(rows(page).nth(1)).not.toContainText("The LORD");
  await page.getByLabel("Cari ayat", { exact: true }).fill("Yoh 3:16, 18");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("satu rentang");

  // No Week picked yet: the verse goes to Week 1, like a dropped song.
  await page.getByLabel("Cari ayat", { exact: true }).fill("Yoh 3:16");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await bible(page)
    .getByRole("button", { name: "Tambahkan ke jadwal", exact: true })
    .click();
  await expect(page.getByTestId("schedule-item")).toHaveCount(1);
  await expect(page.getByTestId("schedule-item")).toContainText("Yohanes 3:16");
  await expect(
    page.getByText("Yohanes 3:16 ditambahkan ke Minggu 1."),
  ).toBeVisible();

  await page.reload();
  await scriptures(page);
  await expect(page.getByLabel("Kitab", { exact: true })).toBeVisible();
  await expect(
    bible(page).getByRole("button", { name: "Pasang Alkitab" }),
  ).toHaveCount(0);
});

test("a failed download explains itself and leaves the Bible uninstalled", async ({
  page,
}) => {
  await page.route("**/scriptures/ayt.json", (route) =>
    route.fulfill({ status: 503, body: "" }),
  );
  await scriptures(page);
  await bible(page)
    .getByLabel(/ibadah non-komersial/)
    .check();
  await bible(page)
    .getByRole("button", { name: "Pasang Alkitab", exact: true })
    .click();
  await expect(bible(page).getByRole("alert")).toContainText("HTTP 503");
  await expect(
    bible(page).getByRole("button", { name: "Pasang Alkitab", exact: true }),
  ).toBeEnabled();
  await expect(page.getByLabel("Kitab", { exact: true })).toHaveCount(0);
});

test("verses keep their own background: Themes do not change them, Latar ayat does", async ({
  page,
}) => {
  test.setTimeout(180000);
  await install(page);
  await page.getByLabel("Cari ayat", { exact: true }).fill("Ams 3:3-6");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await bible(page)
    .getByRole("button", { name: "Pratinjau", exact: true })
    .click();
  // Amsal 3:3–6 on one slide: verses 3–6, Indonesian only.
  await expect(previewPosition(page)).toHaveText("Slide 1 dari 1");
  const live = page.getByRole("region", { name: "Kontrol layar tayang" });
  await expect(live.locator(".slide-lines").first()).toContainText(
    /³\s?Kiranya kasih.*⁴.*⁵.*⁶/,
  );

  // A theme is for songs: the verses stay as they are.
  await createTheme(page, "Ibadah", "image");
  await page.getByRole("button", { name: APPLY_THEME, exact: true }).click();
  await expect(previewPosition(page)).toHaveText("Slide 1 dari 1");
  await expect(live.locator(".themed-lines")).toHaveCount(0);

  // Latar ayat (Scriptures tab): a picture behind the verses only.
  await scriptures(page);
  const background = page.getByRole("group", { name: "Latar ayat" });
  await expect(background.getByTestId("scripture-bg-name")).toHaveText(
    "Hitam polos",
  );
  await background
    .getByLabel("Berkas latar ayat", { exact: true })
    .setInputFiles(await imageFile(page, "latar-ayat.png", "#2d5a8a"));
  await expect(background.getByTestId("scripture-bg-name")).toHaveText(
    "latar-ayat.png",
  );
  await expect(live.locator(".themed-lines")).toBeVisible();
  await expect(live.locator(".themed-lines.slide-columns")).toHaveCount(0);
  await expect(live.locator(".themed-footer")).toHaveText("Amsal 3:3–6");
  await background.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: test.info().outputPath("bible-latar-ayat-tab.png"),
  });

  const pending = page.waitForEvent("popup");
  await page
    .getByRole("button", { name: "Sambung ulang", exact: true })
    .click();
  const projector = await pending;
  await expect(page.getByTestId("connection-status")).toHaveText("Tersinkron");
  await page.getByRole("button", { name: "Tayangkan", exact: true }).click();
  await expect(projector.locator(".themed-lines")).toContainText(
    /³\s?Kiranya kasih.*⁶/,
  );
  const footer = projector.locator(".themed-footer");
  await expect(footer).toHaveText("Amsal 3:3–6");
  await expect(projector.locator(".theme-dim")).toHaveCount(1);

  // Kecerahan latar: brighter than imported reaches the projector at once.
  await expect(background.getByTestId("background-brightness")).toHaveText(
    "65%",
  );
  await background.getByLabel("Kecerahan latar", { exact: true }).fill("150");
  await expect(background.getByTestId("background-brightness")).toHaveText(
    "150%",
  );
  await expect(projector.locator(".theme-background")).toHaveCSS(
    "filter",
    "brightness(1.5)",
  );
  await expect(projector.locator(".theme-dim")).toHaveCSS("opacity", "0");
  await projector.screenshot({
    path: test.info().outputPath("bible-latar-ayat.png"),
  });

  // Back to plain black: the LIVE verses follow at once.
  await background
    .getByRole("button", { name: "Hitam polos", exact: true })
    .click();
  await expect(background.getByTestId("scripture-bg-name")).toHaveText(
    "Hitam polos",
  );
  await expect(projector.locator(".theme-dim")).toHaveCount(0);
  await expect(projector.locator(".slide-lines")).toContainText(
    /³\s?Kiranya kasih/,
  );
});
