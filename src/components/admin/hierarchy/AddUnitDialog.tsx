"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { AdminUnitDto, AdminUnitLevel } from "@/types/api";
import { createUnitSchema } from "@/features/hierarchy/validators";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import type { UiLocale } from "@/i18n/config";
import { localName } from "@/i18n/text";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { childLevels, hierarchy } from "@/lib/api/admin";
import { isApiError } from "@/lib/api/client";

type FormValues = z.input<typeof createUnitSchema>;

/** Figma "Add New Taluka" modal, generalised to any child level of the current unit. */
export function AddUnitDialog({ parent, only }: { parent: AdminUnitDto | null; only?: AdminUnitLevel }) {
  const t = useTranslations("admin");
  const locale = useLocale() as UiLocale;
  const tc = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // `only` fixes the level (a taluka under the district, a Gram Panchayat under a taluka); otherwise any lower level can be added.
  const levels: AdminUnitLevel[] = only ? [only] : parent ? childLevels(parent.level) : ["STATE"];

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(createUnitSchema),
    defaultValues: { level: levels[0], parentId: parent?.id ?? null, slug: "", nameEn: "", nameMr: "", code: null },
  });

  function close() {
    setOpen(false);
    setFormError(null);
    reset();
  }

  async function onSubmit(values: FormValues) {
    setFormError(null);
    try {
      const unit = await hierarchy.create({ ...values, parentId: parent?.id ?? null, code: values.code || null } as Parameters<typeof hierarchy.create>[0]);
      close();
      router.push(`/admin/hierarchy?parentId=${unit.parentId ?? ""}`);
      router.refresh();
    } catch (err) {
      if (isApiError(err, "VALIDATION_ERROR")) {
        for (const i of err.issues) setError(i.path as keyof FormValues, { message: i.message });
        return;
      }
      setFormError(err instanceof Error ? err.message : tc("errorGeneric"));
    }
  }

  if (levels.length === 0) return null;

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" aria-hidden /> {t("hierarchy.addLevel", { level: t(`level.${levels[0]}`) })}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={t("hierarchy.addLevel", { level: t(`level.${levels[0]}`) })}
        size="figma"
        icon={<Plus className="size-5" aria-hidden />}
        description={parent ? `${t("hierarchy.parent")}: ${localName(parent.nameEn, parent.nameMr, locale)}` : undefined}
        closeLabel={tc("close")}
        footer={
          <>
            <div className="grid w-full grid-cols-2 gap-4">
            <Button variant="secondary" size="lg" className="h-[46px] w-full text-[13px] text-ink-strong" onClick={close}>
              {tc("cancel")}
            </Button>
            <Button type="submit" form="add-unit-form" size="lg" className="h-[46px] w-full text-[13px]" loading={isSubmitting}>
              {tc("save")}
            </Button>
            </div>
          </>
        }
      >
        <form id="add-unit-form" onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
          <Select
            label={t("hierarchy.levelField")}
            options={levels.map((l) => ({ value: l, label: t(`level.${l}`) }))}
            error={errors.level?.message}
            {...register("level")}
          />
          <Input label={t("hierarchy.unitCode")} placeholder={t("hierarchy.unitCodePlaceholder")} error={errors.code?.message} {...register("code")} />
          <Input label={t("hierarchy.nameEn")} error={errors.nameEn?.message} {...register("nameEn")} />
          <Input label={t("hierarchy.nameMr")} lang="mr" error={errors.nameMr?.message} {...register("nameMr")} />
          <div className="sm:col-span-2">
            <Input label={t("hierarchy.slug")} hint={t("hierarchy.slugHint")} error={errors.slug?.message} {...register("slug")} />
          </div>
          {levels[0] !== "GRAM_PANCHAYAT" && (
            <p className="rounded-[8px] bg-[#f4faf6] px-4 py-[18px] text-center text-[12px] font-medium text-[#034f3c] sm:col-span-2">{t("hierarchy.gpNote")}</p>
          )}
          {formError && (
            <p role="alert" className="rounded-input bg-danger-soft px-4 py-3 text-sm text-danger sm:col-span-2">
              {formError}
            </p>
          )}
        </form>
      </Dialog>
    </>
  );
}
