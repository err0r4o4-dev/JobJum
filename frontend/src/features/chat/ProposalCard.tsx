import { AlertTriangle, Check, ExternalLink, Pencil } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import type { ApplyProposalInput, ChatProposedChange } from "./api";
import {
  type ApplicationStatusValue,
  buildSubmissionFromDraft,
  createProposalDraft,
  type JobTypeValue,
  type ProposalDraft,
} from "./proposalDraft";

export type ProposalCardState = "pending" | "saving" | "saved" | "dismissed" | "error" | "partial_interview_error";

interface ProposalCardProps {
  proposal: ChatProposedChange;
  state: ProposalCardState;
  createdApplicationId?: string;
  onConfirm: (input: ApplyProposalInput) => void;
  onDismiss: (proposalId: string) => void;
}

const JOB_TYPES: JobTypeValue[] = ["internship", "full_time", "part_time", "contract"];
const ALL_STATUSES: ApplicationStatusValue[] = [
  "interested",
  "waiting",
  "interview",
  "offer",
  "accepted",
  "rejected",
  "declined",
  "withdrawn",
];

function formatBangkokPreview(localValue: string): string {
  return localValue ? localValue.replace("T", " ") : "";
}

const fieldInputClass =
  "w-full rounded-control border border-input-border bg-input-bg px-2.5 py-1.5 text-xs text-text placeholder:text-text-muted focus-visible:border-primary focus-visible:outline-none";

export function ProposalCard({
  proposal,
  state,
  createdApplicationId,
  onConfirm,
  onDismiss,
}: ProposalCardProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ProposalDraft>(() => createProposalDraft(proposal));
  const [validationError, setValidationError] = useState<string | null>(null);

  const isCreate = proposal.action === "create_application";
  const locked = state === "saving" || state === "saved" || state === "dismissed";

  const update = <K extends keyof ProposalDraft>(key: K, value: ProposalDraft[K]) => {
    setValidationError(null);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleConfirmClick = () => {
    const built = buildSubmissionFromDraft(proposal, draft);
    if ("error" in built) {
      setValidationError(t("chat.proposalValidationError"));
      setEditing(true);
      return;
    }
    setValidationError(null);
    setEditing(false);
    onConfirm({
      proposal,
      payload: built.payload,
      initialInterview: built.initialInterview,
      moveToInterviewStatus: built.moveToInterviewStatus,
      createdApplicationId,
    });
  };

  const dup = proposal.duplicateWarning;

  return (
    <div className="space-y-2.5 rounded-card border border-primary/40 bg-surface-raised/85 p-3.5 text-xs shadow-xs dark:border-[#2B4E8A]">
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold text-primary">
          {isCreate ? t("chat.proposalCreateTitle") : t("chat.proposalTitle")}
        </p>
        {!locked ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => {
              setValidationError(null);
              setEditing((v) => !v);
            }}
          >
            <Pencil className="mr-1 size-3" aria-hidden />
            {editing ? t("chat.proposalDoneEdit") : t("chat.proposalEdit")}
          </Button>
        ) : null}
      </div>

      {dup ? (
        <div className="space-y-1.5 rounded-control border border-status-waiting-fg/30 bg-status-waiting-bg/70 p-2.5 text-[11px] text-status-waiting-fg">
          <div className="flex items-start gap-1.5 font-semibold">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{t("chat.proposalDuplicateTitle")}</span>
          </div>
          {dup.matches.length > 0 ? (
            <ul className="space-y-1 pl-5">
              {dup.matches.map((m) => (
                <li key={m.applicationId} className="flex flex-wrap items-center gap-1.5">
                  <Link
                    to={`/app/applications/${m.applicationId}`}
                    className="font-semibold underline hover:opacity-80"
                  >
                    {m.companyName} — {m.position}
                  </Link>
                  <StatusBadge status={m.status} />
                </li>
              ))}
            </ul>
          ) : dup.candidateNames && dup.candidateNames.length > 0 ? (
            <p className="pl-5">{dup.candidateNames.join(", ")}</p>
          ) : null}
          <p className="pl-5 opacity-90">{t("chat.proposalDuplicateHint")}</p>
        </div>
      ) : null}

      {!editing ? (
        <div className="space-y-1">
          <p className="font-semibold text-text">
            {draft.companyName} — {draft.position}
          </p>
          <p className="text-text-muted">{proposal.summary}</p>
          {isCreate ? (
            <dl className="mt-1.5 grid grid-cols-1 gap-1 border-t border-border/60 pt-1.5 text-[11px]">
              <div className="flex justify-between gap-2">
                <dt className="text-text-muted">{t("applications.fieldJobType")}</dt>
                <dd className="font-medium text-text">{t(`jobType.${draft.jobType}`)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-text-muted">{t("applications.colStatus")}</dt>
                <dd className="font-medium text-text">{t(`status.${draft.status}`)}</dd>
              </div>
              {draft.channel ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">{t("applications.fieldChannel")}</dt>
                  <dd className="font-medium text-text">{draft.channel}</dd>
                </div>
              ) : null}
              {draft.appliedDate ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">{t("applications.fieldAppliedDate")}</dt>
                  <dd className="tabular font-medium text-text">{draft.appliedDate}</dd>
                </div>
              ) : null}
              {draft.deadlineDate ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">{t("applications.fieldDeadline")}</dt>
                  <dd className="tabular font-medium text-text">{draft.deadlineDate}</dd>
                </div>
              ) : null}
              {draft.location ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">{t("applications.fieldLocation")}</dt>
                  <dd className="font-medium text-text">{draft.location}</dd>
                </div>
              ) : null}
              {draft.includeInterview && draft.interviewRound ? (
                <div className="flex justify-between gap-2">
                  <dt className="text-text-muted">{t("interviews.title")}</dt>
                  <dd className="tabular text-right font-medium text-text">
                    {draft.interviewRound}
                    {draft.interviewStartsAtLocal ? ` · ${formatBangkokPreview(draft.interviewStartsAtLocal)}` : ""}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          {(proposal.action === "add_interview" || proposal.action === "update_interview") &&
          (draft.interviewRound || draft.interviewStartsAtLocal) ? (
            <p className="tabular text-[11px] font-medium text-text">
              {draft.interviewRound}
              {draft.interviewStartsAtLocal ? ` · ${formatBangkokPreview(draft.interviewStartsAtLocal)}` : ""}
              {draft.interviewLocationOrLink ? ` · ${draft.interviewLocationOrLink}` : ""}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2 border-t border-border/60 pt-2">
          {isCreate ? (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldCompany")}</span>
                <input
                  type="text"
                  value={draft.companyName}
                  onChange={(e) => update("companyName", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldPosition")}</span>
                <input
                  type="text"
                  value={draft.position}
                  onChange={(e) => update("position", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldJobType")}</span>
                  <select
                    value={draft.jobType}
                    onChange={(e) => update("jobType", e.target.value as JobTypeValue)}
                    className={fieldInputClass}
                  >
                    {JOB_TYPES.map((jt) => (
                      <option key={jt} value={jt}>
                        {t(`jobType.${jt}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldInitialStatus")}</span>
                  <select
                    value={draft.status === "interested" ? "interested" : "waiting"}
                    onChange={(e) => update("status", e.target.value as ApplicationStatusValue)}
                    className={fieldInputClass}
                  >
                    <option value="waiting">{t("applications.initialApplied")}</option>
                    <option value="interested">{t("applications.initialInterested")}</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldChannel")}</span>
                  <input
                    type="text"
                    value={draft.channel}
                    onChange={(e) => update("channel", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldLocation")}</span>
                  <input
                    type="text"
                    value={draft.location}
                    onChange={(e) => update("location", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldUrl")}</span>
                <input
                  type="url"
                  value={draft.url}
                  onChange={(e) => update("url", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldAppliedDate")}</span>
                  <input
                    type="date"
                    value={draft.appliedDate}
                    onChange={(e) => update("appliedDate", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldDeadline")}</span>
                  <input
                    type="date"
                    value={draft.deadlineDate}
                    onChange={(e) => update("deadlineDate", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldSalaryMin")}</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.salaryMin}
                    onChange={(e) => update("salaryMin", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldSalaryMax")}</span>
                  <input
                    type="number"
                    min={0}
                    value={draft.salaryMax}
                    onChange={(e) => update("salaryMax", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldNotes")}</span>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="space-y-2 rounded-control border border-border/70 bg-surface/60 p-2">
                <label className="flex items-center gap-2 font-medium text-text">
                  <input
                    type="checkbox"
                    checked={draft.includeInterview}
                    onChange={(e) => update("includeInterview", e.target.checked)}
                  />
                  <span>{t("chat.proposalIncludeInterview")}</span>
                </label>
                {draft.includeInterview ? (
                  <div className="space-y-1.5 pt-1">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-text-muted">{t("interviews.fieldRound")}</span>
                      <input
                        type="text"
                        value={draft.interviewRound}
                        onChange={(e) => update("interviewRound", e.target.value)}
                        className={fieldInputClass}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-text-muted">
                        {t("chat.proposalInterviewTimeLabel")}
                      </span>
                      <input
                        type="datetime-local"
                        value={draft.interviewStartsAtLocal}
                        onChange={(e) => update("interviewStartsAtLocal", e.target.value)}
                        className={fieldInputClass}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-text-muted">{t("interviews.fieldLocation")}</span>
                      <input
                        type="text"
                        value={draft.interviewLocationOrLink}
                        onChange={(e) => update("interviewLocationOrLink", e.target.value)}
                        className={fieldInputClass}
                      />
                    </label>
                    <label className="flex items-center gap-2 text-[11px] text-text-muted">
                      <input
                        type="checkbox"
                        checked={draft.moveToInterviewStatus}
                        onChange={(e) => update("moveToInterviewStatus", e.target.checked)}
                      />
                      <span>{t("chat.proposalMoveToInterview")}</span>
                    </label>
                  </div>
                ) : null}
              </div>
            </>
          ) : proposal.action === "change_status" ? (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.colStatus")}</span>
                <select
                  value={draft.status}
                  onChange={(e) => update("status", e.target.value as ApplicationStatusValue)}
                  className={fieldInputClass}
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(`status.${st}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldAppliedDate")}</span>
                <input
                  type="date"
                  value={draft.appliedDate}
                  onChange={(e) => update("appliedDate", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            </>
          ) : proposal.action === "update_application" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldAppliedDate")}</span>
                  <input
                    type="date"
                    value={draft.appliedDate}
                    onChange={(e) => update("appliedDate", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldDeadline")}</span>
                  <input
                    type="date"
                    value={draft.deadlineDate}
                    onChange={(e) => update("deadlineDate", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldFollowUp")}</span>
                <input
                  type="date"
                  value={draft.followUpDate}
                  onChange={(e) => update("followUpDate", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldChannel")}</span>
                  <input
                    type="text"
                    value={draft.channel}
                    onChange={(e) => update("channel", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldLocation")}</span>
                  <input
                    type="text"
                    value={draft.location}
                    onChange={(e) => update("location", e.target.value)}
                    className={fieldInputClass}
                  />
                </label>
              </div>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("applications.fieldNotes")}</span>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => update("notes", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            </>
          ) : proposal.action === "add_interview" || proposal.action === "update_interview" ? (
            <>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("interviews.fieldRound")}</span>
                <input
                  type="text"
                  value={draft.interviewRound}
                  onChange={(e) => update("interviewRound", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">
                  {t("chat.proposalInterviewTimeLabel")}
                </span>
                <input
                  type="datetime-local"
                  value={draft.interviewStartsAtLocal}
                  onChange={(e) => update("interviewStartsAtLocal", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-text-muted">{t("interviews.fieldLocation")}</span>
                <input
                  type="text"
                  value={draft.interviewLocationOrLink}
                  onChange={(e) => update("interviewLocationOrLink", e.target.value)}
                  className={fieldInputClass}
                />
              </label>
            </>
          ) : (
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-text-muted">{t("checklist.title")}</span>
              <input
                type="text"
                value={draft.label}
                onChange={(e) => update("label", e.target.value)}
                className={fieldInputClass}
              />
            </label>
          )}
        </div>
      )}

      {validationError ? <p className="text-danger">{validationError}</p> : null}

      {state === "saved" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="inline-flex items-center gap-1 font-semibold text-status-interview-fg">
            <Check className="size-3.5" aria-hidden />
            {t("chat.proposalSaved")}
          </p>
          {createdApplicationId ? (
            <Link
              to={`/app/applications/${createdApplicationId}`}
              className="inline-flex items-center gap-1 font-semibold text-primary underline hover:opacity-80"
            >
              {t("chat.proposalOpenCreated")}
              <ExternalLink className="size-3" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : state === "dismissed" ? (
        <p className="text-text-muted">{t("chat.proposalDismissed")}</p>
      ) : (
        <div className="space-y-1.5">
          {state === "error" ? <p className="text-danger">{t("chat.proposalError")}</p> : null}
          {state === "partial_interview_error" ? (
            <div className="space-y-1 text-danger">
              <p>{t("chat.proposalPartialInterviewError")}</p>
              {createdApplicationId ? (
                <Link
                  to={`/app/applications/${createdApplicationId}`}
                  className="inline-flex items-center gap-1 font-semibold text-primary underline"
                >
                  {t("chat.proposalOpenCreated")}
                  <ExternalLink className="size-3" aria-hidden />
                </Link>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button
              type="button"
              size="sm"
              disabled={state === "saving"}
              onClick={handleConfirmClick}
            >
              {state === "partial_interview_error" ? t("chat.proposalRetryInterview") : t("chat.proposalConfirm")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={state === "saving"}
              onClick={() => onDismiss(proposal.id)}
            >
              {t("chat.proposalCancel")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
