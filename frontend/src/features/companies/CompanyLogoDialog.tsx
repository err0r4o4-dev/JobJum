import { Globe, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent } from "@/shared/ui/dialog";
import { Field, Input } from "@/shared/ui/Field";
import { useDeleteCompanyLogo, useUpdateCompanyDomain, useUploadCompanyLogo } from "./api";
import { CompanyLogo } from "./CompanyLogo";
import { mapDomainErrorKey, mapLogoUploadErrorKey } from "./logoHelpers";
import { ALLOWED_LOGO_MIMES, prepareLogoImage } from "./logoImage";

export interface CompanyLogoTarget {
  companyId: string;
  companyName: string;
  companyDomain: string | null;
  companyLogoUrl: string | null;
}

export function CompanyLogoDialog({
  company,
  open,
  onOpenChange,
}: {
  company: CompanyLogoTarget;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [logoUrl, setLogoUrl] = useState<string | null>(company.companyLogoUrl);
  const [savedDomain, setSavedDomain] = useState<string | null>(company.companyDomain);
  const [domainInput, setDomainInput] = useState(company.companyDomain ?? "");
  const [logoError, setLogoError] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [domainSaved, setDomainSaved] = useState(false);
  const [preparingFile, setPreparingFile] = useState(false);

  const uploadLogo = useUploadCompanyLogo(company.companyId);
  const deleteLogo = useDeleteCompanyLogo(company.companyId);
  const updateDomain = useUpdateCompanyDomain(company.companyId);

  const busyLogo = preparingFile || uploadLogo.isPending || deleteLogo.isPending;

  const sourceLabel = logoUrl
    ? t("companyLogo.sourceCustom")
    : savedDomain
      ? t("companyLogo.sourceDomain", { domain: savedDomain })
      : t("companyLogo.sourceMonogram");

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoError(null);
    setPreparingFile(true);
    try {
      const prepared = await prepareLogoImage(file);
      const updated = await uploadLogo.mutateAsync({
        mimeType: prepared.mimeType,
        dataBase64: prepared.dataBase64,
      });
      setLogoUrl(updated.logoUrl);
      setSavedDomain(updated.domain);
    } catch (err) {
      setLogoError(t(mapLogoUploadErrorKey(err)));
    } finally {
      setPreparingFile(false);
    }
  };

  const handleRemoveLogo = async () => {
    setLogoError(null);
    try {
      const updated = await deleteLogo.mutateAsync();
      setLogoUrl(updated.logoUrl);
    } catch (err) {
      setLogoError(t(mapLogoUploadErrorKey(err)));
    }
  };

  const handleSaveDomain = async (e: FormEvent) => {
    e.preventDefault();
    setDomainError(null);
    setDomainSaved(false);
    const trimmed = domainInput.trim();
    try {
      const updated = await updateDomain.mutateAsync({
        domain: trimmed === "" ? null : trimmed,
      });
      setSavedDomain(updated.domain);
      setDomainInput(updated.domain ?? "");
      setDomainSaved(true);
    } catch (err) {
      setDomainError(t(mapDomainErrorKey(err)));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("companyLogo.title")}
        description={t("companyLogo.description", { company: company.companyName })}
        className="sm:max-w-md"
      >
        <div className="mt-2 space-y-5">
          <div className="flex items-center gap-4 rounded-control border border-border bg-surface-raised/60 p-4">
            <CompanyLogo
              name={company.companyName}
              domain={savedDomain}
              logoUrl={logoUrl}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-text">{company.companyName}</p>
              <p className="text-xs text-text-muted">{t("companyLogo.previewLabel")}</p>
              <p className="mt-0.5 text-xs font-medium text-primary">{sourceLabel}</p>
            </div>
          </div>

          <div className="space-y-2">
            <input
              ref={fileInputRef}
              type="file"
              accept={ALLOWED_LOGO_MIMES.join(",")}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busyLogo}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-4" aria-hidden />
                {logoUrl ? t("companyLogo.replaceButton") : t("companyLogo.uploadButton")}
              </Button>
              {logoUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyLogo}
                  onClick={() => void handleRemoveLogo()}
                  className="text-danger hover:text-danger"
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t("companyLogo.removeButton")}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-text-muted">{t("companyLogo.uploadHint")}</p>
            {logoError ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {logoError}
              </p>
            ) : null}
          </div>

          <form onSubmit={(e) => void handleSaveDomain(e)} className="space-y-3 border-t border-border pt-4">
            <Field
              id="company-domain-input"
              label={t("companyLogo.domainLabel")}
              hint={t("companyLogo.domainHint")}
              error={domainError ?? undefined}
            >
              <div className="relative">
                <Globe
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                  aria-hidden
                />
                <Input
                  id="company-domain-input"
                  type="text"
                  value={domainInput}
                  onChange={(e) => {
                    setDomainInput(e.target.value);
                    setDomainError(null);
                    setDomainSaved(false);
                  }}
                  placeholder={t("companyLogo.domainPlaceholder")}
                  aria-invalid={Boolean(domainError)}
                  aria-describedby={domainError ? "company-domain-input-error" : undefined}
                  className={domainError ? "border-danger pl-9" : "pl-9"}
                />
              </div>
            </Field>
            {domainSaved ? (
              <p role="status" className="text-xs font-medium text-status-interview-fg">
                {t("companyLogo.domainSaved")}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                {t("common.close")}
              </Button>
              <Button type="submit" disabled={updateDomain.isPending}>
                {updateDomain.isPending ? t("common.saving") : t("companyLogo.saveDomain")}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
