import { Check, ExternalLink, MessageSquare, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ApiError } from "@/shared/api/client";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import {
  type ChatApplicationLink,
  type ChatProposedChange,
  type ChatSource,
  useApplyProposedChange,
  useChatUsage,
  useSendChatMessage,
} from "./api";
import { buildHistoryForRequest } from "./helpers";

const CONSENT_STORAGE_KEY = "jobjum.chat.consent.v1";

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  source?: ChatSource;
  links?: ChatApplicationLink[];
  proposals?: ChatProposedChange[];
  isError?: boolean;
}

type ProposalState = "pending" | "saving" | "saved" | "dismissed" | "error";

function readConsent(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function saveConsent(): void {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, "1");
  } catch {
    // ignore storage errors
  }
}

export function ChatWidget() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [consented, setConsented] = useState<boolean>(() => readConsent());
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalState>>({});

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const nextIdRef = useRef(1);
  const nextMessageId = (prefix: string) => {
    const n = nextIdRef.current;
    nextIdRef.current = n + 1;
    return `${prefix}-${n}`;
  };

  const usageQuery = useChatUsage(open);
  const sendMutation = useSendChatMessage();
  const applyProposal = useApplyProposedChange();

  const usage = usageQuery.data;
  const limitReached = usage?.remaining !== null && usage?.remaining !== undefined && usage.remaining <= 0;
  const isConfigured = usage?.configured ?? true;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open && consented) {
      inputRef.current?.focus();
    }
  }, [open, consented]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sendMutation.isPending]);

  const handleAcceptConsent = () => {
    saveConsent();
    setConsented(true);
  };

  const handleClear = () => {
    setMessages([]);
    setProposalStates({});
  };

  const submitMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sendMutation.isPending || !isConfigured || limitReached) return;

    const history = buildHistoryForRequest(
      messages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.content })),
    );

    const userMsg: ChatMessageItem = {
      id: nextMessageId("u"),
      role: "user",
      content: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");

    sendMutation.mutate(
      { message: trimmed, history },
      {
        onSuccess: (res) => {
          const assistantMsg: ChatMessageItem = {
            id: nextMessageId("a"),
            role: "assistant",
            content: res.reply,
            source: res.source,
            links: res.links,
            proposals: res.proposedChanges,
          };
          setMessages((prev) => [...prev, assistantMsg]);
        },
        onError: (err) => {
          const errorText =
            err instanceof ApiError && err.status === 429
              ? t("chat.limitReached")
              : err instanceof ApiError && err.status === 503
                ? t("chat.notConfigured")
                : t("chat.errorGeneric");
          setMessages((prev) => [
            ...prev,
            {
              id: nextMessageId("e"),
              role: "assistant",
              content: errorText,
              isError: true,
            },
          ]);
        },
      },
    );
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage(input);
    }
  };

  const handleConfirmProposal = (proposal: ChatProposedChange) => {
    setProposalStates((prev) => ({ ...prev, [proposal.id]: "saving" }));
    applyProposal.mutate(proposal, {
      onSuccess: () => {
        setProposalStates((prev) => ({ ...prev, [proposal.id]: "saved" }));
      },
      onError: () => {
        setProposalStates((prev) => ({ ...prev, [proposal.id]: "error" }));
      },
    });
  };

  const handleDismissProposal = (proposalId: string) => {
    setProposalStates((prev) => ({ ...prev, [proposalId]: "dismissed" }));
  };

  const sourceBadge = (source?: ChatSource) => {
    if (!source) return null;
    if (source === "user_data") {
      return (
        <span className="inline-flex items-center rounded-full bg-status-waiting-bg px-2.5 py-0.5 text-[11px] font-medium text-status-waiting-fg">
          {t("chat.sourceUserData")}
        </span>
      );
    }
    if (source === "mixed") {
      return (
        <span className="inline-flex items-center rounded-full bg-status-interview-bg px-2.5 py-0.5 text-[11px] font-medium text-status-interview-fg">
          {t("chat.sourceMixed")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-status-interested-bg px-2.5 py-0.5 text-[11px] font-medium text-status-interested-fg">
        {t("chat.sourceGeneralAdvice")}
      </span>
    );
  };

  const suggestedQuestions = [
    t("chat.suggested1"),
    t("chat.suggested2"),
    t("chat.suggested3"),
    t("chat.suggested4"),
  ];

  return (
    <>
      {!open ? (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="jj-glass-elevated size-12 rounded-full border-primary/25 shadow-lg dark:border-[#2B4E8A] [&_svg]:size-5"
          onClick={() => setOpen(true)}
          aria-label={t("chat.openButton")}
          title={t("chat.openButton")}
        >
          <MessageSquare className="text-primary" aria-hidden />
        </Button>
      ) : null}

      {open
        ? createPortal(
            <section
              role="dialog"
              aria-modal="false"
              aria-label={t("chat.title")}
              className={cn(
                "jj-glass-elevated fixed inset-0 z-50 flex flex-col overflow-hidden text-text",
                "sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-5rem))] sm:w-[400px] sm:rounded-frame sm:border sm:border-border",
              )}
            >
          <header className="flex items-start justify-between gap-3 border-b border-border bg-primary-soft/45 px-4 py-3.5 dark:bg-[#102347]/60">
            <div className="min-w-0 flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cta-from to-cta-to text-cta-foreground shadow-xs">
                <Sparkles className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold tracking-tight text-text">{t("chat.title")}</h2>
                {usage ? (
                  <p className="tabular mt-0.5 text-xs text-text-muted">
                    {usage.dailyLimit !== null && usage.remaining !== null
                      ? t("chat.remainingQuota", { remaining: usage.remaining, limit: usage.dailyLimit })
                      : t("chat.usedTodayUnlimited", { used: usage.usedToday })}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-text-muted">{t("chat.subtitle")}</p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {messages.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-full"
                  onClick={handleClear}
                  aria-label={t("chat.clear")}
                  title={t("chat.clear")}
                >
                  <RotateCcw className="size-4" aria-hidden />
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 rounded-full"
                onClick={() => setOpen(false)}
                aria-label={t("chat.close")}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          </header>

          {!consented ? (
            <div className="flex flex-1 flex-col justify-between p-5">
              <div className="space-y-3 rounded-card border border-border bg-surface-raised/80 p-4">
                <h3 className="text-sm font-bold text-text">{t("chat.consentTitle")}</h3>
                <p className="text-sm leading-relaxed text-text-muted">{t("chat.consentBody")}</p>
              </div>
              <Button type="button" className="w-full" onClick={handleAcceptConsent}>
                {t("chat.consentAccept")}
              </Button>
            </div>
          ) : (
            <>
              <div ref={listRef} className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4">
                {!isConfigured ? (
                  <div className="rounded-card border border-border bg-surface-raised/80 p-3 text-xs text-text-muted">
                    {t("chat.notConfigured")}
                  </div>
                ) : null}

                {messages.length === 0 ? (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-text-muted">{t("chat.suggestedLabel")}</p>
                    <div className="flex flex-col gap-2">
                      {suggestedQuestions.map((q) => (
                        <button
                          key={q}
                          type="button"
                          disabled={!isConfigured || limitReached || sendMutation.isPending}
                          onClick={() => submitMessage(q)}
                          className="rounded-card border border-border bg-surface-raised/70 px-3.5 py-2.5 text-left text-sm text-text transition-all hover:border-primary/45 hover:bg-primary-soft/50 disabled:opacity-50"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn("flex flex-col gap-1.5", msg.role === "user" ? "items-end" : "items-start")}
                  >
                    <div
                      className={cn(
                        "max-w-[88%] rounded-card px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words",
                        msg.role === "user"
                          ? "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground shadow-xs"
                          : msg.isError
                            ? "border border-danger/30 bg-status-closed-bg text-status-closed-fg"
                            : "border border-border bg-surface-raised/85 text-text",
                      )}
                    >
                      {msg.content}
                    </div>

                    {msg.role === "assistant" && !msg.isError ? (
                      <div className="flex flex-wrap items-center gap-1.5">{sourceBadge(msg.source)}</div>
                    ) : null}

                    {msg.links && msg.links.length > 0 ? (
                      <div className="w-full max-w-[92%] space-y-1.5 pt-0.5">
                        <p className="text-[11px] font-semibold text-text-muted">{t("chat.linksLabel")}</p>
                        <ul className="space-y-1.5">
                          {msg.links.map((lnk) => (
                            <li key={lnk.applicationId}>
                              <Link
                                to={lnk.url}
                                className="flex items-center justify-between gap-2 rounded-control border border-border bg-surface/90 px-3 py-2 text-xs transition-all hover:border-primary/45 hover:bg-surface-raised"
                              >
                                <span className="min-w-0 truncate font-semibold text-text">
                                  {lnk.companyName} — {lnk.position}
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5">
                                  <StatusBadge status={lnk.status} />
                                  <ExternalLink className="size-3.5 text-text-muted" aria-hidden />
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {msg.proposals && msg.proposals.length > 0 ? (
                      <div className="w-full max-w-[95%] space-y-2 pt-1">
                        {msg.proposals.map((prop) => {
                          const state = proposalStates[prop.id] ?? "pending";
                          return (
                            <div
                              key={prop.id}
                              className="space-y-2 rounded-card border border-primary/40 bg-surface-raised/85 p-3.5 text-xs shadow-xs dark:border-[#2B4E8A]"
                            >
                              <p className="font-bold text-primary">{t("chat.proposalTitle")}</p>
                              <p className="font-semibold text-text">
                                {prop.companyName} — {prop.position}
                              </p>
                              <p className="text-text-muted">{prop.summary}</p>

                              {state === "saved" ? (
                                <p className="inline-flex items-center gap-1 font-semibold text-status-interview-fg">
                                  <Check className="size-3.5" aria-hidden />
                                  {t("chat.proposalSaved")}
                                </p>
                              ) : state === "dismissed" ? (
                                <p className="text-text-muted">{t("chat.proposalDismissed")}</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {state === "error" ? (
                                    <p className="text-danger">{t("chat.proposalError")}</p>
                                  ) : null}
                                  <div className="flex items-center gap-2 pt-0.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={state === "saving"}
                                      onClick={() => handleConfirmProposal(prop)}
                                    >
                                      {t("chat.proposalConfirm")}
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      disabled={state === "saving"}
                                      onClick={() => handleDismissProposal(prop.id)}
                                    >
                                      {t("chat.proposalCancel")}
                                    </Button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ))}

                {sendMutation.isPending ? (
                  <div className="flex items-start">
                    <div className="rounded-card border border-border bg-surface-raised/85 px-3.5 py-2 text-xs text-text-muted">
                      {t("chat.sending")}
                    </div>
                  </div>
                ) : null}
              </div>

              <form onSubmit={handleFormSubmit} className="border-t border-border bg-surface/65 p-3">
                {limitReached ? (
                  <p className="mb-2 text-xs text-danger">{t("chat.limitReached")}</p>
                ) : null}
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    disabled={!isConfigured || limitReached || sendMutation.isPending}
                    placeholder={t("chat.inputPlaceholder")}
                    aria-label={t("chat.inputPlaceholder")}
                    className="max-h-28 min-h-10 flex-1 resize-none rounded-control border border-input-border bg-input-bg px-3.5 py-2 text-sm text-text placeholder:text-text-muted transition-colors focus-visible:border-primary disabled:opacity-60"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!input.trim() || !isConfigured || limitReached || sendMutation.isPending}
                    aria-label={t("chat.send")}
                  >
                    <Send className="size-4" aria-hidden />
                  </Button>
                </div>
              </form>
            </>
          )}
            </section>,
            document.body,
          )
        : null}
    </>
  );
}
