import { marathiFor } from "@/i18n/mr-fallback";
import type { PublicTenantDto, TenantSettingsDto } from "@/types/api";

/** The website the Figma design was drawn for: its placeholder text is already about the right village. */
export const DESIGN_SLUG = "savardari";

export type Pair = { from: RegExp; to: string };

const DESIGN_PHONE = "(?:\\+91[ -]?)?97676 ?94340";
const DESIGN_EMAIL = "savardarigrampanchayat@gmail\\.com";

/**
 * The design's placeholder phone, e-mail and PIN code are Savardari's real ones, so no other website may show them
 * (or send a form to them). Each is swapped for the website's own contact setting; without one, a line that holds
 * only that detail ("Email id: …") is dropped, which leaves an empty value the sections hide.
 * Returns null for the design's own website.
 */
export function designContact(tenant: { slug: string; settings?: Pick<TenantSettingsDto, "contact"> } | null | undefined): Pair[] | null {
  if (!tenant || tenant.slug === DESIGN_SLUG) return null;
  const pairs: Pair[] = [
    { from: /(Gram Panchayat: Savardari, Taluka: Khed, District: Pune) – 410501/g, to: "$1" },
    { from: /(ग्रामपंचायत: सा?वरदरी, तालुका: खेड, जिल्हा: पुणे) – ४१०५०१/g, to: "$1" },
  ];
  const add = (detail: string, own: string | undefined) => {
    const line = `(?:[^\\n:]{0,30}: )?${detail}[ \\t]*`;
    if (own?.trim()) pairs.push({ from: new RegExp(detail, "g"), to: own.trim().replaceAll("$", "$$$$") });
    else pairs.push({ from: new RegExp(`^${line}\\n|\\n?^${line}$`, "gm"), to: "" });
  };
  add(DESIGN_PHONE, tenant.settings?.contact?.phone);
  add(DESIGN_EMAIL, tenant.settings?.contact?.email);
  return pairs;
}

/**
 * The design's placeholder text is written about Savardari (Khed taluka, Pune). On any other website that text would
 * name the wrong village, so each design name is swapped for the website's own: the Gram Panchayat, its taluka and
 * its district. Returns null for the design's own website (nothing to swap) or when there is nothing to swap in.
 * The design's contact details are swapped with them (see designContact).
 * Marathi names get a guard so "खेडे" (village) is never read as "खेड" (Khed).
 */
export function designNames(tenant: (Pick<PublicTenantDto, "slug" | "nameEn" | "nameMr" | "area"> & Partial<Pick<PublicTenantDto, "settings">>) | null | undefined): Pair[] | null {
  if (!tenant || tenant.slug === DESIGN_SLUG) return null;
  // Contact details first: the address is matched by the design's own names.
  const pairs: Pair[] = designContact(tenant) ?? [];
  const add = (from: RegExp, to: string | undefined) => {
    if (to && to.trim()) pairs.push({ from, to: to.trim() });
  };
  const MR_END = "(?![\u0900-\u0903\u093A-\u094F])";
  // A name that already says "Gram Panchayat" replaces the whole phrase, so it does not read "Gram Panchayat Test Gram Panchayat".
  if (/gram panchayat/i.test(tenant.nameEn)) add(/\bGram Panchayat Savardari\b/g, tenant.nameEn);
  if (tenant.nameMr.includes("ग्रामपंचायत")) add(new RegExp(`ग्रामपंचायत सा?वरदरी${MR_END}`, "g"), tenant.nameMr);
  // "1s" is the search text inside a Google Maps embed address ("…!1sSavardari,+Khed,+Pune").
  add(/(?:\b|(?<=!1s))Savardari\b/g, tenant.nameEn);
  add(new RegExp(`सा?वरदरी${MR_END}`, "g"), tenant.nameMr);
  // Marathi forms continue with a suffix ("सवरदरीचे"), so those are swapped too.
  add(/सा?वरदरी(?=[ऀ-ॿ])/g, tenant.nameMr);
  add(/\bKhed\b/g, tenant.area?.taluka?.nameEn);
  add(new RegExp(`खेड${MR_END}`, "g"), tenant.area?.taluka?.nameMr);
  add(/\bPune\b/g, tenant.area?.district?.nameEn);
  add(new RegExp(`पुणे${MR_END}`, "g"), tenant.area?.district?.nameMr);
  return pairs.length ? pairs : null;
}

/** Deep copy of section data with every string passed through the name swaps; other values are untouched. */
export function localizeDesign<T>(value: T, pairs: Pair[] | null): T {
  if (!pairs) return value;
  const swap = (v: string) => pairs.reduce((s, p) => s.replace(p.from, p.to), v);
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return swap(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const out = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, walk(x)]));
      // English-only design text is translated by a lookup on its English wording. Once the English has the name
      // swapped that lookup no longer matches, so the Marathi is looked up first and swapped the same way.
      if (typeof o.en === "string" && (o.mr === undefined || o.mr === null)) {
        const mr = marathiFor(o.en);
        if (mr) out.mr = swap(mr);
      }
      return out;
    }
    return v;
  };
  return walk(value) as T;
}
