import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { AdminUnitDto } from "@/types/api";
import { CursorPager } from "@/components/admin/CursorPager";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { FilterBar } from "@/components/admin/FilterBar";
import { AddUnitDialog } from "@/components/admin/hierarchy/AddUnitDialog";
import { DeleteUnitButton } from "@/components/admin/hierarchy/DeleteUnitButton";
import { EditUnitDialog } from "@/components/admin/hierarchy/EditUnitDialog";
import { Card, CardHeader, MetricCard, PageHeader } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/StatusPill";
import type { UiLocale } from "@/i18n/config";
import { pair, pickText } from "@/i18n/text";
import { HierarchyOverview } from "@/components/admin/hierarchy/HierarchyOverview";
import { childLevels, hierarchy, users as usersApi } from "@/lib/api/admin";
import { primaryRole } from "@/lib/session";
import { cookieHeader } from "@/lib/api/server";
import { getCurrentUser, hasCapability } from "@/lib/session";

export const metadata: Metadata = { title: "Talukas & Gram Panchayats" };

type Search = Promise<{ parentId?: string; q?: string; cursor?: string; district?: string; taluka?: string }>;

/**
 * Hierarchy browser (Figma 07 "District & Taluka Management"): drill down from the user's scope
 * roots through DISTRICT → TALUKA → BLOCK → GRAM_PANCHAYAT using GET /hierarchy/units.
 */
export default async function HierarchyPage({ searchParams }: { searchParams: Search }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Super Admin and Taluka Admin only; a Gram Panchayat Admin has no hierarchy screen.
  if (!hasCapability(user, "hierarchy:manage") && !hasCapability(user, "hierarchy:create-gp")) redirect("/admin/dashboard");
  const [{ parentId, q, cursor, taluka }, t, tc, locale, cookie] = await Promise.all([
    searchParams,
    getTranslations("admin"),
    getTranslations("common"),
    getLocale(),
    cookieHeader(),
  ]);
  const ui = locale as UiLocale;
  const canManage = hasCapability(user, "hierarchy:manage");
  const canAddGp = hasCapability(user, "hierarchy:create-gp");

  // Super admin landing view: the talukas of Pune district (no district list: the platform is for one district).
  if (!parentId && primaryRole(user) === "SUPER_ADMIN") {
    const safe = <T,>(x: Promise<T>) => x.catch(() => null);
    const [d, tk, g, u] = await Promise.all([
      hierarchy.list({ level: "DISTRICT", limit: 100 }, { cookie }),
      hierarchy.list({ level: "TALUKA", limit: 100 }, { cookie }),
      hierarchy.list({ level: "GRAM_PANCHAYAT", limit: 100 }, { cookie }),
      hasCapability(user, "user:read") ? safe(usersApi.list({ limit: 100 }, { cookie })) : Promise.resolve(null),
    ]);
    return <HierarchyOverview locale={ui} districts={d.data} talukas={tk.data} gps={g.data} users={u?.data ?? []} taluka={taluka} q={q} />;
  }

  // Current node + breadcrumb, or the scope roots when no parent is chosen.
  let parent: AdminUnitDto | null = null;
  let ancestors: AdminUnitDto[] = [];
  let rows: AdminUnitDto[] = [];
  let nextCursor: string | null = null;

  if (parentId) {
    const res = await hierarchy.get(parentId, { cookie });
    parent = res.unit;
    ancestors = res.ancestors;
    const page = await hierarchy.list({ parentId, q, cursor, limit: 25 }, { cookie });
    rows = page.data;
    nextCursor = page.page.nextCursor;
  } else {
    // Roots = the units of the user's assignments (deduped), fetched for full DTOs.
    const ids = [...new Set(user.assignments.filter((a) => !a.revokedAt).map((a) => a.unitId))];
    rows = (await Promise.all(ids.map((id) => hierarchy.get(id, { cookie })))).map((r) => r.unit);
  }

  // There is no block level in use: a taluka lists Gram Panchayats directly.
  const childLevel = parent ? (childLevels(parent.level).find((l) => l !== "BLOCK") ?? null) : null;
  const name = (u: AdminUnitDto) => pickText(pair(u.nameEn, u.nameMr), ui, u.slug);

  const columns: Column<AdminUnitDto>[] = [
    {
      key: "name",
      header: tc("name"),
      cell: (u) => (
        <div>
          <p className="font-semibold text-ink">{name(u)}</p>
          <p className="text-xs text-muted">
            {ui === "mr" ? u.slug : `${u.nameMr} · ${u.slug}`}
          </p>
        </div>
      ),
    },
    { key: "level", header: t("hierarchy.levelField"), cell: (u) => t(`level.${u.level}`) },
    { key: "code", header: t("hierarchy.unitCode"), cell: (u) => u.code ?? "—", className: "text-muted" },
    {
      key: "website",
      header: t("hierarchy.website"),
      cell: (u) =>
        u.level !== "GRAM_PANCHAYAT" ? (
          "—"
        ) : u.tenantId ? (
          <Link href={`/admin/websites/${u.tenantId}`} className="font-semibold text-primary hover:underline">
            {t("websites.manage")}
          </Link>
        ) : (
          <StatusPill status="NOT_CREATED" label={t("tenantStatus.NOT_CREATED")} />
        ),
    },
    {
      key: "actions",
      header: tc("actions"),
      align: "right",
      cell: (u) => (
        <div className="flex items-center justify-end gap-2">
          {u.level !== "GRAM_PANCHAYAT" && (
            <Link
              href={`/admin/hierarchy?parentId=${u.id}`}
              className="inline-flex items-center gap-1 rounded-button border border-line px-3 py-1.5 text-xs font-semibold text-primary hover:bg-surface-soft"
            >
              {t("hierarchy.open")} <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          )}
          {/* Super Admin only: rename / re-code, and delete when empty. */}
          {canManage && u.level !== "DISTRICT" && u.level !== "STATE" && (
            <>
              <EditUnitDialog unit={u} compact />
              <DeleteUnitButton unit={u} />
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t("hierarchy.title")}
        description={t("hierarchy.subtitle")}
        actions={
          canManage && parent ? (
            <div className="flex items-center gap-2">
              <EditUnitDialog unit={parent} />
              {childLevel ? <AddUnitDialog parent={parent} only={parent.level === "TALUKA" ? "GRAM_PANCHAYAT" : parent.level === "DISTRICT" ? "TALUKA" : undefined} /> : null}
            </div>
          ) : canAddGp && parent?.level === "TALUKA" ? (
            // Taluka Admin: add Gram Panchayats inside their own taluka.
            <AddUnitDialog parent={parent} only="GRAM_PANCHAYAT" />
          ) : null
        }
      />

      <nav aria-label={tc("breadcrumb")} className="mb-4 flex flex-wrap items-center gap-1 text-sm text-muted">
        <Link href="/admin/hierarchy" className="hover:text-primary">
          {t("hierarchy.breadcrumbRoot")}
        </Link>
        {[...ancestors, ...(parent ? [parent] : [])].map((a, i, arr) => (
          <span key={a.id} className="flex items-center gap-1">
            <ChevronRight className="size-3.5" aria-hidden />
            {i === arr.length - 1 ? (
              <span className="font-semibold text-ink">{name(a)}</span>
            ) : (
              <Link href={`/admin/hierarchy?parentId=${a.id}`} className="hover:text-primary">
                {name(a)}
              </Link>
            )}
          </span>
        ))}
      </nav>

      {parent && (
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          <MetricCard label={t("hierarchy.levelField")} value={t(`level.${parent.level}`)} tone="info" />
          <MetricCard label={t("hierarchy.unitCode")} value={parent.code ?? "—"} tone="success" />
          <MetricCard label={childLevel ? t("hierarchy.children", { level: t(`level.${childLevel}`) }) : "—"} value={rows.length + (nextCursor ? "+" : "")} tone="warning" />
        </div>
      )}

      {parent && (
        <div className="mb-5">
          <FilterBar action="/admin/hierarchy" applyLabel={tc("apply")} searchPlaceholder={tc("search")} searchValue={q}>
            <input type="hidden" name="parentId" value={parent.id} />
          </FilterBar>
        </div>
      )}

      <Card>
        <CardHeader title={childLevel ? t("hierarchy.children", { level: t(`level.${childLevel}`) }) : t("picker.scope")} />
        <DataTable columns={columns} rows={rows} rowKey={(u) => u.id} emptyMessage={tc("noResults")} />
        {parent && (
          <CursorPager
            basePath="/admin/hierarchy"
            params={{ parentId: parent.id, q, cursor }}
            nextCursor={nextCursor}
            shown={rows.length}
            labels={{ showing: tc.raw("showing") as string, first: tc("firstPage"), next: tc("nextPage") }}
          />
        )}
      </Card>
    </div>
  );
}
