# Local Scripture dataset format v1

## Indonesian Bible (Scriptures tab)

The Scriptures tab holds one section, **Alkitab**: the Indonesian Bible only.

| File | Translation | License | Slide attribution |
| --- | --- | --- | --- |
| `public/scriptures/ayt.json` | Alkitab Yang Terbuka (AYT) 2024, Bahasa Indonesia | YLSA-AYT, CC BY-NC-SA (non-commercial, attribution) | AYT © YLSA · CC BY-NC-SA |

It covers Genesis–Revelation (66 books, 1,189 chapters, 31,102 verses) with OSIS book IDs. Book names and common abbreviations work (`Kej 1:3-10`, `Yoh 3:16`).

- **Install:** **Pasang Alkitab** (after the non-commercial consent checkbox) downloads the file once and runs it through the normal importer (`ImportCoordinator`: worker validation, SHA-256, atomic write). It is then an ordinary offline dataset (`src/scriptures/bundledBible.ts`).
- **Pick:** Kitab, Pasal, Ayat dari–sampai, or the quick search box (one range within one chapter). Selections are stored on the AYT dataset, exactly like any Scripture selection, so schedules, backups and restore are unchanged.
- **One language:** slides show the Indonesian text only. Earlier versions also installed the English KJV and showed it in a right-hand column; a KJV dataset still on a device is ignored and never added to slides. The two-column slide fields (`Page.parallel`, `ScriptureCaption.parallel`) stay in the format so older checkpoints and backups still open.
- **Slides:** the picked verses go on as few slides as possible. Consecutive verses share a slide, each starting with its number ("⁴ … ⁵ …"), with the font shrunk as far as needed (plain style: down to half the normal size and as many lines as the screen height allows, stored per slide as `Page.fontSize`; themed decks: the theme's own shrink down to its minimum size). When more than one slide is needed the verses are spread evenly (`appendScripture`, two-pointer fit check plus an even split). A slide holding a single verse keeps that verse's exact text at the normal size and continues over several slides when it is too long.
- **No other versions:** the tab offers AYT only. Earlier versions could also fetch TB (Alkitab SABDA), TB2 (LAI Bible API) and ESV online; those sources were removed, and the API keys and verse text they kept in the browser are deleted when the app starts.

### Building the files

```bash
node scripts/scripture/build-ayt.mjs <indayt_vpl.txt>   # from https://ebible.org/details.php?id=indayt (indayt_vpl.zip)
```

AYT text is kept exactly as published. `src/scriptures/bundledBible.test.ts` validates the file with the app's own importer and checks the slides.

## Dataset format

Phase 4 accepts only a user-selected UTF-8 JSON file, maximum 32 MiB (also checked after canonical serialization). There is no bundled translation, remote importer, or conversion service. Export and general backup/restore remain outside this phase. Keep the original authorized file separately.

## Envelope

Required fields, with no unknown properties:

```ts
{
  format: "worship-scripture",
  version: 1,
  translation: {
    publisher: string, code: string, name: string,
    abbreviation: string, edition: string, language: string,
    versification: string, coverage: "complete" | "partial",
    source: string,
    license: {
      kind: "public-domain" | "licensed" | "permission",
      notice: string, reference: string, displayAttribution: string,
      permissions: {
        offlineStorage: true, projection: true,
        localSnapshots: true, export: boolean
      }
    }
  },
  books: [{
    id: string, name: string, aliases: string[], order: number,
    chapters: [{number: number, verses: number[]}]
  }],
  verses: [{book: string, chapter: number, verse: number, text: string}],
  integrity: {algorithm: "SHA-256", contentHash: string}
}
```

`language` must be a valid BCP-47 tag. Publisher/code/edition/language/versification identify a logical edition; an existing identity is never overwritten. Identical content is reported as already imported; conflicting content under the same identity is rejected. A genuinely new authorized edition uses different edition metadata and receives a separate local dataset ID.

Book IDs use ASCII letters/digits plus `.`, `_`, `-`, start with a letter/digit, and are unique. Names and aliases belong to the supplied catalog, with no assumed English/Indonesian canon. Ambiguous aliases after NFKC/lowercase/space/period normalization are rejected. Orders must be contiguous from 1. Chapters are ascending integers 1–999; declared verse numbers are ascending integers 1–9999. At most 256 books and 100,000 verses are accepted.

The flat verse list must match the book/chapter manifest exactly in count, coordinates, and order. Missing, duplicate, extra, or reordered records cause rejection of the entire import. Partial editions are allowed when declared; `coverage: complete` is a supplier declaration, not an external completeness certification. Gaps in a requested numeric range produce an error rather than invented text or silent skipping. Non-integer verse labels, merged coordinate labels, and cross-book range syntax are not supported in v1.

Text is nonempty, at most 30,000 UTF-16 code units per verse. Unicode, whitespace, tabs, CRLF, and punctuation are retained exactly. Disallowed control characters and unpaired surrogates are rejected. Metadata labels are trimmed, nonempty, bounded strings. License notice is limited to 10,000 code units and displayed attribution to 300; unsupported custom fields/conditions are rejected. React renders supplied strings as text, never HTML. Source/license references are displayed as plain text and are never fetched.

## Integrity generation

1. Remove only the top-level `integrity` field.
2. Recursively serialize objects with property names sorted using JavaScript `.sort()`; serialize arrays in their original order. Encode keys/scalars using `JSON.stringify`, with no extra whitespace. Do not normalize or modify any string.
3. UTF-8 encode this canonical JSON and calculate SHA-256. Store its 64 lowercase hex digits in `integrity.contentHash`.
4. Serialize the complete envelope as UTF-8 JSON. File indentation is arbitrary; decoded verse text must remain exact.

The implementation is `canonicalJSON`, `unsigned`, and `sha256` in `src/scriptures/importFormat.ts`. An original synthetic fixture and signing helper are in `src/scriptures/testFixtures.ts`; they are used only by tests and are not imported by the application entry points. The fixture is deliberately not a Bible translation.

The import also records SHA-256 of the original file bytes and per-verse coordinate/text hashes. SHA-256 detects accidental content changes; it does not authenticate a publisher or establish usage rights. Stored verses are checked for integrity when read. A party able to rewrite both local content and its hashes remains outside this integrity guarantee.

## Permissions and workflow

The importer requires all three capabilities: offline storage, projection, and retention of local presentation snapshots. Read the actual permission terms before attesting. The application records the supplied notice, permission reference, required display attribution, and attestation timestamp; it cannot verify legal entitlement. `export` is recorded for future policy checks and does not enable an export feature.

If permissions are missing, contradictory, or depend on a condition this format cannot represent/enforce, do not import by removing that condition. Obtain a supported, authorized dataset and request a separate architecture review for unsupported requirements.

Review metadata and check the explicit authorization checkbox before committing. Validation occurs before writes; all records commit in a single WriterGate-tracked transaction. Cancellation, writer loss, request failure, and quota errors abort the transaction. A conservative free-space estimate can refuse an import before opening the write transaction. Other datasets, settings, songs, schedules, and checkpoints are not replaced by import.

## Browsing and presentation

Reference examples use the chosen dataset's aliases: `John 3`, `John 3:16`, `John 3:16-18,20`, `John 3:20-4:2`. Selections are deduplicated and ordered by the imported catalog, with a maximum of 500 verses. Text search is a normalized Unicode literal substring search, not a regex, linguistic index, or concordance. Search normalization never changes stored/displayed text.

Each verse starts a new slide sequence. Long verses continue across exact text slices, each carrying reference, translation abbreviation/edition, attribution, and continuation number. A deck is limited to 10,000 frames and 16 MiB. Renderer overflow rejects the candidate frame and preserves prior output; shorten the selection or choose a fitting layout rather than hiding attribution. Checkpoints retain complete selected text and supplied license metadata so frozen output survives source deletion. They do not retain the entire imported corpus.
