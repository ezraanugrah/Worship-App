import { editionKey, type Translation, type TranslationInfo } from "./models";
/**
 * The bundled Bible: Alkitab Yang Terbuka (AYT, Indonesian), served from
 * public/scriptures and stored offline once installed.
 */
type Identity = Pick<
  TranslationInfo,
  "publisher" | "code" | "edition" | "language" | "versification"
>;
export type BundledBible = {
  key: "ayt";
  file: string;
  label: string;
  language: string;
  identity: Identity;
};
export const INDONESIAN: BundledBible = {
  key: "ayt",
  file: "/scriptures/ayt.json",
  label: "Alkitab Yang Terbuka (AYT)",
  language: "Indonesia",
  identity: {
    publisher: "Yayasan Lembaga SABDA (YLSA)",
    code: "AYT",
    edition: "2024",
    language: "id",
    versification: "KJV",
  },
};
export const BUNDLED_BIBLES = [INDONESIAN];
export const findBible = (bible: BundledBible, translations: Translation[]) =>
  translations.find((t) => editionKey(t.info) === editionKey(bible.identity));
/** Downloads a bundled file as a File for ImportCoordinator.choose. */
export async function downloadBible(
  bible: BundledBible,
  fetcher: typeof fetch = fetch,
): Promise<File> {
  let response: Response;
  try {
    response = await fetcher(bible.file, { cache: "no-cache" });
  } catch {
    throw new Error(
      `Tidak bisa mengunduh ${bible.label}. Periksa koneksi internet; cukup sekali, setelah itu tersimpan di perangkat.`,
    );
  }
  if (!response.ok)
    throw new Error(
      `Gagal mengunduh ${bible.label} (HTTP ${response.status}). Coba lagi.`,
    );
  return new File([await response.blob()], `${bible.key}.json`, {
    type: "application/json",
  });
}
