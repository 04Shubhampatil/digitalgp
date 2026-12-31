import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { pair } from "@/i18n/text";
import { localizeUnits } from "@/i18n/units";
import { listPublicSuccessStories } from "@/lib/api/public";
import { detailHref, resolveHref } from "@/lib/href";
import type { SectionProps } from "../index";
import { Band, FilledButton, Icon, TextLink, cardClass, externalProps, list, mediaUrl, plain, readableText, tx, withOpacity, type B } from "./kit";
import { ScrollRow } from "../ScrollRow";
import { StoryDialog } from "./StoryDialog";

// ------------------------------------------------------------------------------------ banner

interface BannerData {
  layout?: "full-background" | "image-right" | "image-left" | "framed-image";
  heading?: B;
  supportingText?: B;
  description?: B;
  ctas?: { label?: B; linkType?: "page" | "external"; href?: string; openInNewTab?: boolean }[];
  imageId?: string;
  /** Set by the page builder: the design photo shown until a banner picture is uploaded. */
  fallbackImageUrl?: string;
  textPosition?: { horizontal?: "left" | "center" | "right"; vertical?: "top" | "middle" | "bottom" };
  overlay?: { enabled?: boolean; colour?: string; intensity?: number; gradient?: "left-right" | "right-left" | "top-bottom" | "none" };
  appearance?: { height?: number; contentWidth?: "small" | "medium" | "large"; cornerRadius?: number; textColour?: string };
}

const WIDTHS = { small: "max-w-md", medium: "max-w-2xl", large: "max-w-4xl" } as const;
const JUSTIFY = { left: "justify-start text-left", center: "justify-center text-center", right: "justify-end text-right" } as const;
const ALIGN = { top: "items-start", middle: "items-center", bottom: "items-end" } as const;
const GRADIENT_DIR = { "left-right": "to right", "right-left": "to left", "top-bottom": "to bottom" } as const;

function Buttons({ d, slug, locale, light }: { d: BannerData; slug: string; locale: SectionProps["locale"]; light?: boolean }) {
  const ctas = list<NonNullable<BannerData["ctas"]>[number]>(d.ctas).filter((c) => c.href && tx(c.label, locale));
  if (ctas.length === 0) return null;
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      {ctas.map((c, i) => {
        const external = c.linkType === "external" || /^https?:\/\//.test(c.href ?? "");
        const cls =
          i === 0
            ? light
              ? "inline-flex rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-[#135130] hover:opacity-90"
              : "inline-flex rounded-full border border-[#135130] bg-[#135130] px-5 py-2.5 text-[13px] font-medium text-white hover:opacity-90"
            : light
              ? "inline-flex rounded-full border border-white px-5 py-2.5 text-[13px] text-white hover:bg-white/10"
              : "inline-flex rounded-full border border-[#135130] px-5 py-2.5 text-[13px] text-[#135130] hover:bg-[#135130]/5";
        return external || c.openInNewTab ? (
          <a key={i} href={resolveHref(c.href!, slug)} {...(c.openInNewTab || external ? externalProps : {})} className={cls}>
            {tx(c.label, locale)}
          </a>
        ) : (
          <Link key={i} href={resolveHref(c.href!, slug)} className={cls}>
            {tx(c.label, locale)}
          </Link>
        );
      })}
    </div>
  );
}

/** Shared page banner (backend `banner`): four layouts, text position, overlay and appearance. */
export function BannerSection({ slug, locale, data }: SectionProps) {
  const d = data as BannerData;
  const layout = d.layout ?? "full-background";
  const image = mediaUrl(slug, d.imageId) || d.fallbackImageUrl;
  const heading = tx(d.heading, locale);
  const supporting = tx(d.supportingText, locale);
  const description = tx(d.description, locale);
  const radius = d.appearance?.cornerRadius ?? 12;
  const height = d.appearance?.height ?? 520;
  const width = WIDTHS[d.appearance?.contentWidth ?? "medium"];
  const text = d.appearance?.textColour;

  const copy = (light: boolean) => (
    <>
      {!light && supporting && <p className="mb-6 text-[20px] leading-7 font-semibold text-[#ea7f14] uppercase">{supporting}</p>}
      {heading && (
        <h1 className="text-[32px] leading-[1.25] font-bold lg:text-[40px]" style={light && text ? { color: text } : undefined}>
          {heading}
        </h1>
      )}
      {light && supporting && (
        <p className="mt-3 text-[18px] leading-7 font-medium" style={text ? { color: text } : undefined}>
          {supporting}
        </p>
      )}
      {description && (
        <p className={`mt-3 text-[15px] leading-[25px] ${light ? "" : "text-[#414141]"}`} style={light && text ? { color: text } : undefined}>
          {description}
        </p>
      )}
      <Buttons d={d} slug={slug} locale={locale} light={light} />
    </>
  );

  if (layout === "full-background") {
    const o = d.overlay;
    const overlayBg = o?.enabled
      ? o.gradient && o.gradient !== "none"
        ? `linear-gradient(${GRADIENT_DIR[o.gradient]}, ${withOpacity(o.colour ?? "#000000", o.intensity ?? 40)}, transparent)`
        : withOpacity(o.colour ?? "#000000", o.intensity ?? 40)
      : undefined;
    const pos = d.textPosition;
    return (
      <section className="relative overflow-hidden bg-[#135130]" style={{ minHeight: height }}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- website media served by the backend
          <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        {overlayBg && <div aria-hidden className="absolute inset-0" style={{ background: overlayBg }} />}
        <div className={`relative mx-auto flex max-w-[1440px] px-4 py-12 sm:px-8 lg:px-[60px] ${JUSTIFY[pos?.horizontal ?? "left"]} ${ALIGN[pos?.vertical ?? "middle"]}`} style={{ minHeight: height }}>
          <div className={`${width} ${text ? "" : "text-white"}`}>{copy(true)}</div>
        </div>
      </section>
    );
  }

  if (image && layout !== "framed-image") {
    // Image right / left: as the design's hero, the picture fills its side at the banner height and runs to the
    // edge of the page; the text column is centred beside it.
    const left = layout === "image-left";
    const uploaded = !!mediaUrl(slug, d.imageId);
    const side = (
      <div className={`relative h-[300px] sm:h-[420px] lg:h-[var(--bh)] ${left ? "sm:-ml-8 lg:-ml-[62px]" : "sm:-mr-8 lg:-mr-[62px]"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- website media served by the backend / static design asset */}
        <img src={image} alt="" className={`absolute inset-0 size-full object-cover ${left ? "object-left" : "object-right"}`} style={uploaded && d.appearance?.cornerRadius ? { borderRadius: radius } : undefined} />
      </div>
    );
    return (
      <section className="overflow-hidden bg-cream" style={{ "--bh": `${height}px` } as React.CSSProperties}>
        <div className={`mx-auto grid max-w-[1440px] items-center gap-8 px-4 sm:px-8 lg:gap-0 lg:px-[62px] ${left ? "lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"}`}>
          {left && side}
          <div className={`py-10 lg:py-0 ${left ? "lg:pl-10" : "lg:pr-10"} ${width}`}>{copy(false)}</div>
          {!left && side}
        </div>
      </section>
    );
  }

  const imageEl = image ? (
    // eslint-disable-next-line @next/next/no-img-element -- website media served by the backend
    <img src={image} alt="" className={`w-full object-cover ${layout === "framed-image" ? "border-8 border-white shadow-lg" : ""}`} style={{ borderRadius: radius, maxHeight: height }} />
  ) : null;
  return (
    <section className="overflow-hidden bg-cream">
      <div className={`mx-auto grid max-w-[1440px] items-center gap-8 px-4 py-10 sm:px-8 lg:px-[62px] ${image ? "lg:grid-cols-2" : ""}`} style={{ minHeight: Math.min(height, 520) }}>
        {layout === "image-left" && imageEl}
        <div className={width}>{copy(false)}</div>
        {layout !== "image-left" && imageEl}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------ top stats

interface StatItem {
  icon?: string;
  title?: B;
  value?: string;
  unit?: B;
  description?: B;
  background?: string;
  visible?: boolean;
  /** Design picture for the icon (placeholder content); backend items use `icon`. */
  iconUrl?: string;
}

/** Icon circle colours of the one-card stats row (Figma Schemes: blue, green, orange, green). */
const CARD_TINTS = [
  { bg: "#e8f1fd", fg: "#1a62e0" },
  { bg: "#e9f4e9", fg: "#135130" },
  { bg: "#fdebe3", fg: "#e2502b" },
  { bg: "#e9f4e9", fg: "#135130" },
];

/** Icon circle colours of the overlapping summary strip (Figma Finance: green, blue, orange, purple). */
const STRIP_TINTS = [
  { bg: "#e9f4e9", fg: "#135130" },
  { bg: "#e5effd", fg: "#1a62e0" },
  { bg: "#fdeee3", fg: "#f5871f" },
  { bg: "#efe8fb", fg: "#7c3aed" },
];

/** `top-stats` / `green-scoreboard`: statistic cards (icon, value + unit, title, description). */
export function TopStatsSection({ locale, data }: SectionProps) {
  const d = data as { items?: unknown; heading?: B; subheading?: B; variant?: "tiles" | "strip" | "card" | "band"; overlap?: boolean };
  const items = list<StatItem>(d.items).filter((i) => i.visible !== false);
  if (items.length === 0) return null;
  if (d.variant === "band") {
    // Figma Services figures: one tinted band (1320×154, 10px radius), four stats with a 65px icon, 20px value, 14px label, and 104px dividers.
    return (
      <section className="bg-cream pb-8 lg:pb-10">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-[60px]">
          <ul className="grid gap-y-6 rounded-[10px] bg-[#135130]/5 px-4 py-6 sm:grid-cols-2 lg:min-h-[154px] lg:grid-cols-4 lg:px-0 lg:py-[29px]">
            {items.map((s, i) => (
              <li key={i} className="relative flex items-start gap-5 px-4 lg:pl-[47px]">
                {s.iconUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static design asset
                  <img src={s.iconUrl} alt="" width={65} height={65} className="mt-[15px] size-[65px] shrink-0" />
                ) : (
                  <span aria-hidden className="mt-[15px] flex size-[65px] shrink-0 items-center justify-center rounded-full bg-[#1b5e3b] text-white">
                    <Icon name={s.icon} className="size-7" />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block text-[20px] leading-[30px] font-semibold whitespace-nowrap text-black">
                    {localizeUnits(s.value, locale)}
                    {tx(s.unit, locale) && <span className="ml-1 text-[13px] font-medium text-[#414141]">{tx(s.unit, locale)}</span>}
                  </span>
                  <span className="mt-[5px] block max-w-[144px] text-[14px] leading-6 text-black">{tx(s.title, locale)}</span>
                  {tx(s.description, locale) && <span className="block text-[12px] text-[#414141]">{tx(s.description, locale)}</span>}
                </span>
                {i < items.length - 1 && <span aria-hidden className="absolute top-[-4px] right-0 hidden h-[104px] w-px bg-black/20 lg:block" />}
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }
  if (d.variant === "card") {
    // Figma Schemes totals: one white card (1319×136, 10px radius), four cells with a 92×88 picture, bold title, 24px value, caption.
    return (
      <Band tone="cream" heading={tx(d.heading, locale) || undefined} subheading={tx(d.subheading, locale) || undefined} pad="pt-0 pb-10 lg:pb-[72px]">
        <ul className="grid rounded-[10px] border border-[#414141]/20 bg-white py-6 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((s, i) => {
            const tint = CARD_TINTS[i % CARD_TINTS.length]!;
            return (
              <li key={i} className="flex min-w-0 items-center gap-4 px-4 py-2 lg:py-0 lg:pl-[27px]">
                {s.iconUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- static design asset
                  <img src={s.iconUrl} alt="" width={92} height={88} className="h-[88px] w-[92px] shrink-0" />
                ) : (
                  <span aria-hidden className="flex size-[64px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: tint.bg, color: tint.fg }}>
                    <Icon name={s.icon} className="size-7" />
                  </span>
                )}
                <span className="flex min-w-0 flex-col gap-2 leading-6">
                  <span className="truncate text-[14px] font-bold text-black">{tx(s.title, locale)}</span>
                  <span className="truncate text-[24px] font-bold text-black">
                    {localizeUnits(s.value, locale)}
                    {tx(s.unit, locale) && <span className="ml-1 text-[14px] font-medium text-[#414141]">{tx(s.unit, locale)}</span>}
                  </span>
                  {tx(s.description, locale) && <span className="truncate text-[14px] text-[#414141]">{tx(s.description, locale)}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </Band>
    );
  }
  const strip = d.variant === "strip";
  if (strip && d.overlap) {
    // Figma Finance summary: a compact white strip centred under the hero and overlapping its bottom edge;
    // tinted icon circle, uppercase label, green value and the change line ("↑ 5.2%  vs LM"), with dividers.
    return (
      <section className="relative z-10 flow-root bg-cream px-4 sm:px-8 lg:px-[60px]">
        <ul className="relative -top-8 mx-auto -mb-8 grid max-w-[805px] divide-black/10 rounded-[11px] border border-black/10 bg-white py-[18px] shadow-[0_0_14px_rgba(0,0,0,0.12)] sm:grid-cols-2 md:grid-cols-4 lg:-top-[45px] lg:-mb-[45px] lg:flex lg:h-[133px] lg:py-0">
          {items.map((s, i) => {
            const tint = STRIP_TINTS[i % STRIP_TINTS.length]!;
            const change = tx(s.description, locale);
            const up = change.match(/^\s*([↑↓])\s*(\S+)\s*(.*)$/);
            return (
              // Figma 375:12126 strip: 805x133, 60px icon circle, 13px label, 25px bold value, 14px change line; items size to
              // their content and are parted by 84px dividers.
              <li key={i} className="relative flex min-w-0 items-start gap-[14px] px-4 py-3 lg:flex-auto lg:px-[16px] lg:pt-[27px] lg:pb-0">
                {i > 0 && <span aria-hidden className="absolute top-6 left-0 hidden h-[84px] w-px bg-[#dcdcdc] lg:block" />}
                <span aria-hidden className="flex size-[60px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: tint.bg, color: tint.fg }}>
                  <Icon name={s.icon} className="size-[30px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] leading-[18px] whitespace-nowrap text-[#1a1a1a] uppercase">{tx(s.title, locale)}</span>
                  <span className="mt-[3px] block text-[22.5px] leading-[34px] font-bold whitespace-nowrap text-[#0f5a2e]">
                    {localizeUnits(s.value, locale)}
                    {tx(s.unit, locale) && <span className="ml-1 text-[12px] font-medium text-[#414141]">{tx(s.unit, locale)}</span>}
                  </span>
                  {change && (
                    <span className={`mt-[6px] block text-[14px] leading-5 text-[#333] ${locale === "mr" ? "" : "lg:whitespace-nowrap"}`}>
                      {up ? (
                        <>
                          <span className={`font-bold ${up[1] === "↓" ? "text-[#dc2626]" : "text-[#16a34a]"}`}>{up[1]}</span> {up[2]}
                          <span className="ml-3 text-[#777]">{up[3]}</span>
                        </>
                      ) : (
                        change
                      )}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }
  return (
    <Band tone="cream" heading={tx(d.heading, locale) || undefined} subheading={tx(d.subheading, locale) || undefined}>
      <ul className={strip ? "grid divide-black/10 overflow-hidden rounded-[10px] bg-white shadow-[0_0_10px_rgba(0,0,0,0.08)] sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] lg:divide-x" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]"}>
        {items.map((s, i) => {
          const fg = readableText(s.background);
          if (strip) {
            return (
              <li key={i} className="flex items-center gap-3 px-4 py-3" style={s.background ? { backgroundColor: s.background, color: fg } : undefined}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#135130]/10 text-[#135130]">
                  <Icon name={s.icon} className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[18px] leading-6 font-semibold text-[#135130]">
                    {localizeUnits(s.value, locale)}
                    {tx(s.unit, locale) && <span className="ml-1 text-[12px] font-medium text-[#414141]">{tx(s.unit, locale)}</span>}
                  </span>
                  <span className="block text-[12px] font-medium text-black">{tx(s.title, locale)}</span>
                  {tx(s.description, locale) && <span className="block text-[11px] text-[#414141]">{tx(s.description, locale)}</span>}
                </span>
              </li>
            );
          }
          return (
            <li key={i} className={`${cardClass} flex flex-col items-center text-center`} style={s.background ? { backgroundColor: s.background, color: fg } : undefined}>
              <span className={`flex size-12 shrink-0 items-center justify-center rounded-full ${fg ? "bg-current/10" : "bg-[#135130]/10 text-[#135130]"}`}>
                <Icon name={s.icon} />
              </span>
              <p className={`mt-3 text-[24px] leading-8 font-semibold ${fg ? "" : "text-[#135130]"}`}>
                {localizeUnits(s.value, locale)}
                {tx(s.unit, locale) && <span className={`ml-1 text-[13px] font-medium ${fg ? "opacity-80" : "text-[#414141]"}`}>{tx(s.unit, locale)}</span>}
              </p>
              <p className={`text-[14px] font-semibold ${fg ? "" : "text-black"}`}>{tx(s.title, locale)}</p>
              {tx(s.description, locale) && <p className={`text-[12px] ${fg ? "opacity-80" : "text-[#414141]"}`}>{tx(s.description, locale)}</p>}
            </li>
          );
        })}
      </ul>
    </Band>
  );
}

// ------------------------------------------------------------------------------------ support / icon cards

interface SupportItem {
  icon?: string;
  title?: B;
  description?: B;
  contactOrAction?: string;
  visible?: boolean;
}

/** Desktop column count that fills the row: one to six cards sit side by side, more wrap. */
const SUPPORT_COLS = ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3", "lg:grid-cols-4", "lg:grid-cols-5", "lg:grid-cols-6"];

function SupportCards({ locale, data, heading, figureFirst }: { locale: SectionProps["locale"]; data: Record<string, unknown>; heading?: string; figureFirst?: boolean }) {
  const items = list<SupportItem>(data.items).filter((i) => i.visible !== false);
  if (items.length === 0) return null;
  return (
    <Band heading={heading}>
      <ul className={`grid gap-4 sm:grid-cols-2 ${SUPPORT_COLS[Math.min(items.length, 6)]}`}>
        {items.map((c, i) => (
          <li key={i} className={`${cardClass} flex flex-col items-center text-center`}>
            <span className="flex size-12 items-center justify-center rounded-full bg-[#135130]/10 text-[#135130]">
              <Icon name={c.icon} />
            </span>
            {figureFirst && c.contactOrAction && <p className="mt-3 text-[30px] leading-9 font-bold text-black">{plain(c.contactOrAction, locale)}</p>}
            <p className={`${figureFirst && c.contactOrAction ? "mt-1" : "mt-3"} text-[14px] font-semibold text-black`}>{tx(c.title, locale)}</p>
            {tx(c.description, locale) && <p className="mt-1 text-[12px] text-[#414141]">{tx(c.description, locale)}</p>}
            {!figureFirst && c.contactOrAction && <p className="mt-2 text-[13px] font-medium text-[#135130]">{plain(c.contactOrAction, locale)}</p>}
          </li>
        ))}
      </ul>
    </Band>
  );
}

/** `support-cards`: help / contact cards (Grievance, Employment, Education, Announcements). */
export function SupportCardsSection({ slug, locale, data, siblings }: SectionProps) {
  // The Grievance page uses the "contact" look (Figma 375:11347). The backend schema has no variant
  // field, so a page with a complaint form or tracker gets it too; other pages keep the default cards.
  const contact = data.variant === "contact" || ["grievance-register", "grievance-track", "complaint-form", "track-complaint"].some((k) => siblings?.[k]);
  if (contact) return <ContactSupportCards slug={slug} locale={locale} data={data} />;
  return <SupportCards locale={locale} data={data} />;
}

/** Where a contact card leads: its own link, else a phone / WhatsApp link derived from the shown number. */
function supportHref(c: SupportItem & { link?: string }, slug: string, locale: SectionProps["locale"]): { href: string; external: boolean } | null {
  if (c.link) return { href: resolveHref(c.link, slug), external: /^https?:\/\//.test(c.link) };
  const digits = plain(c.contactOrAction, locale).replace(/[^\d+]/g, "");
  const icon = (c.icon ?? "").toLowerCase();
  if (digits.replace("+", "").length < 6) return null;
  if (icon === "whatsapp") return { href: `https://wa.me/${digits.replace("+", "")}`, external: true };
  if (["headset", "helpline", "phone", "call"].includes(icon)) return { href: `tel:${digits}`, external: false };
  return null;
}

/** Grievance help cards: 60px outline icon, green title, bold green value, caption; the whole card is the link. */
function ContactSupportCards({ slug, locale, data }: { slug: string; locale: SectionProps["locale"]; data: Record<string, unknown> }) {
  const items = list<SupportItem & { link?: string }>(data.items).filter((i) => i.visible !== false);
  if (items.length === 0) return null;
  return (
    // Figma 375:11347: cards 227px, 88px under the complaint form and 39px above the next heading.
    <section className="bg-cream py-8 lg:pt-[52px] lg:pb-2">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-[60px]">
        <ul className={`grid gap-[10px] sm:grid-cols-2 ${SUPPORT_COLS[Math.min(items.length, 6)]}`}>
          {items.map((c, i) => {
            const link = supportHref(c, slug, locale);
            const body = (
              <>
                <Icon name={c.icon} className="size-[60px] text-[#135130] [stroke-width:1.5]" />
                <span className="mt-4 text-[16px] leading-6 font-semibold text-[#135130]">{tx(c.title, locale)}</span>
                {c.contactOrAction && <span className="mt-2 text-[20px] leading-7 font-bold text-[#135130]">{plain(c.contactOrAction, locale)}</span>}
                {tx(c.description, locale) && <span className="mt-2 text-[15px] text-[#414141]">{tx(c.description, locale)}</span>}
              </>
            );
            const cls = "flex h-full min-h-[227px] flex-col items-center justify-center rounded-[10px] bg-white px-4 py-6 text-center lg:px-2 shadow-[0_0_10px_rgba(0,0,0,0.12)]";
            return (
              <li key={i}>
                {link ? (
                  link.external ? (
                    <a href={link.href} {...externalProps} className={`${cls} hover:shadow-md`}>
                      {body}
                    </a>
                  ) : link.href.startsWith("/") ? (
                    <Link href={link.href} className={`${cls} hover:shadow-md`}>
                      {body}
                    </Link>
                  ) : (
                    <a href={link.href} className={`${cls} hover:shadow-md`}>
                      {body}
                    </a>
                  )
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// `local-opportunities`, `assistance-items`, `training-programs` and `scheme-cards` (Employment / Education
// layouts) live in ./village.tsx.

// ------------------------------------------------------------------------------------ stories & programs

interface StoryItem {
  imageId?: string;
  title?: B;
  description?: B;
  buttonText?: B;
  buttonLink?: string;
  order?: number;
  /** Quote layout (Figma Schemes): who said it, their ward and the scheme. Placeholder content only for now. */
  name?: B;
  ward?: B;
  tag?: B;
  /** Backend item fields: the person quoted, their words, and a SuccessStory record to open ("Read Story"). */
  personName?: B;
  personRole?: B;
  quote?: B;
  storyId?: string;
}

const byOrder = <T extends { order?: number }>(a: T, b: T) => (a.order ?? 0) - (b.order ?? 0);

/**
 * Stories for a `success-stories` block: the published SuccessStory records of the page
 * (GET /public/:slug/success-stories?page=<pageKey>) when there are any, else the section's own items (an item with
 * a `storyId` opens that story's page). Shared by the backend section and the Key Projects placeholder.
 */
export async function successStoryItems(slug: string, locale: SectionProps["locale"], pageKey: string | undefined, sectionItems: unknown): Promise<StoryItem[]> {
  const td = await getTranslations("public.detail");
  const read = { en: td("readStory"), mr: td("readStory") };
  const live = pageKey ? await listPublicSuccessStories(slug, { page: pageKey, limit: 12 }).catch(() => null) : null;
  if (live && live.data.length > 0) {
    return live.data.map((x, i) => {
      const quote = pair(x.quoteEn, x.quoteMr);
      return {
        imageId: x.photoId ?? undefined,
        title: pair(x.titleEn, x.titleMr),
        description: tx(quote, locale) ? { en: `“${tx(quote, "en")}”`, mr: `“${tx(quote, "mr")}”` } : pair(x.summaryEn, x.summaryMr),
        quote,
        name: x.personName ? { en: x.personName, mr: x.personName } : undefined,
        ward: x.location ? { en: x.location, mr: x.location } : undefined,
        tag: pair(x.personRoleEn, x.personRoleMr),
        buttonText: read,
        buttonLink: detailHref(slug, "success-stories", x.id),
        order: i,
      };
    });
  }
  return list<StoryItem>(sectionItems)
    .sort(byOrder)
    .map((it) => ({
      ...it,
      name: it.name ?? it.personName,
      ward: it.ward ?? it.personRole,
      buttonText: it.buttonText ?? (it.storyId ? read : undefined),
      buttonLink: it.buttonLink ?? (it.storyId ? detailHref(slug, "success-stories", it.storyId) : undefined),
    }));
}

/** Opt-in card layouts of `success-stories` (data `variant`), measured on the Figma frames at 1440px. */
const STORY_VARIANTS: Record<string, { tone?: "white" | "cream"; pad: string; headGap: string; imageH: number; body: string; title?: string; desc: string; link: string; viewAllGap: string }> = {
  // Our Village: 315×283 cards, 145px photo.
  village: {
    pad: "py-8 lg:pt-[37px] lg:pb-[29px]",
    headGap: "mb-6 lg:mb-[13px]",
    imageH: 145,
    // Two lines of text (Figma card = 283px); a longer story is cut with "…" and read in full behind "Read Story".
    body: "px-3.5 pt-3 pb-[18px]",
    desc: "mt-1 line-clamp-2 text-[13px] leading-[22px] text-[#414141]",
    link: "pt-2.5",
    viewAllGap: "mt-8 lg:mt-[37px]",
  },
  // Employment: 310×344 cards, 168px photo, three-line text.
  employment: {
    tone: "white",
    pad: "py-8 lg:pt-[35px] lg:pb-[29px]",
    headGap: "mb-6 lg:mb-1",
    imageH: 168,
    body: "px-4 pt-[18px] pb-5",
    title: "text-[15.5px] leading-[22px]",
    desc: "mt-2.5 text-[14.5px] leading-6 text-[#555]",
    link: "pt-4",
    viewAllGap: "mt-6 lg:mt-[11px]",
  },
  // Education: tall 315×439 cards, 186px photo, airy three-line text.
  education: {
    pad: "py-8 lg:pt-[50px] lg:pb-[27px]",
    headGap: "mb-6 lg:mb-[39px]",
    imageH: 186,
    body: "px-4 pt-4 pb-6 sm:pt-[22px] sm:pb-[45px]",
    title: "text-[16.5px] leading-6",
    desc: "mt-2 text-[14px] leading-6 text-[#414141] sm:mt-4 sm:leading-8",
    link: "pt-3 sm:pt-6",
    viewAllGap: "mt-6 lg:mt-[26px]",
  },
};

/** `success-stories`: story cards with photo, text and an optional button. */
export async function CmsSuccessStoriesSection({ slug, locale, data, pageKey }: SectionProps) {
  const t = await getTranslations("public.cms");
  const d = data as { items?: unknown; layout?: "cards" | "quote"; variant?: string; heading?: B; subheading?: B; viewAll?: { label?: B; href?: string } };
  const items = await successStoryItems(slug, locale, pageKey, d.items);
  if (items.length === 0) return null;
  if (d.layout === "quote") {
    // Figma Schemes "Success Stories": 315×280 cards (4 per row), 116×250 portrait on the left, quote mark, quote, story,
    // name, ward and scheme chip. A story with a page opens it from anywhere on the card; more than four scroll with arrows.
    const tn = await getTranslations("public");
    return (
      <section className="bg-white pt-[13px] pb-8 lg:pb-[64px]">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-[60px]">
          <h2 className="text-center text-[30px] leading-[45px] font-semibold text-black">{tx(d.heading, locale) || t("successStories")}</h2>
          {tx(d.subheading, locale) && <p className="text-center text-[20px] leading-[30px] text-black">{tx(d.subheading, locale)}</p>}
          <div className="mt-9">
            <ScrollRow count={items.length} perView={4} prevLabel={tn("scrollPrev")} nextLabel={tn("scrollNext")} className="flex gap-5 py-px">
              {items.map((s, i) => {
                const img = mediaUrl(slug, s.imageId);
                const link = s.buttonLink ? resolveHref(s.buttonLink, slug) : undefined;
                const title = (
                  <p className="min-h-12 text-[12px] leading-6 font-semibold text-[#135130]">
                    {link ? (
                      <Link href={link} className="after:absolute after:inset-0 after:content-['']" {...(link.startsWith("http") ? externalProps : {})}>
                        {tx(s.title, locale)}
                      </Link>
                    ) : (
                      tx(s.title, locale)
                    )}
                  </p>
                );
                return (
                  <li key={i} className="relative flex h-[280px] w-[315px] shrink-0 gap-[18px] rounded-[10px] border border-[#414141]/20 bg-white p-[13px]">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element -- website media served by the backend
                      <img src={img} alt="" loading="lazy" className="h-[250px] w-[116px] shrink-0 rounded-[4px] object-cover" />
                    ) : (
                      <span aria-hidden className="h-[250px] w-[116px] shrink-0 rounded-[4px] bg-[#e9f4e9]" />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col pt-[17px]">
                      <span aria-hidden className="h-[22px] font-serif text-[64px] leading-[56px] font-bold text-[#135130]">&ldquo;</span>
                      <div className="mt-[3px]">{title}</div>
                      {tx(s.description, locale) && <p className="mt-[6px] line-clamp-4 text-[10px] leading-5 text-[#414141]">{tx(s.description, locale)}</p>}
                      <div className="mt-auto">
                        {tx(s.name, locale) && <p className="truncate text-[10px] leading-6 font-medium text-[#0866ff]">{tx(s.name, locale)}</p>}
                        {tx(s.ward, locale) && <p className="truncate text-[10px] leading-5 font-medium text-[#414141]">{tx(s.ward, locale)}</p>}
                        {tx(s.tag, locale) && <span className="mt-2 inline-flex h-[26px] max-w-full items-center truncate rounded-full bg-[#138808]/5 px-2.5 text-[10px] leading-5 font-medium text-[#138808]">{tx(s.tag, locale)}</span>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ScrollRow>
          </div>
        </div>
      </section>
    );
  }
  const v = d.variant ? STORY_VARIANTS[d.variant] : undefined;
  if (v) {
    const tc = await getTranslations("common");
    // Opt-in (Our Village / Employment / Education): card sizes and spacing measured on each Figma frame. A story
    // without a story page (placeholder content) opens in a dialog instead of linking back to this block.
    return (
      <Band heading={tx(d.heading, locale) || t("successStories")} subheading={tx(d.subheading, locale) || undefined} tone={v.tone ?? "cream"} pad={v.pad} headGap={v.headGap}>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((s, i) => {
            const img = mediaUrl(slug, s.imageId);
            const label = tx(s.buttonText, locale);
            return (
              <li key={i} className="flex flex-col overflow-hidden rounded-[10px] border border-black/10 bg-white shadow-[0_0_10px_rgba(0,0,0,0.06)]">
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element -- website media served by the backend
                  <img src={img} alt="" loading="lazy" className="h-[calc(var(--ih)*0.75)] w-full object-cover sm:h-[var(--ih)]" style={{ "--ih": `${v.imageH}px` } as React.CSSProperties} />
                )}
                <div className={`flex flex-1 flex-col ${v.body}`}>
                  <p className={`font-semibold text-black ${v.title ?? "text-[16px] leading-6"}`}>{tx(s.title, locale)}</p>
                  {tx(s.description, locale) && <p className={v.desc}>{tx(s.description, locale)}</p>}
                  {label && (
                    <div className={`mt-auto ${v.link}`}>
                      {s.buttonLink ? (
                        <TextLink href={resolveHref(s.buttonLink, slug)} external={/^https?:\/\//.test(s.buttonLink)}>
                          {label}
                        </TextLink>
                      ) : (
                        <StoryDialog
                          label={label}
                          title={tx(s.title, locale)}
                          text={tx(s.description, locale)}
                          image={img}
                          closeLabel={tc("close")}
                          className="inline-flex cursor-pointer items-center gap-2 text-[14px] font-semibold text-[#135130] hover:underline"
                        >
                          <ArrowRight className="size-4" aria-hidden />
                        </StoryDialog>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {d.viewAll?.href && tx(d.viewAll.label, locale) && (
          <div className={`flex justify-center ${v.viewAllGap}`}>
            {/* "list:success-stories" is the website's list of every success story (/<slug>/success-stories). */}
            <FilledButton href={d.viewAll.href === "list:success-stories" ? `/${slug}/success-stories` : resolveHref(d.viewAll.href, slug)} external={/^https?:\/\//.test(d.viewAll.href)}>
              {tx(d.viewAll.label, locale)}
            </FilledButton>
          </div>
        )}
      </Band>
    );
  }
  return (
    // Figma Our Village / Employment / Education: photo cards with a green "Read Story →" text link and a "View All" pill.
    <Band heading={tx(d.heading, locale) || t("successStories")} subheading={tx(d.subheading, locale) || undefined} tone="cream">
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((s, i) => {
          const img = mediaUrl(slug, s.imageId);
          return (
            <li key={i} className="flex flex-col overflow-hidden rounded-[10px] border border-black/15 bg-white shadow-[0_0_10px_rgba(0,0,0,0.06)]">
              {img && (
                // eslint-disable-next-line @next/next/no-img-element -- website media served by the backend
                <img src={img} alt="" loading="lazy" className="h-[185px] w-full object-cover" />
              )}
              <div className="flex flex-1 flex-col px-5 pt-5 pb-6">
                <p className="text-[16px] leading-6 font-semibold text-black">{tx(s.title, locale)}</p>
                {tx(s.description, locale) && <p className="mt-2 text-[14px] leading-[25px] text-[#414141]">{tx(s.description, locale)}</p>}
                {s.buttonLink && tx(s.buttonText, locale) && (
                  <div className="mt-auto pt-4">
                    <TextLink href={resolveHref(s.buttonLink, slug)} external={/^https?:\/\//.test(s.buttonLink)}>
                      {tx(s.buttonText, locale)}
                    </TextLink>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {d.viewAll?.href && tx(d.viewAll.label, locale) && (
        <div className="mt-8 flex justify-center">
          <FilledButton href={resolveHref(d.viewAll.href, slug)} external={/^https?:\/\//.test(d.viewAll.href)}>
            {tx(d.viewAll.label, locale)}
          </FilledButton>
        </div>
      )}
    </Band>
  );
}
