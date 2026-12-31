import type { Metadata } from "next";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { UiLocale } from "@/i18n/config";
import { localName } from "@/i18n/text";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { isPageKey } from "@/config/pages";
import { pageHref } from "@/config/public-nav";
import { SECTION_EDITORS, editorSpec } from "@/config/section-editors";
import { PageSettingsForm } from "@/components/admin/editor/PageSettingsForm";
import { SectionEditor } from "@/components/admin/editor/SectionEditor";
import { AnnouncementsManager } from "@/components/admin/websites/AnnouncementsManager";
import { ContactManager } from "@/components/admin/websites/ContactManager";
import { GalleryManager } from "@/components/admin/websites/GalleryManager";
import { ProjectsManager } from "@/components/admin/websites/ProjectsManager";
import { SchemesManager } from "@/components/admin/websites/SchemesManager";
import { PageEditorHeader } from "@/components/admin/editor/PageEditorHeader";
import { content, tenants } from "@/lib/api/admin";
import { publicAnchor } from "@/content/fallback";
import { designContact, localizeDesign } from "@/content/design-names";
import { bannerPreviewImage, bannerSeed, designSeed, sectionSeed } from "@/lib/banner-seed";
import { isEditorCard } from "@/lib/editor-sections";
import { isApiError } from "@/lib/api/client";
import { cookieHeader } from "@/lib/api/server";
import { getCurrentUser, hasCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Page editor" };

/** Home editor order and side-by-side pairs, as in the design. Sections not listed follow in their usual order. */
const HOME_BLOCKS: string[][] = [["banner"], ["quick-stats"], ["about-cards"], ["monthly-metrics"], ["ward-details"], ["whats-new"], ["achievements"], ["weather", "sarpanch-message"], ["notice-categories"], ["notices"]];

/**
 * "View on website": where a section shows on the public page when that is not a block with the section's own key
 * (the About page draws its published sections inside the design's blocks).
 */
const PUBLIC_ANCHOR: Record<string, string> = {
  overview: "about-hero",
  history: "about-history",
  members: "about-structure",
  office: "about-structure",
  "vision-mission": "about-vision",
  "roles-cards": "about-roles",
  "emergency-services": "about-emergency",
  // Schemes: the category strip edits the scheme levels strip.
  "category-strip": "scheme-levels",
  // Home: the About block is drawn as the "welcome" block until it is published; the notice tabs are part of "notices".
  "about-cards": "about-cards,welcome",
  "notice-categories": "notices",
  // About: the design's leaders block.
  "leaders-profile-grid": "leaders-profile-grid,leaders",
};

function editorBlocks<T extends { sectionKey: string }>(pageKey: string, sections: T[]): T[][] {
  if (pageKey !== "home") return sections.map((s) => [s]);
  const byKey = new Map(sections.map((s) => [s.sectionKey, s]));
  const used = new Set<string>();
  const out: T[][] = [];
  for (const keys of HOME_BLOCKS) {
    const block = keys.map((k) => byKey.get(k)).filter((s): s is T => !!s);
    block.forEach((s) => used.add(s.sectionKey));
    if (block.length) out.push(block);
  }
  for (const s of sections) if (!used.has(s.sectionKey)) out.push([s]);
  return out;
}

/**
 * Per-page CMS editor (Figma "1. Home Admin" … "15. Contact"): one collapsible card per
 * registered section, each with its own draft / review / publish lifecycle.
 */
export default async function PageEditor({ params, searchParams }: { params: Promise<{ tenantId: string; pageKey: string }>; searchParams: Promise<{ stage?: string; level?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [{ tenantId, pageKey }, { stage, level }, t, ta, cookie] = await Promise.all([params, searchParams, getTranslations("editor"), getTranslations("admin"), cookieHeader()]);
  if (!isPageKey(pageKey)) notFound();

  let tenant;
  let page;
  try {
    [tenant, page] = await Promise.all([tenants.get(tenantId, { cookie }), content.getPage(tenantId, pageKey, { cookie })]);
  } catch (err) {
    if (isApiError(err, "NOT_FOUND")) notFound();
    throw err;
  }

  const locale = await getLocale();
  const anyPublished = page.sections.some((s) => s.published);
  const edited = page.sections.flatMap((s) => [s.draft?.updatedAt, s.published?.updatedAt]).filter((x): x is string => !!x).sort().pop() ?? page.updatedAt;
  const minutes = Math.round((new Date().getTime() - new Date(edited).getTime()) / 60000);
  const lastEdited = new Intl.RelativeTimeFormat(locale === "mr" ? "mr-IN" : "en-IN", { numeric: "auto" }).format(
    minutes < 60 ? -minutes : minutes < 1440 ? -Math.round(minutes / 60) : -Math.round(minutes / 1440),
    minutes < 60 ? "minute" : minutes < 1440 ? "hour" : "day",
  );
  const specs = SECTION_EDITORS[pageKey] ?? [];
  const ordered = page.sections.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const unknown = ordered.filter((s) => !editorSpec(pageKey, s.sectionKey));

  // The Banner card is the page's hero: until it is saved it shows the hero the website has today, and the older
  // Home "hero" card is hidden so there is one place to edit it.
  const hasBanner = ordered.some((s) => s.sectionKey === "banner");
  // The hero the website shows: Home "hero", About "overview" (both are replaced by the Banner card once it is saved).
  const heroSection = ordered.find((s) => s.sectionKey === (pageKey === "about" ? "overview" : "hero"));
  const heroData = (heroSection?.draft?.data ?? heroSection?.published?.data) as Record<string, unknown> | undefined;
  const seed = hasBanner ? bannerSeed(pageKey, heroData) : undefined;

  const welcomeSection = ordered.find((s) => s.sectionKey === "welcome");
  const welcomeData = (welcomeSection?.draft?.data ?? welcomeSection?.published?.data) as Record<string, unknown> | undefined;
  const sitePublic = tenant.status === "PUBLISHED" && page.isEnabled;

  // The list screens (projects, schemes, announcements, gallery, contact details) feed one block of the public page:
  // the same "View on website" link as on the section cards. Several keys = the first block found on the page.
  const LIST_BLOCK: Record<string, string> = {
    projects: "project-showcase",
    schemes: "scheme-showcase",
    announcements: "live-announcements,announce-feed",
    gallery: "photo-gallery",
    contact: "contact-cards,contact-cards-figma",
  };
  const listView =
    sitePublic && LIST_BLOCK[pageKey] ? (
      <div className="-mb-2 flex justify-end">
        <a href={`${pageHref(tenant.slug, pageKey)}?highlight=${LIST_BLOCK[pageKey]}`} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1.5 rounded-button border border-line bg-surface px-3 text-xs font-semibold text-primary hover:bg-surface-soft">
          <ExternalLink className="size-3.5" aria-hidden /> {t("viewOnSite")}
        </a>
      </div>
    ) : null;

  const renderSection = (section: (typeof ordered)[number]) => {
    const spec = editorSpec(pageKey, section.sectionKey);
    if (!spec) return null;
    // Cards that would change nothing the visitor sees (or that another card replaces) are not shown: see isEditorCard.
    if (!isEditorCard(pageKey, section, ordered)) return null;
    return (
      <SectionEditor
        key={section.sectionKey}
        tenantId={tenantId}
        pageKey={pageKey}
        spec={spec}
        section={section}
        capabilities={user.capabilities}
        defaultOpen
        initialData={section.sectionKey === "banner" ? seed : (sectionSeed(pageKey, section.sectionKey, welcomeData) ?? (!section.draft && !section.published ? localizeDesign(designSeed(pageKey, section.sectionKey, tenant.slug, tenant.settings.contact?.email, tenant.settings.weather?.location), designContact(tenant)) : undefined))}
        previewImage={section.sectionKey === "banner" ? bannerPreviewImage(pageKey) : undefined}
        viewHref={sitePublic ? `${pageHref(tenant.slug, pageKey)}?highlight=${PUBLIC_ANCHOR[section.sectionKey] ?? publicAnchor(pageKey, section.sectionKey, !!section.published)}` : undefined}
      />
    );
  };

  return (
    <div className="mx-auto max-w-5xl">
      <Link href={`/admin/websites/${tenantId}`} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> {localName(tenant.nameEn, tenant.nameMr, locale as UiLocale)}
      </Link>
      <PageEditorHeader
        title={ta(`pageNames.${pageKey}`)}
        description={t("subtitleLong", { name: localName(tenant.nameEn, tenant.nameMr, locale as UiLocale) })}
        published={anyPublished}
        lastEdited={`${t("lastEdited")} ${lastEdited}`}
        actions={
          tenant.status === "PUBLISHED" && page.isEnabled ? (
            <a href={pageHref(tenant.slug, pageKey)} target="_blank" rel="noopener" className="inline-flex h-9 items-center gap-1.5 rounded-button border border-line bg-surface px-3 text-sm font-semibold text-primary hover:bg-surface-soft">
              {ta("websites.viewSite")} <ExternalLink className="size-4" aria-hidden />
            </a>
          ) : null
        }
      />

      <div className="grid gap-4">
        {/* Key Projects, Schemes, Announcements, Gallery and Contact have no registered sections: their content is a list with its own workflow. */}
        {listView}
        {pageKey === "projects" && <ProjectsManager user={user} tenantId={tenantId} basePath={`/admin/websites/${tenantId}/pages/projects`} stage={stage} />}

        {pageKey === "schemes" && <SchemesManager user={user} tenantId={tenantId} basePath={`/admin/websites/${tenantId}/pages/schemes`} level={level} />}

        {pageKey === "announcements" && <AnnouncementsManager user={user} tenantId={tenantId} />}

        {pageKey === "gallery" && <GalleryManager user={user} tenantId={tenantId} />}

        {pageKey === "contact" && <ContactManager tenant={tenant} canUpdate={hasCapability(user, "tenant:update")} />}

        {specs.length === 0 && !["projects", "schemes", "announcements", "gallery", "contact"].includes(pageKey) && <p className="rounded-card border border-line bg-surface p-5 text-sm text-muted">{t("noSections")}</p>}

        {editorBlocks(pageKey, ordered).map((block) =>
          block.length === 1 ? (
            renderSection(block[0]!)
          ) : (
            <div key={block.map((x) => x.sectionKey).join("+")} className="grid items-start gap-4 xl:grid-cols-2">
              {block.map(renderSection)}
            </div>
          ),
        )}

        {/* SEO / page-enabled settings sit below the sections (not part of the Figma section cards). */}
        <PageSettingsForm page={page} canUpdate={hasCapability(user, "tenant:update")} />

        {unknown.length > 0 && (
          <p className="text-xs text-muted">
            {t("unknownSections")}: {unknown.map((s) => s.sectionKey).join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}
