import { SectionHighlight } from "@/components/public/SectionHighlight";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicHeader } from "@/components/public/PublicHeader";
import type { UiLocale } from "@/i18n/config";
import { pickText, websiteTitle } from "@/i18n/text";
import { getPublicTenant } from "@/lib/api/public";
import { loadTenant } from "@/lib/public-tenant";

type Params = Promise<{ tenant: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { tenant: slug } = await params;
  try {
    const [tenant, locale] = await Promise.all([getPublicTenant(slug), getLocale()]);
    const name = websiteTitle(tenant, locale as UiLocale);
    return {
      title: { default: name, template: `%s · ${name}` },
      description: pickText(tenant.settings.seo?.description, locale as UiLocale) || undefined,
    };
  } catch {
    return {};
  }
}

export default async function TenantLayout({ children, params }: { children: React.ReactNode; params: Params }) {
  const { tenant: slug } = await params;
  const tenant = await loadTenant(slug);
  return (
    <div className="public-site flex min-h-dvh flex-col bg-surface">
      <PublicHeader tenant={tenant} />
      {/* The Figma About page ends with the leaders band flush against the footer; every other page keeps the footer's 64px top margin. */}
      <div className="flex-1 lg:has-[#leaders:last-child]:-mb-16">{children}</div>
      <PublicFooter tenant={tenant} />
      <SectionHighlight />
    </div>
  );
}
