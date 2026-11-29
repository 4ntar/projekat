// Text normalisation shared by writes (reports.search_text) and queries (docs/DATABASE_DESIGN.md §6.3).
// "Džemala Bijedića", "dzemala bijedica" and "Џемала Биједића" all normalise to the same string.

const SERBIAN_CYRILLIC_TO_LATIN: Readonly<Record<string, string>> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "đ", е: "e", ж: "ž", з: "z", и: "i",
  ј: "j", к: "k", л: "l", љ: "lj", м: "m", н: "n", њ: "nj", о: "o", п: "p", р: "r",
  с: "s", т: "t", ћ: "ć", у: "u", ф: "f", х: "h", ц: "c", ч: "č", џ: "dž", ш: "š",
};

/** Transliterates Serbian Cyrillic to Bosnian/Serbian Latin (lower-case input expected). */
export function transliterateCyrillic(lowercased: string): string {
  let out = "";
  for (const ch of lowercased) out += SERBIAN_CYRILLIC_TO_LATIN[ch] ?? ch;
  return out;
}

export function normalizeForSearch(input: string): string {
  let s = input.toLowerCase();
  s = transliterateCyrillic(s);
  s = s.replaceAll("đ", "dj"); // đ has no Unicode decomposition
  s = s.normalize("NFD").replace(/\p{M}+/gu, "");
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  return s.trim().replace(/\s+/g, " ");
}

/** Detects Cyrillic text so the UI can mark it with lang="sr-Cyrl". */
export function containsCyrillic(input: string): boolean {
  return /\p{Script=Cyrillic}/u.test(input);
}
