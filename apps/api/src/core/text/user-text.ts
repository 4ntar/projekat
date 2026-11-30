// Normalisation of user-written text before it is stored (docs/SECURITY.md §6): Unicode NFC, no
// control or format characters (zero-width, bidi overrides: anti-spoofing), tidy whitespace.
// Newlines survive only in multi-line fields, with at most one blank line in a row.
export function cleanUserText(value: string, options: { multiline: boolean }): string {
  let s = value.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  s = s.replace(/\p{Cf}/gu, "");
  s = s.replace(/\p{Cc}/gu, (c) => (c === "\n" ? c : ""));
  if (!options.multiline) s = s.replace(/\n/g, " ");
  s = s.replace(/ {2,}/g, " ");
  if (options.multiline) s = s.replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n");
  return s.trim();
}
