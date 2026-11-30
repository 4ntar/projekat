import { z } from "zod";
import { ADMIN_UNIT_TYPES, CATEGORY_GROUPS, CITY_KINDS, INSTITUTION_TYPES, INSTITUTION_VERIFICATIONS, REPORT_SEVERITIES } from "../enums";

export const cityGrammarSchema = z.strictObject({
  nom: z.string(),
  gen: z.string(),
  acc: z.string(),
  loc: z.string(),
  gender: z.enum(["m", "f", "n"]),
});
export type CityGrammar = z.infer<typeof cityGrammarSchema>;

export const cityLocalizedNamesSchema = z
  .object({ bs: cityGrammarSchema })
  .catchall(z.object({ nom: z.string() }).partial());

export const citySummarySchema = z
  .strictObject({
    slug: z.string(),
    code: z.string(),
    kind: z.enum(CITY_KINDS),
    name: z.string(),
    localizedNames: cityLocalizedNamesSchema,
    description: z.string(),
    center: z.strictObject({ lat: z.number(), lng: z.number() }),
    defaultZoom: z.int(),
    bbox: z.strictObject({ minLat: z.number(), minLng: z.number(), maxLat: z.number(), maxLng: z.number() }),
    coverImage: z.strictObject({ url: z.string(), srcSet: z.string().nullable() }).nullable(),
    coverAttribution: z
      .strictObject({ author: z.string(), license: z.string(), licenseUrl: z.string().optional(), sourceUrl: z.string().optional() })
      .nullable(),
    activeReports: z.int().min(0),
  })
  .meta({ id: "CitySummary" });
export type CitySummary = z.infer<typeof citySummarySchema>;

export const adminUnitSchema = z
  .strictObject({
    id: z.uuid(),
    parentId: z.uuid().nullable(),
    type: z.enum(ADMIN_UNIT_TYPES),
    name: z.string(),
    slug: z.string(),
  })
  .meta({ id: "AdministrativeUnit" });
export type AdminUnit = z.infer<typeof adminUnitSchema>;

export const institutionSummarySchema = z
  .strictObject({
    slug: z.string(),
    name: z.string(),
    type: z.enum(INSTITUTION_TYPES),
    verification: z.enum(INSTITUTION_VERIFICATIONS),
    logoUrl: z.string().nullable(),
  })
  .meta({ id: "InstitutionSummary" });
export type InstitutionSummary = z.infer<typeof institutionSummarySchema>;

export const cityDetailSchema = citySummarySchema
  .extend({ units: z.array(adminUnitSchema), institutions: z.array(institutionSummarySchema) })
  .meta({ id: "CityDetail" });
export type CityDetail = z.infer<typeof cityDetailSchema>;

export const categorySchema = z
  .strictObject({
    id: z.uuid(),
    slug: z.string(),
    group: z.enum(CATEGORY_GROUPS),
    name: z.string(),
    description: z.string(),
    examples: z.string().nullable(),
    iconKey: z.string(),
    defaultSeverity: z.enum(REPORT_SEVERITIES),
    safetyHint: z.string().nullable(),
  })
  .meta({ id: "Category" });
export type Category = z.infer<typeof categorySchema>;
