import { ExternalLink, ImagePlus, MessageSquare, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ApiError } from "@/shared/api/client";
import { cn } from "@/shared/lib/cn";
import { Button } from "@/shared/ui/button";
import { StatusBadge } from "@/shared/ui/StatusBadge";
import {
  type ApplyProposalInput,
  type ChatApplicationLink,
  type ChatProposedChange,
  type ChatSource,
  PartialProposalError,
  useApplyProposedChange,
  useChatUsage,
  useSendChatMessage,
} from "./api";
import { buildHistoryForRequest } from "./helpers";
import {
  ALLOWED_IMAGE_MIMES,
  MAX_CHAT_IMAGES,
  prepareChatImage,
  type PreparedChatImage,
} from "./imageUpload";
import { ProposalCard, type ProposalCardState } from "./ProposalCard";

const CONSENT_STORAGE_KEY = "jobjum.chat.consent.v1";

interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  historyContent?: string;
  images?: Array<{ id: string; previewUrl: string; name: string }>;
  source?: ChatSource;
  links?: ChatApplicationLink[];
  proposals?: ChatProposedChange[];
  isError?: boolean;
}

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
  const [pendingImages, setPendingImages] = useState<PreparedChatImage[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [proposalStates, setProposalStates] = useState<Record<string, ProposalCardState>>({});
  const [createdAppIds, setCreatedAppIds] = useState<Record<string, string>>({});

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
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
    setCreatedAppIds({});
    setPendingImages([]);
    setImageError(null);
  };

  const mapImageError = (code: string) => {
    if (code === "unsupported_type") return t("chat.imageErrorType");
    if (code === "too_large") return t("chat.imageErrorSize");
    return t("chat.imageErrorRead");
  };

  const addFiles = async (files: FileList | File[]) => {
    setImageError(null);
    const list = Array.from(files);
    if (list.length === 0) return;

    const remainingSlots = MAX_CHAT_IMAGES - pendingImages.length;
    if (remainingSlots <= 0) {
      setImageError(t("chat.imageErrorLimit"));
      return;
    }

    const toProcess = list.slice(0, remainingSlots);
    if (list.length > remainingSlots) {
      setImageError(t("chat.imageErrorLimit"));
    }

    const prepared: PreparedChatImage[] = [];
    for (const file of toProcess) {
      try {
        const item = await prepareChatImage(file, nextMessageId("img"));
        prepared.push(item);
      } catch (err) {
        const code = err instanceof Error ? err.message : "read_failed";
        setImageError(mapImageError(code));
      }
    }
    if (prepared.length > 0) {
      setPendingImages((prev) => [...prev, ...prepared].slice(0, MAX_CHAT_IMAGES));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      void addFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void addFiles(files);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (!consented || !isConfigured || limitReached || sendMutation.isPending) return;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void addFiles(e.dataTransfer.files);
    }
  };

  const handleRemovePendingImage = (id: string) => {
    setPendingImages((prev) => prev.filter((img) => img.id !== id));
    setImageError(null);
  };

  const submitMessage = (text: string, attachedImages: PreparedChatImage[] = []) => {
    const trimmed = text.trim();
    if ((!trimmed && attachedImages.length === 0) || sendMutation.isPending || !isConfigured || limitReached) return;

    const history = buildHistoryForRequest(
      messages
        .filter((m) => !m.isError)
        .map((m) => ({ role: m.role, content: m.historyContent ?? m.content })),
    );

    const imageNote =
      attachedImages.length > 0 ? t("chat.imageHistoryNote", { count: attachedImages.length }) : "";
    const historyText = trimmed
      ? imageNote
        ? `${trimmed} ${imageNote}`
        : trimmed
      : imageNote;

    const userMsg: ChatMessageItem = {
      id: nextMessageId("u"),
      role: "user",
      content: trimmed,
      historyContent: historyText,
      images: attachedImages.map((img) => ({
        id: img.id,
        previewUrl: img.previewUrl,
        name: img.name,
      })),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setPendingImages([]);
    setImageError(null);

    sendMutation.mutate(
      {
        message: trimmed,
        history,
        images:
          attachedImages.length > 0
            ? attachedImages.map((img) => ({
                mimeType: img.mimeType,
                dataBase64: img.dataBase64,
              }))
            : undefined,
      },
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
                : err instanceof ApiError &&
                    err.status === 400 &&
                    err.message.toLowerCase().includes("image analysis")
                  ? t("chat.errorVisionUnsupported")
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
    submitMessage(input, pendingImages);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitMessage(input, pendingImages);
    }
  };

  const handleConfirmProposal = (confirmInput: ApplyProposalInput) => {
    const proposalId = confirmInput.proposal.id;
    setProposalStates((prev) => ({ ...prev, [proposalId]: "saving" }));
    applyProposal.mutate(confirmInput, {
      onSuccess: (res) => {
        if (res.createdApplicationId) {
          setCreatedAppIds((prev) => ({ ...prev, [proposalId]: res.createdApplicationId! }));
        }
        setProposalStates((prev) => ({ ...prev, [proposalId]: "saved" }));
      },
      onError: (err) => {
        if (err instanceof PartialProposalError) {
          setCreatedAppIds((prev) => ({ ...prev, [proposalId]: err.createdApplicationId }));
          setProposalStates((prev) => ({ ...prev, [proposalId]: "partial_interview_error" }));
          return;
        }
        setProposalStates((prev) => ({ ...prev, [proposalId]: "error" }));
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

  const canSend =
    (Boolean(input.trim()) || pendingImages.length > 0) &&
    isConfigured &&
    !limitReached &&
    !sendMutation.isPending;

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
              onDragOver={(e) => {
                e.preventDefault();
                if (!dragActive) setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={cn(
                "jj-glass-elevated fixed inset-0 z-50 flex flex-col overflow-hidden text-text",
                "sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(640px,calc(100dvh-5rem))] sm:w-[400px] sm:rounded-frame sm:border sm:border-border",
                dragActive && "ring-2 ring-primary",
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
                            "max-w-[88%] space-y-2 rounded-card px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words",
                            msg.role === "user"
                              ? "bg-gradient-to-r from-cta-from to-cta-to text-cta-foreground shadow-xs"
                              : msg.isError
                                ? "border border-danger/30 bg-status-closed-bg text-status-closed-fg"
                                : "border border-border bg-surface-raised/85 text-text",
                          )}
                        >
                          {msg.images && msg.images.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.images.map((img) => (
                                <img
                                  key={img.id}
                                  src={img.previewUrl}
                                  alt={img.name}
                                  className="max-h-32 max-w-full rounded-control border border-white/20 object-cover"
                                />
                              ))}
                            </div>
                          ) : null}
                          {msg.content ? <div>{msg.content}</div> : null}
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
                            {msg.proposals.map((prop) => (
                              <ProposalCard
                                key={prop.id}
                                proposal={prop}
                                state={proposalStates[prop.id] ?? "pending"}
                                createdApplicationId={createdAppIds[prop.id]}
                                onConfirm={handleConfirmProposal}
                                onDismiss={handleDismissProposal}
                              />
                            ))}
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
                    {imageError ? <p className="mb-2 text-xs text-danger">{imageError}</p> : null}
                    {pendingImages.length > 0 ? (
                      <div className="mb-2 flex flex-wrap gap-2">
                        {pendingImages.map((img) => (
                          <div
                            key={img.id}
                            className="relative size-14 overflow-hidden rounded-control border border-border bg-surface-raised"
                          >
                            <img src={img.previewUrl} alt={img.name} className="size-full object-cover" />
                            <button
                              type="button"
                              onClick={() => handleRemovePendingImage(img.id)}
                              aria-label={t("chat.removeImage")}
                              className="absolute top-0.5 right-0.5 flex size-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                            >
                              <X className="size-3" aria-hidden />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    <div className="flex items-end gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept={ALLOWED_IMAGE_MIMES.join(",")}
                        multiple
                        className="sr-only"
                        onChange={handleFileChange}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={!isConfigured || limitReached || sendMutation.isPending || pendingImages.length >= MAX_CHAT_IMAGES}
                        onClick={() => fileInputRef.current?.click()}
                        aria-label={t("chat.attachImage")}
                        title={t("chat.attachImage")}
                      >
                        <ImagePlus className="size-4" aria-hidden />
                      </Button>
                      <textarea
                        ref={inputRef}
                        rows={1}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        onPaste={handlePaste}
                        disabled={!isConfigured || limitReached || sendMutation.isPending}
                        placeholder={t("chat.inputPlaceholder")}
                        aria-label={t("chat.inputPlaceholder")}
                        className="max-h-28 min-h-10 flex-1 resize-none rounded-control border border-input-border bg-input-bg px-3.5 py-2 text-sm text-text placeholder:text-text-muted transition-colors focus-visible:border-primary disabled:opacity-60"
                      />
                      <Button
                        type="submit"
                        size="icon"
                        disabled={!canSend}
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
