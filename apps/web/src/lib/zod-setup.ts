// Bosnian validation messages for every zod schema used in forms (shared with the API).
import { bosnianErrorMap } from "@mojgrad/shared";
import { z } from "zod";

// jitless: otherwise zod probes `new Function` once, and the production CSP (script-src 'self', no
// 'unsafe-eval') reports that probe as a violation even though zod catches it (docs/SECURITY.md §9).
z.config({ customError: bosnianErrorMap, jitless: true });
