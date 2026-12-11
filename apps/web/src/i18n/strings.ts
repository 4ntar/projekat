// Adds strings to the Bosnian catalogue at runtime. The area modules in ./areas call it when they load, so
// their strings travel with the routes that use them instead of the app's entry (docs/PERFORMANCE.md §1).
import i18n from "./index";

export function addStrings(strings: Record<string, unknown>): void {
  i18n.addResourceBundle("bs", "translation", strings, true, true);
}
