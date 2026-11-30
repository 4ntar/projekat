// Bosnian validation messages for every zod schema used in forms (shared with the API).
import { bosnianErrorMap } from "@mojgrad/shared";
import { z } from "zod";

z.config({ customError: bosnianErrorMap });
