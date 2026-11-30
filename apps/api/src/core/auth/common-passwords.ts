// Frequently used passwords of 10+ characters (shorter ones already fail the length rule),
// including local variants. Compared case-insensitively after removing spaces.
export const COMMON_PASSWORDS: ReadonlySet<string> = new Set([
  "1234567890", "0123456789", "0987654321", "1111111111", "0000000000", "1234512345", "1122334455",
  "123456789a", "a123456789", "12345678910", "123123123123", "qwertyuiop", "qwerty1234", "qwerty12345",
  "1q2w3e4r5t", "1q2w3e4r5t6y", "q1w2e3r4t5", "asdfghjkl1", "zxcvbnm123", "password12", "password123",
  "password1234", "passw0rd123", "p@ssw0rd123", "iloveyou12", "iloveyou123", "abcdefghij", "abc1234567",
  "administrator", "admin12345", "welcome123", "welcome1234", "letmein123", "football123", "monkey12345",
  "sunshine123", "princess123", "dragon1234", "superman123", "batman12345", "starwars123", "trustno1234",
  "lozinka123", "lozinka1234", "lozinka12345", "mojalozinka", "sifra12345", "sifra123456", "šifra12345",
  "sarajevo123", "sarajevo1234", "sarajevo2026", "bosna12345", "bosna123456", "bosnaihercegovina",
  "banjaluka123", "mostar12345", "tuzla123456", "zenica12345", "mojgrad123", "mojgrad2026",
  "volimte1234", "volimtepuno", "zeljeznicar", "zeljeznicar1921", "sarajevo1946", "fksarajevo",
  "qazwsxedcrfv", "aaaaaaaaaa", "zzzzzzzzzz", "abcd123456", "changeme123", "internet123",
]);
