import type { PageKey } from "@/config/pages";
import type { PublicPageDto } from "@/types/api";
import { FIGMA_ABOUT_SECTIONS } from "./figma-about";
import { FIGMA_HOME_SECTIONS } from "./figma-home";
import { FIGMA_PAGE_SECTIONS } from "./figma-pages";
import { FIGMA_PAGE_SECTIONS_B } from "./figma-pages-b";
import { FIGMA_PAGE_SECTIONS_C } from "./figma-pages-c";
import { PAGE_SECTIONS } from "@/config/sections-pages";
import { PROJECTS_SECTIONS, SCHEMES_SECTIONS } from "@/config/sections-extra";
import { FIGMA_PAGE_SECTIONS_D } from "./figma-pages-d";
import { adaptWithDesign, mergeSameBlock } from "./design-adapters";
import { findSection } from "@/config/sections";

/** A section as the public site receives it, before backend data exists. */
export interface FallbackSection {
  sectionKey: string;
  sortOrder: number;
  data: Record<string, unknown>;
  /** Skip this placeholder when the backend has published any of these section keys. */
  skipIfPresent?: string[];
}

/**
 * Figma placeholder sections per page. Published backend sections always take precedence; a
 * fallback is used only for a section key the backend has not published. Remove an entry to stop
 * showing its placeholder.
 */
export const FALLBACK_SECTIONS: Partial<Record<PageKey, FallbackSection[]>> = {
  home: FIGMA_HOME_SECTIONS,
  about: FIGMA_ABOUT_SECTIONS,
  ...FIGMA_PAGE_SECTIONS,
  ...FIGMA_PAGE_SECTIONS_B,
  ...FIGMA_PAGE_SECTIONS_C,
  ...FIGMA_PAGE_SECTIONS_D,
};

/**
 * NEXT_PUBLIC_DESIGN_FALLBACKS=off: the public pages draw only what is published (sections and records). Blocks that
 * nobody has published no longer show the design's placeholder content; only the blocks fed by records (projects,
 * schemes, announcements) stay, with their sample rows dropped. Default (unset): a block nobody has published still
 * shows its design content, so a website that has not had its design content published yet keeps working.
 */
export function designFallbacksOn(): boolean {
  return process.env.NEXT_PUBLIC_DESIGN_FALLBACKS !== "off";
}

/**
 * Home page section order from the Figma design. Backend sort orders are overridden for these
 * keys so the page always follows the final design, Figma "1. Home page" 375:12279 (hero → stats → Our Leaders → About
 * → indicators + ward map → what is new + achievements → weather + Sarpanch → welcome video + progress → notices).
 */
const HOME_ORDER: Record<string, number> = {
  banner: 0,
  hero: 0,
  "quick-stats": 10,
  "quick-links": 15,
  welcome: 20,
  "about-cards": 20,
  "monthly-metrics": 22,
  "ward-details": 23,
  achievements: 28,
  "whats-new": 29,
  weather: 30,
  "sarpanch-message": 31,
  "welcome-video": 34,
  "village-progress": 35,
  leaders: 12,
  notices: 50,
  "home-gallery": 55,
};

/**
 * Published sections the final Figma home does not show: Citizen Services (quick-links) is drawn on the Citizen Services
 * page instead (between its hero and the RTS card, see the services page), and the design has no photo gallery.
 */
const HOME_HIDDEN = new Set(["quick-links", "home-gallery"]);

/**
 * Merge published backend sections with Figma placeholders for the same page.
 * Returns a page-shaped object so the existing renderers need no change.
 */
type Obj = Record<string, unknown>;
const labelOf = (v: unknown): string => {
  const o = v as { en?: string } | undefined;
  return (o?.en ?? "").trim().toLowerCase();
};

/**
 * Fill presentation-only labels (captions, link labels) that a published section left out, using the
 * Figma placeholder for the same section. Values and data rows are never copied: only text that
 * describes a row the backend already has (matched by its English label), or a missing section link.
 */
function fillLabels(sectionKey: string, data: Obj, fallback: Obj): Obj {
  if (sectionKey === "monthly-metrics") {
    const items = (data.items as Obj[] | undefined) ?? [];
    const base = new Map(((fallback.items as Obj[] | undefined) ?? []).map((i) => [labelOf(i.label), i]));
    return {
      ...data,
      period: data.period ?? fallback.period,
      items: items.map((i) => {
        const match = base.get(labelOf(i.label));
        return match?.caption && !i.caption ? { ...i, caption: match.caption } : i;
      }),
    };
  }
  if (sectionKey === "welcome-video" || sectionKey === "home-gallery") {
    // Empty fields (and an empty photo list) keep the design content.
    return { ...fallback, ...filled(data) };
  }
  if (sectionKey === "whats-new") {
    // Rows typed in the editor are shown as they are; with no rows the block keeps listing the announcements.
    return has(data.items) ? { heading: fallback.heading, viewAll: fallback.viewAll, ...filled(data) } : { ...fallback, ...filled(data) };
  }
  if (sectionKey === "about-cards") {
    // Published cards and pictures on top of the design block: what the editor left empty keeps the design value.
    return { ...fallback, ...filled(data) };
  }
  if (sectionKey === "weather") {
    // Live weather: the card draws the provider's figures. The published section only names the place; the design card
    // (with its sample figures) stays for when the provider is not available. Old manual figures still win if present.
    if (has(data.current)) return data;
    const shown = typeof data.location === "string" && data.location.trim() ? { en: data.location, ...(typeof data.locationMr === "string" && data.locationMr.trim() ? { mr: data.locationMr } : {}) } : fallback.location;
    return { ...fallback, location: shown };
  }
  if (sectionKey === "weather-update") {
    // Same on the Environment page: without typed figures the design's sample figures stay until the provider answers.
    return { ...data, current: data.current ?? fallback.current, forecast: data.forecast ?? fallback.forecast };
  }
  if (sectionKey === "financial-overview") {
    // Typed budget heads and funding sources are drawn by the design's block; what is left empty keeps the design value.
    if (!has(data.allocation) && !has(data.sources)) return data;
    const pick = (k: string) => (has(data[k]) ? data[k] : fallback[k]);
    return { ...fallback, title: has(data.heading) ? data.heading : fallback.title, budgetLabel: pick("budgetLabel"), sourcesLabel: pick("sourcesLabel"), allocation: pick("allocation"), sources: pick("sources"), action: pick("action") };
  }
  if (sectionKey === "achievements") return { ...data, wards: data.wards ?? fallback.wards };
  if (sectionKey === "ward-details") return { ...data, viewAll: data.viewAll ?? fallback.viewAll };
  if (sectionKey === "village-progress") {
    // An indicator the editor listed without a value shows the design's value for that label until one is entered.
    const base = new Map(((fallback.items as Obj[] | undefined) ?? []).map((i) => [labelOf(i.label), i]));
    const items = ((data.items as Obj[] | undefined) ?? []).map((i) => (i.valueText ? i : { ...i, valueText: base.get(labelOf(i.label))?.valueText }));
    return { ...data, items };
  }
  return data;
}

/**
 * Blocks added in "published content" mode: real data that is not an editable section (e.g. the
 * announcements module's live list). They carry no placeholder values.
 */
const LIVE_EXTRAS: Partial<Record<PageKey, FallbackSection[]>> = {};

/**
 * Blocks that show real records from other modules (projects, schemes) and stay visible in published mode.
 * Only their headings and labels come from the placeholder; the sample rows are dropped.
 */
const LIVE_BLOCKS: Partial<Record<PageKey, string[]>> = {
  // "before-after" (source: projects) shows published projects that have before / after pictures.
  projects: ["project-showcase", "before-after"],
  // "live-stats" are figures computed from the scheme and grievance records; they are kept as the design has them.
  schemes: ["scheme-levels", "scheme-showcase", "live-stats"],
  // The categories, the latest announcements and the calendar of the announcements page come from the announcements.
  announcements: ["announce-categories", "announce-feed"],
  services: ["live-stats"],
  // The call-out bands under the hero of these pages are fixed design text (no section holds them).
  grievance: ["callout"],
  contact: ["callout"],
  // "What's new" lists the latest announcements; "notices" builds its tabs from the announcement categories.
  home: ["whats-new", "notices"],
};

function liveBlocks(pageKey: PageKey): FallbackSection[] {
  const keep = LIVE_BLOCKS[pageKey] ?? [];
  return (FALLBACK_SECTIONS[pageKey] ?? [])
    .filter((x) => keep.includes(x.sectionKey))
    .map((x) => {
      const items = (x.data.items as Obj[] | undefined) ?? [];
      // The notice tabs and their rows come from the announcements; none of the sample tabs stay.
      if (x.sectionKey === "notices") return { ...x, data: { ...x.data, tabs: [] } };
      // Figures computed from records keep their tiles (each tile names the figure it shows).
      if (x.sectionKey === "live-stats") return x;
      return { ...x, data: { ...x.data, items: x.sectionKey === "scheme-levels" ? items.map((i) => ({ ...i, count: 0 })) : [] } };
    });
}

/**
 * Pages whose sections are managed in the admin (sections-pages.ts). While nothing of the page is
 * published the Figma placeholder page is shown; as soon as one section is published the page shows
 * only published content (no placeholders mixed in), so a half-finished page never shows sample data.
 */
function hasPublishedCms(pageKey: PageKey, published: { sectionKey: string }[]): boolean {
  // Projects and Schemes are defined in sections-extra; every other page in sections-pages.
  const defs = pageKey === "projects" ? PROJECTS_SECTIONS : pageKey === "schemes" ? SCHEMES_SECTIONS : (PAGE_SECTIONS[pageKey] ?? []);
  const keys = new Set(defs.map((s) => s.key));
  return keys.size > 0 && published.some((s) => keys.has(s.sectionKey));
}

/**
 * About page: the backend publishes its own keys (overview, history, geography, members, office, vision-mission,
 * roles-cards, emergency-services), which have no Figma layout of their own. Their content is merged into the design's
 * About sections (about-hero, about-history, about-structure, about-vision, about-roles, about-emergency) instead of
 * rendering beside them, so each block shows once, in the design layout, with the published data.
 */
const ABOUT_LEGACY = new Set(["overview", "history", "geography", "members", "office", "vision-mission", "roles-cards", "emergency-services"]);

/** Backend section key → the design section that shows it (anchors such as "page:about#members" follow the move). */
const ABOUT_ANCHORS: Record<string, string> = {
  overview: "about-hero",
  history: "about-history",
  // The hero's "Know Our Leaders" button points at #members; the leaders block is the design's answer to it.
  members: "leaders",
  office: "about-structure",
  "vision-mission": "about-vision",
  "roles-cards": "about-roles",
  "emergency-services": "about-emergency",
};
function aboutHref(href: unknown): unknown {
  if (typeof href !== "string") return href;
  const m = /^(page:about#)(.+)$/.exec(href);
  return m && ABOUT_ANCHORS[m[2]!] ? `${m[1]}${ABOUT_ANCHORS[m[2]!]}` : href;
}

const has = (v: unknown): boolean => {
  if (v == null) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.values(v as Obj).some((x) => typeof x === "string" && x.trim() !== "");
  return true;
};
/** Keep only the fields the backend actually filled (so the design's text stays where the backend has none). */
const filled = (o: Obj): Obj => Object.fromEntries(Object.entries(o).filter(([, v]) => has(v)));

/** Backend emergency icon / category → the design's emergency pictogram. */
const EMERGENCY_ICON: Record<string, string> = { siren: "total", ambulance: "ambulance", flame: "fire", fire: "fire", health: "health", alert: "disaster", bolt: "electricity", tree: "forest", shield: "women" };
const EMERGENCY_CATEGORY: Record<string, string> = { health: "health", police: "women", fire: "fire", disaster: "disaster", utility: "electricity", other: "total" };

/** Design pictogram for a published emergency row: the title names the special tiles (toll-free line, state centre). */
function emergencyIcon(i: Obj): string {
  const title = labelOf(i.title);
  if (/toll/.test(title)) return "tollfree";
  if (/state emergency|operations cent/.test(title)) return "state";
  if (/women|महिला/.test(title)) return "women";
  return EMERGENCY_ICON[String(i.icon)] ?? EMERGENCY_CATEGORY[String(i.category)] ?? "total";
}

function mergeAbout(fallback: FallbackSection, legacy: Map<string, Obj>): Obj {
  const d = fallback.data;
  switch (fallback.sectionKey) {
    case "about-hero": {
      const o = legacy.get("overview");
      if (!o) return d;
      const actions = ((o.actions as Obj[] | undefined) ?? []).filter((a) => a.href).map((a) => ({ ...a, href: aboutHref(a.href) }));
      return { ...d, ...filled({ eyebrow: o.eyebrow, title: o.heading, body: o.body, imageId: o.imageId }), ...(actions.length ? { actions } : {}) };
    }
    case "about-history": {
      const h = legacy.get("history") ?? {};
      const office = legacy.get("office") ?? {};
      // The two info cards under the text show the published office hours and contact details.
      const designCards = (d.cards as Obj[] | undefined) ?? [];
      const contactLines = (phone: string, email: string) => [office.phone ? `${phone}: ${String(office.phone)}` : "", office.email ? `${email}: ${String(office.email)}` : ""].filter(Boolean).join("\n");
      const contact = contactLines("Phone number", "Email id");
      // The labels are translated too, so the Marathi page does not mix English labels with Marathi text.
      const contactMr = contactLines("फोन क्रमांक", "ई-मेल");
      const cards = designCards.map((c, i) => (i === 0 && has(office.hours) ? { ...c, body: office.hours } : i === 1 && contact ? { ...c, body: { en: contact, mr: contactMr } } : c));
      return {
        ...d,
        cards,
        ...filled({ heading: h.heading, body: h.body, mainImageId: h.mainImageId, secondImageId: h.secondImageId, mapImageId: h.mapImageId, mapUrl: office.mapUrl, address: office.address }),
      };
    }
    case "about-structure": {
      const office = legacy.get("office") ?? {};
      const membersSection = legacy.get("members") ?? {};
      const people = ((membersSection.items as Obj[] | undefined) ?? []) as { name?: Obj; designation?: Obj; photoId?: string }[];
      const members = ((d.members as Obj[] | undefined) ?? []).map((m) => {
        const hit = people.find((p) => labelOf(p.designation) === labelOf(m.role));
        // `person`: the card shows a real member, so without a photo it gets a neutral avatar, not the design's sample portrait.
        return hit?.name ? { ...m, title: hit.name, person: true, ...(hit.photoId ? { photoId: hit.photoId } : {}) } : m;
      });
      // Published members whose designation has no card in the design get a card of their own.
      const extra = people.filter((p) => p.name && !members.some((m) => labelOf(m.role) === labelOf(p.designation))).map((p) => ({ role: p.designation, title: p.name, person: true, ...(p.photoId ? { photoId: p.photoId } : {}) }));
      const base = (d.office as Obj | undefined) ?? {};
      const keep = (k: string) => (office[k] ? { [k]: office[k] } : {});
      // With real members entered, the design's sample cards that matched nobody (sample portraits, generic text) go.
      const shownMembers = people.length > 0 ? [...members.filter((m) => (m as Obj).person), ...extra] : members;
      return { ...d, ...filled({ heading: membersSection.heading }), members: shownMembers, office: { ...base, ...keep("address"), ...keep("hours"), ...keep("phone"), ...keep("email") } };
    }
    case "about-vision": {
      const v = legacy.get("vision-mission");
      if (!v) return d;
      const vision = (v.vision as Obj | undefined) ?? {};
      const mission = (v.mission as Obj | undefined) ?? {};
      return {
        ...d,
        ...filled({ vision: vision.title, visionBody: vision.body, missionLabel: mission.title, mission: mission.body, missionPoints: mission.points, valuesLabel: v.valuesTitle, values: v.values, imageId: v.imageId }),
      };
    }
    case "about-roles": {
      const r = legacy.get("roles-cards");
      const items = ((r?.items as Obj[] | undefined) ?? []).map((i) => ({ title: i.title, icon: i.icon, points: i.responsibilities }));
      return r && items.length ? { ...d, ...filled({ heading: r.heading }), items } : d;
    }
    case "about-emergency": {
      const e = legacy.get("emergency-services");
      const rows = ((e?.items as Obj[] | undefined) ?? [])
        .filter((i) => i.active !== false && i.number)
        .map((i) => ({ label: i.title, numbers: [String(i.number)], icon: emergencyIcon(i) }));
      // The design shows one "Women's Aid" tile with both women's helplines (1091 and 181).
      const items: typeof rows = [];
      for (const r of rows) {
        const same = r.icon === "women" ? items.find((x) => x.icon === "women") : undefined;
        if (same) same.numbers.push(...r.numbers);
        else items.push(r);
      }
      return e && items.length ? { ...d, ...filled({ heading: e.heading }), items } : d;
    }
    default:
      return d;
  }
}

/**
 * "Our Leaders" of the home page (final design: under the stats strip) when Home has no leaders section of its own: the
 * leaders published on the About page (leaders-profile-grid), so they are edited in one place. The title stays the
 * design's "Our Leaders"; the line under it is the heading typed for the section (e.g. "Hon. ministers and officials")
 * instead of the design's fixed line.
 */
export function homeLeadersFromAbout(about: PublicPageDto | null): PublicPageDto["sections"][number] | undefined {
  const leaders = withFallback("about", about).sections.find((s) => s.sectionKey === "leaders");
  if (!leaders) return undefined;
  const design = (FALLBACK_SECTIONS.home ?? []).find((s) => s.sectionKey === "leaders")?.data ?? {};
  const d = leaders.data as Obj;
  // The About block replaced its title with the typed heading (no accent word left): on Home that heading is the subtitle.
  const typedHeading = has(d.heading) && !has(d.headingAccent) ? d.heading : undefined;
  const data = typedHeading ? { ...d, heading: design.heading, headingAccent: design.headingAccent, subheading: typedHeading } : d;
  return { ...leaders, sortOrder: HOME_ORDER.leaders ?? 12, data };
}

export function withFallback(pageKey: PageKey, page: PublicPageDto | null): PublicPageDto {
  if (pageKey === "about" && page) {
    const legacy = new Map(page.sections.filter((s) => ABOUT_LEGACY.has(s.sectionKey)).map((s) => [s.sectionKey, s.data as Obj]));
    if (legacy.size > 0) {
      const rest = { ...page, sections: page.sections.filter((s) => !ABOUT_LEGACY.has(s.sectionKey)) };
      // skipIfPresent on the design blocks names the legacy keys merged here; other keys (e.g. leaders-profile-grid) still apply.
      const designed = (FALLBACK_SECTIONS.about ?? []).map((f) => ({ ...f, skipIfPresent: f.skipIfPresent?.filter((k) => !ABOUT_LEGACY.has(k)), data: mergeAbout(f, legacy) }));
      return withSections(pageKey, rest, designed);
    }
  }
  return withSections(pageKey, page, null);
}

/**
 * Registered section → the design block(s) it takes the place of once it is published (or switched off). Sections
 * whose design block has the same key need no entry.
 */
const REPLACES: Partial<Record<PageKey, Record<string, string[]>>> = {
  projects: {
    "top-stats": ["quick-stats"],
    "village-resolution-tracker": ["progress-tracker"],
    "impact-dashboard": ["impact-grid"],
    "success-stories": ["stories-figma"],
    "development-suggestions": ["cta-banner"],
    "before-after-gallery": ["before-after"],
  },
  schemes: { statistics: ["live-stats"], "quick-actions": ["service-strip"] },
  services: { "service-links": ["rts-grid"], "service-categories": ["action-cards"], "top-stats": ["live-stats"], help: ["help-card"] },
  announcements: {
    "announcement-categories": ["announce-categories"],
    calendar: ["announce-feed"],
    "deadline-cards": ["deadlines-downloads"],
    "download-forms": ["deadlines-downloads"],
    "support-cards": ["service-strip"],
  },
  contact: { "contact-cards": ["contact-cards-figma"] },
  grievance: { "complaint-form": ["grievance-register"], "track-complaint": ["grievance-track"] },
  infrastructure: { "top-stats": ["facility-grid"] },
  about: { "leaders-profile-grid": ["leaders"] },
};

/** Where a section of the editor shows on the public page (its own block, or the design block it is drawn in). */
export function publicAnchor(pageKey: PageKey, sectionKey: string, published = true): string {
  // The banner is the page's hero: its own block once published, the design's hero until then (first one found is framed).
  if (sectionKey === "banner") return "banner,hero,page-hero,about-hero";
  const designBlock = REPLACES[pageKey]?.[sectionKey]?.[0];
  if ((pageKey === "infrastructure" || pageKey === "projects") && sectionKey === "top-stats") return designBlock!;
  // Until the section is published the website still shows the design block it will replace.
  return !published && designBlock ? designBlock : sectionKey;
}

type Published = PublicPageDto["sections"][number];

/** Published "top-stats" of Infrastructure and Key Projects in the shape of the design block of that page. */
function adaptToDesign(pageKey: PageKey, s: Published, design: FallbackSection[]): Published | null {
  // Sections drawn by the design's own block of the page (announcements, services, contact, grievance, …).
  const generic = adaptWithDesign(pageKey, s, design, { samples: designFallbacksOn() });
  if (generic) return generic as Published;
  if (pageKey === "projects" && s.sectionKey === "success-stories") {
    // Typed stories are drawn by the design's quote cards (round photo, quote, name, role).
    const base = design.find((x) => x.sectionKey === "stories-figma");
    const stories = ((s.data.items as Obj[] | undefined) ?? []).filter((i) => has(i.quote) || has(i.title));
    if (!base || stories.length === 0) return null;
    const designItems = (base.data.items as Obj[] | undefined) ?? [];
    const items = stories.map((i) => {
      const name = has(i.personName) ? i.personName : i.title;
      // A story kept under its design name and without an upload keeps the design photo.
      const photoUrl = has(i.imageId) ? undefined : designItems.find((d) => labelOf(d.name) === labelOf(name))?.photoUrl;
      return { quote: has(i.quote) ? i.quote : has(i.description) ? i.description : i.title, name, role: i.personRole, ...(has(i.imageId) ? { photoId: i.imageId } : {}), ...(photoUrl ? { photoUrl } : {}) };
    });
    return { ...s, sectionKey: "stories-figma", sortOrder: base.sortOrder, data: { ...base.data, ...filled({ title: s.data.heading, viewAll: s.data.viewAll }), items } };
  }
  if (pageKey === "projects" && s.sectionKey === "village-resolution-tracker") {
    const base = design.find((x) => x.sectionKey === "progress-tracker");
    const items = ((s.data.items as Obj[] | undefined) ?? []).filter((i) => has(i.title));
    // Only the percent look is the design's; a tracker typed with statuses only keeps its own (status) block.
    if (!base || items.length === 0 || !items.some((i) => typeof i.percent === "number")) return null;
    return { ...s, sectionKey: "progress-tracker", sortOrder: base.sortOrder, data: { ...base.data, ...filled({ title: s.data.heading, subtitle: s.data.subtitle }), items: items.map((i) => ({ label: i.title, percent: typeof i.percent === "number" ? i.percent : 0 })) } };
  }
  if (pageKey === "projects" && s.sectionKey === "impact-dashboard") {
    const base = design.find((x) => x.sectionKey === "impact-grid");
    const items = ((s.data.items as Obj[] | undefined) ?? []).filter((i) => has(i.title));
    if (!base || items.length === 0) return null;
    return { ...s, sectionKey: "impact-grid", sortOrder: base.sortOrder, data: { ...base.data, ...filled({ title: s.data.heading, subtitle: s.data.subtitle }), items: items.map((i) => ({ label: i.title, value: i.value, ...(has(i.unit) ? { unit: (i.unit as { en?: string }).en } : {}) })) } };
  }
  if (s.sectionKey !== "top-stats" || (pageKey !== "infrastructure" && pageKey !== "projects")) return null;
  const target = REPLACES[pageKey]!["top-stats"]![0]!;
  const base = design.find((x) => x.sectionKey === target);
  if (!base) return null;
  const rows = ((s.data.items as Obj[] | undefined) ?? []).filter((i) => i.visible !== false);
  if (rows.length === 0) return null;
  const withUnit = (i: Obj): Obj => {
    const unit = (i.unit ?? {}) as { en?: string; mr?: string };
    const v = String(i.value ?? "");
    // The Marathi page writes the figures in Devanagari digits.
    const dev = (t: string) => t.replace(/d/g, (c) => "०१२३४५६७८९"[Number(c)] ?? c);
    return { en: [v, unit.en].filter(Boolean).join(" "), mr: dev([v, unit.mr || unit.en].filter(Boolean).join(" ")) };
  };
  // A facility keeps the design's wider name box (labelWidth) when its title is still the design's, so a long name does not
  // wrap to a third line and push its figure out of the tile.
  const designTiles = (base.data.items as Obj[] | undefined) ?? [];
  const items =
    pageKey === "infrastructure"
      ? rows.map((i) => {
          const w = designTiles.find((d) => labelOf(d.label) === labelOf(i.title))?.labelWidth;
          return { label: i.title, value: withUnit(i), ...(typeof w === "number" ? { labelWidth: w } : {}) };
        })
      : rows.map((i) => ({ label: i.title, value: i.value, unit: i.unit }));
  return { ...s, sectionKey: target, sortOrder: base.sortOrder, data: { ...base.data, ...filled({ heading: s.data.heading }), items } };
}

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
/** Fields that hold a picture, file or link of an item (imageId, logoIds, iconUrl, iconImage, …). */
// Also `labelWidth` (design pixels of a name box that overflows its tile, e.g. "Drinking Water Supply"): a look setting
// the editor has no field for, so a published list item keeps the design's value.
const MEDIA_KEY = /(Ids?|Url|iconImage|labelWidth)$/;
const itemName = (v: unknown): string => (isObj(v) ? labelOf(v.title ?? v.name ?? v.label ?? v.heading ?? v.skillName ?? v.question) : "");

/**
 * The pictures of the design are files of the website, not uploads, so the editor cannot store them. A published
 * section therefore keeps the design picture wherever its own is empty: for the section itself, and for a list item
 * whose title is still the one of the design (a retitled or new item never gets the picture of another item).
 */
function fillDesignMedia(data: unknown, design: unknown): unknown {
  if (Array.isArray(data) && Array.isArray(design)) {
    const byName = new Map<string, unknown>();
    for (const d of design) if (itemName(d)) byName.set(itemName(d), d);
    return data.map((item) => (itemName(item) && byName.has(itemName(item)) ? fillDesignMedia(item, byName.get(itemName(item))) : item));
  }
  if (isObj(data) && isObj(design)) {
    const out: Obj = { ...data };
    for (const [k, v] of Object.entries(design)) {
      if (MEDIA_KEY.test(k)) {
        if (!has(out[k])) out[k] = v;
      } else if (k in out && (isObj(v) || Array.isArray(v))) out[k] = fillDesignMedia(out[k], v);
    }
    return out;
  }
  return data;
}

/** Home sections that always sit on their design block, whatever else of the page is published. */
const DESIGN_BASE = new Set(["about-cards", "welcome-video", "home-gallery", "whats-new"]);

/**
 * The inner page hero of the design with what the Banner card holds written into it: eyebrow (supporting text), heading,
 * paragraph (description), buttons and picture. The design's own look (sizes, accent colour, picture position) stays. The
 * heading keeps the design's accent split while it is the text the card opened with; a new heading replaces it whole.
 */
function pageHeroFromBanner(design: Obj, b: Obj, ctas: Obj[]): Obj {
  const joined = (loc: "en" | "mr") => [(design.title as Obj | undefined)?.[loc], (design.titleAccent as Obj | undefined)?.[loc]].filter(Boolean).join(" ");
  const heading = (b.heading ?? {}) as Obj;
  const sameHeading = (["en", "mr"] as const).every((l) => !heading[l] || !joined(l) || String(heading[l]).trim() === joined(l).trim());
  const out: Obj = { ...design, designHero: "page-hero" };
  if (has(b.supportingText)) out.eyebrow = b.supportingText;
  if (has(b.description)) out.body = b.description;
  if (has(b.heading) && !sameHeading) {
    out.title = b.heading;
    for (const k of ["titleAccent", "titleParts", "accentBlock"]) delete out[k];
  }
  if (ctas.length) {
    out.actions = ctas;
    delete out.primary;
    delete out.secondary;
  }
  if (has(b.imageId)) out.imageId = b.imageId;
  return out;
}

/** Hero blocks a published, filled-in `banner` takes the place of. */
const HERO_KEYS = new Set(["hero", "page-hero", "about-hero"]);

/**
 * Settings of the design block that are not stored with the section (card style `variant`, `overlap`, background, spacing…):
 * single values the section's own fields do not include. A published section keeps the look of its design block with them.
 */
function designPresentation(pageKey: PageKey, sectionKey: string, design: Obj): Obj {
  const shape = (findSection(pageKey, sectionKey)?.schema as unknown as { shape?: Record<string, unknown> } | undefined)?.shape;
  if (!shape) return {};
  const out: Obj = {};
  for (const [k, v] of Object.entries(design)) {
    // `source` names the records a block is fed by (announcements, projects): that is data, not look.
    if (k in shape || k === "source" || v === null || typeof v === "object") continue;
    if (typeof v === "string" && v.startsWith("/images/")) continue;
    out[k] = v;
  }
  return out;
}

function withSections(pageKey: PageKey, page: PublicPageDto | null, override: FallbackSection[] | null): PublicPageDto {
  const fallbacksOn = designFallbacksOn();
  // With the design fallbacks off every page is in "published" mode: nothing of the placeholder content is shown.
  const cms = !fallbacksOn || hasPublishedCms(pageKey, page?.sections ?? []);
  // Section by section: a published section takes the place of its design block; every block nobody has published
  // yet keeps its design content, so editing one card never empties the rest of the page. In published mode the
  // blocks fed by records (projects, schemes, announcements) stop showing sample rows.
  const design = FALLBACK_SECTIONS[pageKey] ?? [];
  const liveKeys = new Set(LIVE_BLOCKS[pageKey] ?? []);
  const liveExtras = cms ? (LIVE_EXTRAS[pageKey] ?? []) : [];
  const fallbacks = (override ?? (cms ? [...design.filter((s) => !liveKeys.has(s.sectionKey)), ...liveExtras, ...liveBlocks(pageKey)] : design)).filter((s) => pageKey !== "home" || !HOME_HIDDEN.has(s.sectionKey));
  const welcomeData = pageKey === "home" ? (page?.sections.find((s) => s.sectionKey === "welcome")?.data as Obj | undefined) : undefined;
  const published = (page?.sections ?? [])
    .filter((s) => pageKey !== "home" || !HOME_HIDDEN.has(s.sectionKey))
    .map((s) => {
    // The home About block always sits on its design block, also when other sections of the page are published.
    const f = fallbacks.find((x) => x.sectionKey === s.sectionKey) ?? (DESIGN_BASE.has(s.sectionKey) ? (FALLBACK_SECTIONS[pageKey] ?? []).find((x) => x.sectionKey === s.sectionKey) : undefined);
    if (f && s.sectionKey === "about-cards" && welcomeData) {
      // One About block: the older "welcome" section's text and photo are the defaults under the About cards.
      const base = { ...f.data, ...filled({ subheading: welcomeData.body, mainImageId: welcomeData.imageId }) };
      return { ...s, data: fillLabels(s.sectionKey, s.data as Obj, base) };
    }
    return f ? { ...s, data: { ...designPresentation(pageKey, s.sectionKey, f.data), ...(fillDesignMedia(fillLabels(s.sectionKey, s.data as Obj, f.data), f.data) as Obj) } } : s;
  });
  // The published About cards are the About block; the "welcome" section would draw the same block a second time.
  if (pageKey === "home" && welcomeData && published.some((s) => s.sectionKey === "about-cards")) {
    for (let i = published.length - 1; i >= 0; i--) if (published[i]!.sectionKey === "welcome") published.splice(i, 1);
  }
  // The Banner card of the editor is the page's hero. A filled-in banner replaces the hero (it is not added under
  // it); an empty one is skipped so the design's hero stays.
  const bannerAt = published.findIndex((s) => s.sectionKey === "banner");
  if (bannerAt >= 0) {
    const b = published[bannerAt]!.data as Obj;
    const filledBanner = has(b.heading) || has(b.imageId) || has(b.supportingText);
    const drop = filledBanner ? HERO_KEYS : new Set(["banner"]);
    if (filledBanner && !has(b.imageId)) {
      // No banner picture uploaded yet: keep the design's hero photo for the page.
      const designHero = (FALLBACK_SECTIONS[pageKey] ?? []).find((s) => HERO_KEYS.has(s.sectionKey))?.data;
      const fallbackImageUrl = (designHero?.imageUrl as string | undefined) ?? (pageKey === "home" ? "/images/figma/home-hero.png" : undefined);
      if (fallbackImageUrl) published[bannerAt] = { ...published[bannerAt]!, data: { ...b, fallbackImageUrl } };
    }
    // Home: the banner (image on the right, the layout the editor starts with) is drawn by the design's own hero, so the
    // page keeps the Figma look; its texts, buttons and picture come from the banner. Other layouts are the editor's choice.
    if (filledBanner && (b.layout ?? "image-right") === "image-right") {
      const designHero = design.find((s) => HERO_KEYS.has(s.sectionKey));
      const ctas = ((b.ctas as Obj[] | undefined) ?? []).filter((c) => c.href && has(c.label));
      if (pageKey === "home") {
        const designActions = (designHero?.data.actions as Obj[] | undefined) ?? [];
        published[bannerAt] = {
          ...published[bannerAt]!,
          // `description` is the paragraph under the heading: the banner's own, else the design text (the design shows one).
          data: { designHero: "hero", title: b.heading, subtitle: has(b.supportingText) ? b.supportingText : b.description, description: has(b.description) ? b.description : designHero?.data.subtitle, backgroundImageId: b.imageId, actions: ctas.length ? ctas : designActions },
        };
      } else if (designHero) {
        published[bannerAt] = { ...published[bannerAt]!, data: pageHeroFromBanner(designHero.data, b, ctas) };
      }
    }
    for (let i = published.length - 1; i >= 0; i--) if (drop.has(published[i]!.sectionKey)) published.splice(i, 1);
    if (filledBanner) for (let i = fallbacks.length - 1; i >= 0; i--) if (HERO_KEYS.has(fallbacks[i]!.sectionKey)) fallbacks.splice(i, 1);
  }
  // Schemes: the "Category strip" card edits the labels of the scheme levels strip (Central / State / District) and
  // can switch a level off; it is not drawn as a second row under it. Categories are matched to levels by their key.
  if (pageKey === "schemes") {
    const stripAt = published.findIndex((s) => s.sectionKey === "category-strip");
    const levelsAt = fallbacks.findIndex((s) => s.sectionKey === "scheme-levels");
    if (stripAt >= 0 && levelsAt >= 0) {
      const cats = ((published[stripAt]!.data as Obj).items as Obj[] | undefined) ?? [];
      const levels = fallbacks[levelsAt]!;
      const items = ((levels.data.items as Obj[] | undefined) ?? [])
        .map((it) => {
          const hit = cats.find((c) => String(c.key ?? "").trim().toUpperCase() === it.level);
          if (!hit) return it;
          return hit.active === false ? null : { ...it, label: has(hit.label) ? hit.label : it.label, ...(has(hit.iconImageId) ? { iconImageId: hit.iconImageId } : {}) };
        })
        .filter((x): x is Obj => x !== null);
      fallbacks[levelsAt] = { ...levels, data: { ...levels.data, items } };
      published.splice(stripAt, 1);
    }
  }
  // Design blocks that are gone: replaced by a published section with another key, or switched off in the editor
  // ("Show this section" off hides the block, also while it still has its design content).
  const replaces = REPLACES[pageKey] ?? {};
  const hidden = new Set(page?.hiddenSections ?? []);
  const gone = new Set<string>(hidden);
  for (const key of [...published.map((s) => s.sectionKey), ...liveExtras.map((s) => s.sectionKey), ...hidden]) for (const k of replaces[key] ?? []) gone.add(k);
  // Stats typed in the editor are drawn in the design's own block of the page (facility tiles, stats strip).
  for (let i = 0; i < published.length; i++) {
    const adapted = adaptToDesign(pageKey, published[i]!, design);
    if (adapted) published[i] = adapted;
  }
  // Two sections can be drawn by one design block (deadlines + downloads): one block.
  published.splice(0, published.length, ...mergeSameBlock(published));
  const have = new Set(published.map((s) => s.sectionKey));
  // Blocks drawn although nothing is published for them: all design blocks while the fallbacks are on; with them off only
  // the blocks fed by records. The About page (override) is built from its own published sections.
  const liveOnly = new Set<string>([...liveKeys, ...liveExtras.map((s) => s.sectionKey)]);
  const extra = fallbacks
    .filter((s) => (fallbacksOn || override !== null || liveOnly.has(s.sectionKey)) && !have.has(s.sectionKey) && !gone.has(s.sectionKey) && !(s.skipIfPresent ?? []).some((k) => have.has(k)))
    .map((s) => ({ sectionKey: s.sectionKey, sortOrder: s.sortOrder, data: s.data, publishedAt: null }));
  // Inner pages follow the order of the design: a published section sits where its design block was.
  const designOrder = new Map(design.map((s) => [s.sectionKey, s.sortOrder]));
  const order = (s: { sectionKey: string; sortOrder: number }) =>
    pageKey === "home" ? (HOME_ORDER[s.sectionKey] ?? s.sortOrder) : override ? s.sortOrder : (designOrder.get(s.sectionKey) ?? designOrder.get((replaces[s.sectionKey] ?? [])[0] ?? "") ?? s.sortOrder);
  return {
    pageKey,
    seo: page?.seo ?? { titleEn: null, titleMr: null, descriptionEn: null, descriptionMr: null, shareImageId: null },
    sections: [...published, ...extra].map((s) => ({ ...s, sortOrder: order(s) })).sort((a, b) => a.sortOrder - b.sortOrder),
  };
}
