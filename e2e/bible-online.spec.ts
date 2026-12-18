import { test, expect, type Page, type Route } from "@playwright/test";
// TB2 (LAI Bible API) and TB (Alkitab SABDA) text, with the sources mocked
// by synthetic text so no real key or publisher text is involved.
const bible = (page: Page) => page.getByRole("region", { name: "Alkitab" });
const rows = (page: Page) =>
  page.getByRole("table", { name: "Daftar ayat" }).getByRole("row");
type Seen = { url: string; auth: string | undefined };
async function mockApis(page: Page) {
  const seen = { lai: [] as Seen[] };
  await page.route("https://bible-api.alkitab.or.id/**", (route: Route) => {
    const url = route.request().url();
    seen.lai.push({ url, auth: route.request().headers().authorization });
    const [a, b = a] = url.split("/").pop()!.split("-").map(Number);
    return route.fulfill({
      json: {
        data: {
          verses: Array.from({ length: b - a + 1 }, (_, i) => ({
            verse: a + i,
            text: `TB2 uji ayat ${a + i}.`,
          })),
        },
      },
      headers: { "access-control-allow-origin": "*" },
    });
  });
  return seen;
}
async function install(page: Page) {
  await page.getByRole("tab", { name: /Scriptures/ }).click();
  await bible(page)
    .getByLabel(/ibadah non-komersial/)
    .check();
  await bible(page)
    .getByRole("button", { name: "Pasang Alkitab", exact: true })
    .click();
  await expect(page.getByLabel("Kitab", { exact: true })).toBeVisible({
    timeout: 90000,
  });
}
async function configure(page: Page) {
  await page.getByText(/^Sumber online:/).click();
  await page.getByLabel("API key LAI", { exact: true }).fill("church-lai-key");
  await page.getByLabel(/akses resmi Bible API LAI/).check();
  await page.getByRole("button", { name: "Simpan TB2", exact: true }).click();
  await page.getByRole("button", { name: "Tes TB2", exact: true }).click();
  await expect(bible(page)).toContainText(
    "Berhasil · Kejadian 1:1, 1 Raja-raja 1:1, Kisah Para Rasul 1:1, Wahyu 22:1",
  );
  await page.getByLabel("Versi Alkitab", { exact: true }).selectOption("tb2");
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Tambah lagu", exact: true }),
  ).toBeEnabled();
});

test("TB2 from LAI's official API, with the church's key, through LIVE", async ({
  page,
}) => {
  test.setTimeout(180000);
  const seen = await mockApis(page);
  await install(page);
  await expect(
    page
      .getByLabel("Versi Alkitab", { exact: true })
      .locator("option[value=tb2]"),
  ).toHaveAttribute("disabled", "");
  await configure(page);

  await page.getByLabel("Cari ayat", { exact: true }).fill("Kej 1:3-5");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  const header = rows(page).first();
  await expect(header).toContainText("TB2 (online)");
  await expect(header).not.toContainText("English");
  await expect(rows(page).nth(1)).toContainText("TB2 uji ayat 3.");
  await expect(rows(page).last()).toContainText("TB2 uji ayat 5.");
  // No English source is offered anywhere.
  await expect(bible(page)).not.toContainText("ESV");
  await expect(page.getByLabel("Kolom kanan", { exact: true })).toHaveCount(0);

  const lai = seen.lai.find((r) => r.url.endsWith("/bible/tb2/kejadian/1/3-5"));
  expect(lai?.auth).toBe("Bearer church-lai-key");
  // Keys stay in this browser's localStorage only.
  expect(
    await page.evaluate(() => localStorage.getItem("worship-bible-online")),
  ).toContain("church-lai-key");

  await bible(page)
    .getByRole("button", { name: "Preview", exact: true })
    .click();
  const pending = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Reconnect", exact: true }).click();
  const projector = await pending;
  await expect(page.getByTestId("connection-status")).toHaveText("Tersinkron");
  await page.getByRole("button", { name: "Go Live", exact: true }).click();
  await expect(projector.locator(".slide-lines")).toContainText(
    /³\s?TB2 uji ayat 3\. ⁴\s?TB2 uji ayat 4\. ⁵\s?TB2 uji ayat 5\./,
  );
  await expect(projector.locator(".slide-column")).toHaveCount(0);
  const footer = projector.locator(".scripture-footer");
  await expect(footer).toHaveText("Kejadian 1:3–5 · TB2 · 2023");
});

test("without internet, verses not fetched yet fall back to AYT and say so", async ({
  page,
}) => {
  test.setTimeout(180000);
  await mockApis(page);
  await install(page);
  await configure(page);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.route("https://bible-api.alkitab.or.id/**", (route) =>
    route.abort(),
  );
  await page.getByLabel("Cari ayat", { exact: true }).fill("Yoh 3:16");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await expect(bible(page).getByRole("alert")).toContainText(
    "tidak bisa dihubungi",
  );
  await bible(page)
    .getByRole("button", { name: "Preview", exact: true })
    .click();
  await expect(
    page.getByText(/teks TB2 belum tersimpan, memakai AYT/),
  ).toBeVisible();
  // No Preview monitor: what Go Live shows is checked in Live Output.
  await page.getByRole("button", { name: "Go Live", exact: true }).click();
  const live = page.getByRole("region", { name: "LIVE projector control" });
  await expect(live.locator(".slide-lines")).toContainText(
    "Karena Allah sangat mengasihi dunia ini",
  );
  await expect(live.locator(".slide-lines")).not.toContainText(
    "For God so loved the world",
  );

  // The online sources panel is still open from configure().
  await expect(bible(page)).toContainText(
    /Tersimpan: TB \d+\/500 · TB2 \d+\/500 ayat/,
  );
  await page
    .getByRole("button", { name: "Hapus cache online", exact: true })
    .click();
  await expect(bible(page)).toContainText(
    "Tersimpan: TB 0/500 · TB2 0/500 ayat",
  );
});

test("TB from Alkitab SABDA, without an API key", async ({ page }) => {
  test.setTimeout(180000);
  const asked: string[] = [];
  await page.route("**/api/sabda?**", (route) => {
    const url = new URL(route.request().url());
    asked.push(url.searchParams.get("passage") ?? "");
    const [, name, chapter, a, b] = url.searchParams
      .get("passage")!
      .match(/^(.+) (\d+):(\d+)(?:-(\d+))?$/)!;
    const order = name === "Yohanes" ? 43 : 1;
    const verses = Array.from(
      { length: Number(b ?? a) - Number(a) + 1 },
      (_, i) =>
        `<verse><number>${Number(a) + i}</number><title>Judul</title><text>TB uji ayat ${Number(a) + i}.</text></verse>`,
    ).join("");
    return route.fulfill({
      contentType: "text/xml",
      body: `<?xml version="1.0"?><bible><book name="${name}"><book_id>${order}</book_id><chapter><chap>${chapter}</chap><verses>${verses}</verses></chapter></book></bible>`,
    });
  });
  await install(page);
  await page.getByText(/^Sumber online:/).click();
  await expect(
    page
      .getByLabel("Versi Alkitab", { exact: true })
      .locator("option[value=tb]"),
  ).toHaveAttribute("disabled", "");
  await page.getByLabel(/TB dipakai untuk ibadah non-komersial/).check();
  await page.getByRole("button", { name: "Pakai TB", exact: true }).click();
  await expect(page.getByLabel("Versi Alkitab", { exact: true })).toHaveValue(
    "tb",
  );
  await page.getByRole("button", { name: "Tes TB", exact: true }).click();
  await expect(bible(page)).toContainText(
    "Berhasil · Yohanes 3:16: TB uji ayat 16.",
  );

  await page.getByLabel("Cari ayat", { exact: true }).fill("Kej 1:3-5");
  await page.getByRole("button", { name: "Pilih", exact: true }).click();
  await expect(rows(page).first()).toContainText("TB (SABDA)");
  await expect(rows(page).nth(1)).toContainText("TB uji ayat 3.");
  await expect(rows(page).nth(1)).not.toContainText("Let there be light");
  expect(asked).toContain("Kejadian 1:3-5");
  await expect(
    bible(page).getByRole("link", { name: "sabda.org ↗" }),
  ).toHaveAttribute("href", "https://sabda.org/alkitab/tb/?kitab=1&pasal=1");

  await bible(page)
    .getByRole("button", { name: "Preview", exact: true })
    .click();
  // No Preview monitor: what Go Live shows is checked in Live Output.
  await page.getByRole("button", { name: "Go Live", exact: true }).click();
  const live = page.getByRole("region", { name: "LIVE projector control" });
  await expect(live.locator(".slide-lines").first()).toContainText(
    /³\s?TB uji ayat 3\..*⁵\s?TB uji ayat 5\./,
  );
  await expect(live.locator(".scripture-footer").first()).toContainText(
    "Kejadian 1:3–5 · TB · 1974",
  );
  await expect(live.locator(".scripture-footer").first()).not.toContainText(
    "©",
  );
});
