import type { UiLocale } from "./config";
import { marathiFor } from "./mr-fallback";
import type { Bilingual } from "./text";

/**
 * Units inside figures that are stored as one plain text ("22 km", "₹3.10 Cr", "6.5 km / 8 km"). Only a unit that
 * follows a number is translated, so names and sentences are never touched; the digits stay as they were typed.
 */
const UNITS: [RegExp, string][] = [
  [/(\d)\s*km\/hr?\b/gi, "$1 किमी/तास"],
  [/(\d)\s*km\b/gi, "$1 किमी"],
  [/(\d)\s*(?:Cr|Crores?)\b\.?/g, "$1 कोटी"],
  [/(\d)\s*Lakhs?\b/g, "$1 लाख"],
  // A bare "L" is lakh only in an amount of money ("₹4.50 L"); elsewhere it can mean litres.
  [/(₹\s*[\d.,]*\d)\s*L\b/g, "$1 लाख"],
  [/(\d)\s*(?:Tons?|Tonnes?)\b/gi, "$1 टन"],
];

/** A figure with its unit in the language of the UI. */
export function localizeUnits(text: string | null | undefined, locale: UiLocale): string {
  if (!text) return "";
  if (locale !== "mr") return text;
  return UNITS.reduce((s, [from, to]) => s.replace(from, to), text);
}

const DEVANAGARI = "०१२३४५६७८९";
const digitOf = (c: string) => (DEVANAGARI.includes(c) ? DEVANAGARI.indexOf(c) : Number(c));
const toNumber = (s: string) => [...s].reduce((n, c) => n * 10 + digitOf(c), 0);
const toDevanagari = (s: string) => s.replace(/\d/g, (c) => DEVANAGARI[Number(c)] ?? c);

/** Clock times with AM / PM, also after a Marathi date ("०८:३० AM"), get the Marathi part of the day in front. */
export function localizeClock(text: string, locale: UiLocale): string {
  if (locale !== "mr") return text;
  return text.replace(/([\d०-९]{1,2}):([\d०-९]{2})\s*(AM|PM)\b/gi, (_m, h: string, min: string, half: string) => {
    const hour = toNumber(h) % 12;
    const part = half.toUpperCase() === "AM" ? "सकाळी" : hour < 4 ? "दुपारी" : "सायं.";
    return `${part} ${h}:${min}`;
  });
}

const MONTHS: Record<string, string> = { Jan: "जाने.", Feb: "फेब्रु.", Mar: "मार्च", Apr: "एप्रि.", May: "मे", Jun: "जून", Jul: "जुलै", Aug: "ऑग.", Sep: "सप्टें.", Oct: "ऑक्टो.", Nov: "नोव्हें.", Dec: "डिसें." };
const DIRECTIONS: Record<string, string> = {
  N: "उ", S: "द", E: "पू", W: "प", NW: "वायव्य", NE: "ईशान्य", SW: "नैऋत्य", SE: "आग्नेय",
  NNE: "उ-ईशान्य", ENE: "पू-ईशान्य", ESE: "पू-आग्नेय", SSE: "द-आग्नेय", SSW: "द-नैऋत्य", WSW: "प-नैऋत्य", WNW: "प-वायव्य", NNW: "उ-वायव्य",
};

/** Weather figures (wind, visibility, sunrise, date): units, compass direction, month and day part, Devanagari digits. */
export function localizeWeather(value: string | undefined, locale: UiLocale): string | undefined {
  if (!value || locale !== "mr") return value;
  return toDevanagari(
    localizeUnits(localizeClock(value, locale), locale)
      .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m) => MONTHS[m] ?? m)
      .replace(/\b[NSEW]{1,3}\b/g, (m) => DIRECTIONS[m] ?? m),
  );
}

/**
 * Condition texts of the weather services (lower case). OpenWeatherMap has no Marathi at all and WeatherAPI.com can
 * answer in English, so the usual conditions are translated here.
 */
const CONDITIONS: Record<string, string> = {
  "clear sky": "निरभ्र आकाश", clear: "निरभ्र", sunny: "स्वच्छ ऊन",
  "few clouds": "तुरळक ढग", "scattered clouds": "विखुरलेले ढग", "broken clouds": "अंशतः ढगाळ", "overcast clouds": "पूर्ण ढगाळ",
  "partly cloudy": "अंशतः ढगाळ", cloudy: "ढगाळ", overcast: "पूर्ण ढगाळ",
  mist: "धुके", fog: "दाट धुके", haze: "धुरके", smoke: "धूर", dust: "धूळ", sand: "वाळूचे वारे", squalls: "सोसाट्याचा वारा",
  "patchy rain possible": "तुरळक पावसाची शक्यता", "patchy rain nearby": "जवळपास तुरळक पाऊस", "patchy light rain": "तुरळक हलका पाऊस",
  drizzle: "रिमझिम पाऊस", "light drizzle": "हलकी रिमझिम", "patchy light drizzle": "तुरळक हलकी रिमझिम", "light intensity drizzle": "हलकी रिमझिम",
  rain: "पाऊस", "light rain": "हलका पाऊस", "moderate rain": "मध्यम पाऊस", "moderate rain at times": "अधूनमधून मध्यम पाऊस",
  "heavy rain": "जोरदार पाऊस", "heavy rain at times": "अधूनमधून जोरदार पाऊस", "heavy intensity rain": "जोरदार पाऊस", "very heavy rain": "अतिशय जोरदार पाऊस", "extreme rain": "अतिवृष्टी",
  "shower rain": "पावसाच्या सरी", "light rain shower": "पावसाच्या हलक्या सरी", "light intensity shower rain": "पावसाच्या हलक्या सरी",
  "moderate or heavy rain shower": "पावसाच्या मध्यम ते जोरदार सरी", "heavy intensity shower rain": "पावसाच्या जोरदार सरी", "torrential rain shower": "मुसळधार सरी",
  thunderstorm: "वादळी पाऊस", "thundery outbreaks possible": "विजांच्या कडकडाटाची शक्यता", "thundery outbreaks in nearby": "जवळपास विजांचा कडकडाट",
  "thunderstorm with light rain": "विजांसह हलका पाऊस", "thunderstorm with rain": "विजांसह पाऊस", "thunderstorm with heavy rain": "विजांसह जोरदार पाऊस",
  "patchy light rain with thunder": "विजांसह तुरळक हलका पाऊस", "moderate or heavy rain with thunder": "विजांसह मध्यम ते जोरदार पाऊस",
};

/** Marathi text of a weather condition, or null when it is not a known one. */
export function marathiCondition(value: string | Bilingual | null | undefined): string | null {
  if (!value) return null;
  if (typeof value !== "string" && value.mr?.trim()) return value.mr.trim();
  const text = typeof value === "string" ? value : value.en;
  if (!text) return null;
  return CONDITIONS[text.trim().toLowerCase()] ?? marathiFor(text);
}

type NamedUnit = { nameEn?: string | null; nameMr?: string | null } | null | undefined;

/**
 * Marathi form of a place typed in English ("Ganeshwadi, Maharashtra"), from the names the website already has (its
 * Gram Panchayat, taluka and district). Null when any part is unknown: a half-translated place is never shown.
 */
export function marathiPlace(text: string | null | undefined, known: NamedUnit[]): string | null {
  if (!text?.trim()) return null;
  const whole = marathiFor(text);
  if (whole) return whole;
  const names = new Map<string, string>([["maharashtra", "महाराष्ट्र"]]);
  for (const u of known) if (u?.nameEn?.trim() && u.nameMr?.trim()) names.set(u.nameEn.trim().toLowerCase(), u.nameMr.trim());
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean).map((p) => names.get(p.toLowerCase()) ?? null);
  return parts.length > 0 && parts.every(Boolean) ? parts.join(", ") : null;
}
