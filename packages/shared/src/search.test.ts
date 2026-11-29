import { describe, expect, it } from "vitest";
import { containsCyrillic, normalizeForSearch } from "./search";

describe("normalizeForSearch", () => {
  it("folds Bosnian diacritics", () => {
    expect(normalizeForSearch("Džemala Bijedića")).toBe("dzemala bijedica");
    expect(normalizeForSearch("Čičin Han, Šip, Žuć")).toBe("cicin han sip zuc");
  });

  it("maps đ to dj (no Unicode decomposition exists)", () => {
    expect(normalizeForSearch("Đulići i Međugorje")).toBe("djulici i medjugorje");
  });

  it("transliterates Serbian Cyrillic so both scripts match", () => {
    expect(normalizeForSearch("Џемала Биједића")).toBe(normalizeForSearch("Džemala Bijedića"));
    expect(normalizeForSearch("Бања Лука")).toBe("banja luka");
    expect(normalizeForSearch("Љубљана Њива Ђурђевдан")).toBe("ljubljana njiva djurdjevdan");
  });

  it("strips punctuation and collapses whitespace", () => {
    expect(normalizeForSearch("  Rupa!!  na   cesti,\n kod br. 12  ")).toBe("rupa na cesti kod br 12");
  });

  it("detects Cyrillic content", () => {
    expect(containsCyrillic("Сун, 29 Нов 2026")).toBe(true);
    expect(containsCyrillic("Ulica Ferhadija")).toBe(false);
  });
});
