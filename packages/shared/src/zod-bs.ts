// Bosnian validation messages for zod issues, installed in both the API (Problem field
// errors) and the web app (form errors) via `z.config({ customError: bosnianErrorMap })`.
import type { z } from "zod";

type Issue = Parameters<NonNullable<z.core.$ZodConfig["customError"]>>[0];

function plural(n: number, one: string, few: string, other: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return other;
}

export function bosnianErrorMap(issue: Issue): string | undefined {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined || issue.input === null ? "Ovo polje je obavezno." : "Neispravna vrijednost.";
    case "too_small": {
      const min = Number(issue.minimum);
      if (issue.origin === "string") {
        return min <= 1 ? "Ovo polje je obavezno." : `Unesi najmanje ${min} ${plural(min, "znak", "znaka", "znakova")}.`;
      }
      if (issue.origin === "array") return `Odaberi najmanje ${min}.`;
      return `Vrijednost mora biti najmanje ${min}.`;
    }
    case "too_big": {
      const max = Number(issue.maximum);
      if (issue.origin === "string") return `Najviše ${max} ${plural(max, "znak", "znaka", "znakova")}.`;
      if (issue.origin === "array") return `Najviše ${max} stavki.`;
      return `Vrijednost može biti najviše ${max}.`;
    }
    case "invalid_format":
      if (issue.format === "email") return "Unesi ispravnu e-mail adresu.";
      if (issue.format === "url") return "Unesi ispravan link.";
      if (issue.format === "uuid") return "Neispravan identifikator.";
      return "Neispravan format.";
    case "invalid_value":
      return "Odaberi jednu od ponuđenih vrijednosti.";
    case "unrecognized_keys":
      return "Zahtjev sadrži nepoznata polja.";
    default:
      return undefined; // keep schema-provided or default messages
  }
}
