"use client";

import { useState, useEffect, useRef } from "react";
import { Code2, Loader2, Send, ShieldCheck, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { ProjectMissing } from "@/components/projects/project-missing";
import { ProjectError } from "@/components/projects/project-error";
import { useProject } from "@/lib/hooks/use-project";

type MessageRole = "client" | "admin" | "developer" | "ai";

interface Message {
  id: string;
  role: MessageRole;
  senderId?: string;
  senderName: string;
  content: string;
  createdAt: string;
  read: boolean;
  deliveryState?: "sending" | "sent" | "failed";
}

interface ProjectMessageRow {
  id: string;
  project_id: string;
  sender_id: string;
  role: "client" | "admin" | "developer";
  sender_name?: string;
  content: string;
  created_at: string;
}

interface DemoMessage {
  id: string;
  role: MessageRole;
  senderName: string;
  content: string;
  createdAt: string;
}

interface ConversationViewProps {
  projectId: string;
  projectTitle?: string;
  assignedDeveloperName?: string | null;
  assignedDeveloperId?: string | null;
  readOnly?: boolean;
  demoMessages?: DemoMessage[];
  adminMode?: boolean;
  /** True when mounted in the authenticated Developer Portal outside client ProjectProvider. */
  externalAccess?: boolean;
}

function RoleIcon({ role }: { role: MessageRole }) {
  if (role === "admin") return <ShieldCheck className="size-3.5 text-violet-300" aria-hidden />;
  if (role === "developer") return <Code2 className="size-3.5 text-emerald-300" aria-hidden />;
  return <User className="size-3.5 text-sky-300" aria-hidden />;
}

function roleBadgeTone(role: MessageRole): "violet" | "green" | "sky" | "neutral" {
  if (role === "admin") return "violet";
  if (role === "developer") return "green";
  if (role === "client") return "sky";
  return "neutral";
}

function roleLabel(role: MessageRole): string {
  if (role === "admin") return "Admin";
  if (role === "developer") return "Developer";
  if (role === "client") return "Client";
  return "Briefly AI";
}

function MessageBubble({
  message,
  isCurrentUser,
  onRetry,
}: {
  message: Message;
  isCurrentUser: boolean;
  onRetry?: (message: Message) => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-col max-w-[85%] rounded-2xl border p-3.5 transition",
        message.deliveryState === "failed"
          ? "ml-auto border-rose-400/40 bg-rose-500/10"
          : isCurrentUser
            ? "ml-auto border-violet-400/30 bg-violet-500/15"
            : message.role === "developer"
              ? "mr-auto border-emerald-400/20 bg-emerald-500/[0.08]"
              : message.role === "admin"
                ? "mr-auto border-violet-400/20 bg-white/[0.04]"
                : "mr-auto border-sky-400/20 bg-sky-500/[0.08]",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <RoleIcon role={message.role} />
        <span className="text-xs font-semibold text-white">{message.senderName}</span>
        <Badge tone={roleBadgeTone(message.role)}>{roleLabel(message.role)}</Badge>
        <span
          className="text-[10px] text-slate-400"
          // The server cannot know the reader's time zone, so the browser sets this text.
          suppressHydrationWarning
        >
          {new Date(message.createdAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-100">
        {message.content}
      </p>
      {message.deliveryState === "sending" ? (
        <span className="mt-1.5 text-[10px] text-slate-400">Sending…</span>
      ) : message.deliveryState === "failed" ? (
        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-rose-300">
          <span>Failed to send</span>
          {onRetry ? (
            <button
              type="button"
              onClick={() => onRetry(message)}
              className="underline hover:text-rose-200"
            >
              Retry
            </button>
          ) : null}
        </div>
      ) : isCurrentUser ? (
        <span className="mt-1 text-right text-[10px] text-slate-400/80">Sent</span>
      ) : null}
    </div>
  );
}

export function ConversationView({
  projectId,
  projectTitle,
  assignedDeveloperName,
  assignedDeveloperId,
  readOnly,
  demoMessages,
  adminMode = false,
  externalAccess = false,
}: ConversationViewProps) {
  const { project, ready, error, reload } = useProject(
    demoMessages || adminMode || externalAccess ? null : projectId,
  );
  const canLoadConversation = adminMode || externalAccess || Boolean(project);
  const resolvedTitle = projectTitle ?? project?.title;
  const [resolvedDevName, setResolvedDevName] = useState<string | null>(
    assignedDeveloperName ?? project?.assignedDeveloperName ?? null,
  );
  void assignedDeveloperId;
  const { toast } = useToast();

  const [messages, setMessages] = useState<Message[]>(() =>
    demoMessages && demoMessages.length > 0
      ? demoMessages.map((m) => ({
          id: m.id,
          role: m.role,
          senderId: undefined,
          senderName: m.senderName,
          content: m.content,
          createdAt: m.createdAt,
          read: true,
        }))
      : [],
  );
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!(demoMessages && demoMessages.length > 0));
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const querySuffix = adminMode ? "?admin=1" : externalAccess ? "?team=1" : "";

  function mapRow(row: ProjectMessageRow, viewerId: string | null): Message {
    const fallbackName =
      row.role === "admin"
        ? "Admin team"
        : row.role === "developer"
          ? resolvedDevName || "Developer team"
          : "Client";
    const senderName =
      row.sender_id === viewerId
        ? "You"
        : row.sender_name || fallbackName;
    return {
      id: row.id,
      role: row.role,
      senderId: row.sender_id,
      senderName,
      content: row.content,
      createdAt: row.created_at,
      read: true,
    };
  }

  async function fetchMessagesData(): Promise<{
    messages: ProjectMessageRow[];
    role: string | null;
    userId: string | null;
    assignedDeveloperName: string | null;
    readMessageIds: string[];
  }> {
    const res = await fetch(`/api/projects/${projectId}/messages${querySuffix}`, {
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(
        typeof json?.error === "string"
          ? json.error
          : json?.error?.message ?? "Failed to load messages.",
      );
    }
    return {
      messages: (json.messages ?? []) as ProjectMessageRow[],
      role: (json.role ?? null) as string | null,
      userId: (json.userId ?? null) as string | null,
      assignedDeveloperName: (json.assignedDeveloperName ?? null) as string | null,
      readMessageIds: (json.readMessageIds ?? []) as string[],
    };
  }

  async function loadMessages(scroll = false) {
    if (!canLoadConversation) return;
    try {
      const data = await fetchMessagesData();
      setUserRole(data.role);
      setCurrentUserId(data.userId);
      setReadIds(data.readMessageIds);
      if (data.assignedDeveloperName) setResolvedDevName(data.assignedDeveloperName);
      setMessages(data.messages.map((row) => mapRow(row, data.userId)));
      if (scroll) {
        window.setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 50);
      }
    } catch (error) {
      console.error("Error loading messages:", error);
    }
  }

  async function sendMessage(retryTarget?: Message) {
    const text = (retryTarget ? retryTarget.content : draft).trim();
    if (readOnly || !text || isSending) return;
    setIsSending(true);
    const tempId = retryTarget?.id ?? `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    if (retryTarget) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, deliveryState: "sending" } : m)),
      );
    } else {
      const optimistic: Message = {
        id: tempId,
        role: ((userRole as MessageRole) || (adminMode ? "admin" : externalAccess ? "developer" : "client")),
        senderId: currentUserId ?? undefined,
        senderName: "You",
        content: text,
        createdAt: new Date().toISOString(),
        read: true,
        deliveryState: "sending",
      };
      setMessages((prev) => [...prev, optimistic]);
      setDraft("");
    }

    try {
      const res = await fetch(`/api/projects/${projectId}/messages${querySuffix}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          typeof json?.error === "string"
            ? json.error
            : json?.error?.message ?? "Failed to send message.",
        );
      }
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      await loadMessages(true);
    } catch (error) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, deliveryState: "failed" } : m)),
      );
      toast({
        title: "Message not sent",
        description: error instanceof Error ? error.message : "Tap Retry to send again.",
        variant: "error",
      });
    } finally {
      setIsSending(false);
    }
  }

  async function markMessagesAsRead(
    messagesList: Message[],
    viewerId: string | null,
    existingReadIds: string[],
  ) {
    if (!viewerId) return [];
    const unreadIds = messagesList
      .filter((m) => m.senderId && m.senderId !== viewerId && !existingReadIds.includes(m.id))
      .map((m) => m.id);
    if (unreadIds.length === 0) return [];
    try {
      const res = await fetch(`/api/projects/${projectId}/messages/read${querySuffix}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIds: unreadIds }),
      });
      if (!res.ok) return [];
      return unreadIds;
    } catch {
      return [];
    }
  }

  useEffect(() => {
    let active = true;
    if (!canLoadConversation || (demoMessages && demoMessages.length > 0)) {
      const first = window.setTimeout(() => setInitialLoading(false), 0);
      return () => {
        active = false;
        window.clearTimeout(first);
      };
    }

    async function initial() {
      try {
        const data = await fetchMessagesData();
        if (!active) return;
        setUserRole(data.role);
        setCurrentUserId(data.userId);
        setReadIds(data.readMessageIds);
        if (data.assignedDeveloperName) setResolvedDevName(data.assignedDeveloperName);
        const mapped = data.messages.map((row) => mapRow(row, data.userId));
        setMessages(mapped);
        setUnreadCount(
          mapped.filter(
            (m) => m.senderId && m.senderId !== data.userId && !data.readMessageIds.includes(m.id),
          ).length,
        );
      } catch (err) {
        console.error("initialLoad messages error:", err);
      } finally {
        if (active) setInitialLoading(false);
      }
    }

    void initial();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, canLoadConversation, adminMode, externalAccess]);

  useEffect(() => {
    if (!canLoadConversation || messages.length === 0 || !currentUserId) return;
    if (demoMessages && demoMessages.length > 0) return;
    let active = true;
    async function markRead() {
      const marked = await markMessagesAsRead(messages, currentUserId, readIds);
      if (active && marked.length > 0) {
        setReadIds((prev) => Array.from(new Set([...prev, ...marked])));
        setUnreadCount(0);
      }
    }
    void markRead();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length, currentUserId, canLoadConversation]);

  // Poll every 3 seconds when tab is visible so Client, Team, and Admin stay in sync.
  useEffect(() => {
    if (!canLoadConversation || (demoMessages && demoMessages.length > 0)) return;
    let paused = false;

    const timer = setInterval(() => {
      if (paused || document.visibilityState !== "visible") return;
      void fetchMessagesData()
        .then((data) => {
          setUserRole(data.role);
          setCurrentUserId(data.userId);
          if (data.assignedDeveloperName) setResolvedDevName(data.assignedDeveloperName);
          const mapped = data.messages.map((row) => mapRow(row, data.userId));
          setMessages((prev) => {
            if (
              prev.length === mapped.length &&
              prev[prev.length - 1]?.id === mapped[mapped.length - 1]?.id
            ) {
              return prev;
            }
            return mapped;
          });
        })
        .catch(() => {
          // Silent background poll retry on next tick.
        });
    }, 3000);

    function onVisibility() {
      paused = document.visibilityState !== "visible";
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, canLoadConversation, adminMode, externalAccess]);

  if (!ready) {
    return (
      <Card className="flex min-h-[260px] items-center justify-center p-6 text-slate-400">
        <Loader2 className="mr-2 size-5 animate-spin text-violet-400" aria-hidden />
        Loading conversation…
      </Card>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[260px] items-center justify-center p-6">
        <ProjectError error={error} onRetry={reload} />
      </div>
    );
  }

  if (!project && !adminMode && !externalAccess) {
    return (
      <div className="flex min-h-[260px] items-center justify-center p-6">
        <ProjectMissing />
      </div>
    );
  }

  const effectiveDevName = assignedDeveloperName ?? resolvedDevName ?? project?.assignedDeveloperName;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.02] px-5 py-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-violet-300">
            Shared project conversation
          </p>
          <h3 className="mt-0.5 text-base font-semibold text-white">
            {resolvedTitle ?? "Project conversation"}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {effectiveDevName
              ? `Client, ${effectiveDevName}, and Admin share this live thread.`
              : "Client and Admin conversation. Once accepted, the assigned team joins this thread."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {effectiveDevName ? (
            <Badge tone="green" dot>
              {effectiveDevName}
            </Badge>
          ) : null}
          {unreadCount > 0 ? <Badge tone="violet">{unreadCount} new</Badge> : null}
        </div>
      </div>

      <div className="max-h-[460px] min-h-[220px] space-y-3 overflow-y-auto p-5" role="list">
        {initialLoading ? (
          <div className="flex items-center justify-center py-12 text-sm text-slate-400">
            <Loader2 className="mr-2 size-4 animate-spin text-violet-400" aria-hidden />
            Loading messages…
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
            <p className="text-sm text-slate-300">No messages yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Start the conversation below. Updates appear automatically every few seconds.
            </p>
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              onRetry={(m) => void sendMessage(m)}
              isCurrentUser={Boolean(
                (currentUserId && message.senderId === currentUserId) ||
                  (!currentUserId && userRole && message.role === userRole),
              )}
            />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="border-t border-white/[0.06] bg-white/[0.015] p-4"
      >
        <div className="flex gap-2.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              readOnly
                ? "Read-only conversation"
                : userRole === "admin"
                  ? "Reply as Admin…"
                  : userRole === "developer"
                    ? "Reply as assigned developer team…"
                    : "Message your assigned team…"
            }
            disabled={isSending || Boolean(readOnly)}
            className="flex-1 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-violet-400/50 focus:outline-none focus:ring-2 focus:ring-violet-400/20"
            aria-label="Type a message"
          />
          <Button
            type="submit"
            disabled={!draft.trim() || isSending || Boolean(readOnly)}
            loading={isSending}
            leftIcon={<Send className="size-4" aria-hidden />}
          >
            Send
          </Button>
        </div>
      </form>
    </Card>
  );
}
