"use client";

import { useState, useEffect, useRef } from "react";
import {
  MessageCircleQuestion,
  Loader2,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { useProjects } from "@/lib/providers/project-provider";

// Message role types
type MessageRole = "client" | "admin" | "developer" | "ai";

// Message interface
interface Message {
  id: string;
  role: MessageRole;
  senderId?: string;
  senderName: string;
  content: string;
  createdAt: string;
  read: boolean;
}

interface ProjectMessageRow {
  id: string;
  project_id: string;
  sender_id: string;
  role: "client" | "admin" | "developer";
  content: string;
  created_at: string;
}

// Conversation view props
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
}

function MessageBubble({
  message,
  isCurrentUser,
}: {
  message: Message;
  isCurrentUser: boolean;
}) {
  return (
    <div
      key={message.id}
      className={cn(
        "flex items-start gap-3 rounded-xl p-4 mb-2",
        "transition-all duration-200",
        isCurrentUser ? "ml-auto" : "mr-auto"
      )}
    >
      <div className="flex-shrink-0">
        <Badge
          tone={message.role === "admin" ? "violet" : message.role === "developer" ? "violet" : "amber"}
          className="size-3"
        >
          {message.role === "admin"
            ? <UserCheck className="size-3" aria-hidden />
            : message.role === "developer"
              ? <UserCheck className="size-3" aria-hidden />
              : message.role === "client"
                ? <MessageCircleQuestion className="size-3" aria-hidden />
                : <MessageCircleQuestion className="size-3" aria-hidden />}
        </Badge>
      </div>
      <div className="flex-1 min-w-0">
        <p className={cn("text-sm font-medium", message.role === "client" ? "text-slate-100" : "text-white")}>
          {message.senderName}
        </p>
        <p className={cn("mt-1 text-[12px] leading-relaxed", message.role === "client" ? "text-slate-200/90" : "text-white/80")}>
          {message.content}
        </p>
        <p className={cn("mt-1 text-[10px]", message.role === "client" ? "text-slate-400/80" : "text-violet-300/70")}>
          {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}

export function ConversationView({ projectId, projectTitle, assignedDeveloperName, assignedDeveloperId, readOnly, demoMessages, adminMode = false }: ConversationViewProps) {
  const { ready, projects } = useProjects();
  const project = projects.find((p) => p.id === projectId);
  const canLoadConversation = adminMode || Boolean(project);
  const resolvedTitle = projectTitle ?? project?.title;
  const resolvedDeveloperName = assignedDeveloperName ?? project?.assignedDeveloperName;
  void assignedDeveloperId;
  const { toast } = useToast();

  // Message state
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  function mapRow(row: ProjectMessageRow, viewerId: string | null): Message {
    const senderName =
      row.sender_id === viewerId
        ? "You"
        : row.role === "admin"
          ? "Admin team"
          : row.role === "developer"
            ? "Developer"
            : "Client";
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

  async function fetchMessagesData(): Promise<{ messages: ProjectMessageRow[]; role: string | null; userId: string | null; readMessageIds: string[] }> {
    const res = await fetch(`/api/projects/${projectId}/messages${adminMode ? "?admin=1" : ""}`, { cache: "no-store" });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      throw new Error(typeof json?.error === "string" ? json.error : "Failed to load messages.");
    }
    return {
      messages: (json.messages ?? []) as ProjectMessageRow[],
      role: (json.role ?? null) as string | null,
      userId: (json.userId ?? null) as string | null,
      readMessageIds: (json.readMessageIds ?? []) as string[],
    };
  }

  // Load messages and update all conversation state (used after sending)
  async function loadMessages() {
    if (!canLoadConversation) return;
    setIsSending(true);
    try {
      const data = await fetchMessagesData();
      setUserRole(data.role);
      setCurrentUserId(data.userId);
      setReadIds(data.readMessageIds);
      setMessages(data.messages.map((row) => mapRow(row, data.userId)));
    } catch (error) {
      console.error("Error loading messages:", error);
      toast({
        title: "Error",
        description: "Failed to load messages. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSending(false);
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
  }

  // Send message via the server API (cookie session)
  async function sendMessage() {
    if (readOnly) return;
    if (!draft.trim() || isSending) return;
    setIsSending(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/messages${adminMode ? "?admin=1" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(
          typeof json?.error === "string"
            ? json.error
            : json?.error?.message ?? "Failed to send message. Please try again.",
        );
      }
      setDraft("");
      toast({
        title: "Message sent",
        description: "Your message has been sent successfully.",
      });
      await loadMessages();
    } catch (error) {
      console.error("Error sending message:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error && error.message
            ? error.message
            : "Failed to send message. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSending(false);
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
  }

  // Message fetch function - returns messages array, does not set messages state
  async function fetchMessages(): Promise<Message[]> {
    if (!canLoadConversation) return [];
    try {
      const data = await fetchMessagesData();
      setUserRole(data.role);
      setCurrentUserId(data.userId);
      setReadIds(data.readMessageIds);
      return data.messages.map((row) => mapRow(row, data.userId));
    } catch (err) {
      console.error("fetchMessages error:", err);
      return [];
    }
  }

  // Mark messages as read via the API
  async function markMessagesAsRead(messagesList: Message[], viewerId: string | null, existingReadIds: string[]) {
    try {
      if (!viewerId) return [];
      const unreadIds = messagesList
        .filter((m) => m.senderId && m.senderId !== viewerId && !existingReadIds.includes(m.id))
        .map((m) => m.id);
      if (unreadIds.length === 0) return [];
      const res = await fetch(`/api/projects/${projectId}/messages/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIds: unreadIds }),
      });
      if (!res.ok) return [];
      return unreadIds;
    } catch (err) {
      console.error("markMessagesAsRead error:", err);
      return [];
    }
  }

  // Initial load
  useEffect(() => {
    let active = true;
    if (!canLoadConversation) {
      return () => {
        active = false;
      };
    }
    if (demoMessages && demoMessages.length > 0) {
      return () => {
        active = false;
      };
    }
    async function initialLoad() {
      try {
        const data = await fetchMessagesData();
        if (!active) return;
        const mapped = data.messages.map((row) => mapRow(row, data.userId));
        setUserRole(data.role);
        setCurrentUserId(data.userId);
        setReadIds(data.readMessageIds);
        setMessages(mapped);
        setUnreadCount(
          mapped.filter((m) => m.senderId && m.senderId !== data.userId && !data.readMessageIds.includes(m.id)).length,
        );
      } catch (err) {
        console.error("fetchMessages error:", err);
      }
    }
    void initialLoad();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, project]);

  // Mark as read when conversation is viewed
  useEffect(() => {
    if (!canLoadConversation || !ready || messages.length === 0 || !currentUserId) return;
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
  }, [messages.length, project, ready, currentUserId]);

  // Poll for new messages every 3 seconds when tab is visible
  useEffect(() => {
    if (!canLoadConversation || !ready || (demoMessages && demoMessages.length > 0)) return;

    let intervalId: NodeJS.Timeout | null = null;
    let latestMessageId: string | null = null;
    let isPaused = false;

    // Run once immediately to set baseline
    void (async () => {
      const msgs = await fetchMessages();
      if (msgs.length > 0) {
        latestMessageId = msgs[msgs.length - 1].id;
      }
    })();

    function fetchNewMessages() {
      if (isPaused) return;
      fetchMessages().then((newMessages) => {
        if (newMessages.length === 0) return;

        // Avoid duplicate messages by comparing last ID
        if (latestMessageId && newMessages[newMessages.length - 1].id === latestMessageId) {
          return;
        }

        setMessages((prev) => {
          // Only add messages that are not already shown (avoid duplicate keys)
          const existingIds = new Set(prev.map((m) => m.id));
          const fresh = newMessages.filter((m) => !existingIds.has(m.id));
          if (fresh.length === 0) return prev;
          // Prevent adding more than 5 new messages per poll to avoid explosion
          return [...prev, ...fresh.slice(0, 5)];
        });

        // Update latest message ID for next poll
        if (newMessages.length > 0) {
          latestMessageId = newMessages[newMessages.length - 1].id;
        }
      }).catch((err) => {
        console.error("Polling error:", err);
        // Don't break conversation on polling error
      });
    }

    // Start polling interval
    intervalId = setInterval(fetchNewMessages, 3000);

    // Tab visibility change listener - pause/resume polling
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        isPaused = false;
        // Polling already running, just resume
      } else {
        isPaused = true;
        // Polling is paused
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [project, ready]);


  if (!ready || (!project && !adminMode)) {
    return (
      <div className="min-h-[500px] flex items-center justify-center">
        <Loader2 className="h-16 w-16 text-violet-400/60" aria-hidden />
        <p className="mt-4 text-slate-500">Loading conversation…</p>
      </div>
    );
  }

  // Client conversation view (no internal chat)
  if (userRole === "client") {
    return (
      <div className="min-h-[500px]">
        <SectionHeader
          eyebrow="Client conversation"
          title={resolvedTitle ?? "Project conversation"}
          description="Project discussion with our team"
          action={
            <Badge
              tone="violet"
              className="ml-2"
            >{unreadCount}</Badge>
          }
        />

        <Card className="p-4">
          <div className="conversation-messages space-y-4" role="list">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isCurrentUser={message.role === (userRole ?? "client")}
              />
            ))}

            {/* No more messages indicator */}
            {messages.length === 0 && (
              <p className="text-slate-400/70 text-sm italic">No messages yet</p>
            )}
          </div>
        </Card>

        {/* Message input */}
        <Card className="p-4 border-t border-white/[0.05]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="space-y-3"
          >
            <div className="flex gap-3">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Type a message…"
                disabled={isSending || !!readOnly}
                className="flex-1 rounded-border px-4 py-2 border border-white/[0.1] bg-white/[0.02] text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
                aria-label="Type a message"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || isSending || !!readOnly}
                className="rounded-border py-2 px-4"
              >
                {isSending ? "Sending…" : "Send"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  // Admin/developer sees conversation
  return (
    <div className="min-h-[500px]">
      <SectionHeader
        eyebrow="Project conversation"
        title={resolvedTitle ?? "Project conversation"}
        description="Client discussion with the project team"
        action={
          <Badge
            tone="violet"
            className="ml-2"
          >{unreadCount}</Badge>
        }
      />

      <Card className="p-4 space-y-4">
        {/* Client Conversation Section */}
        <h3 className="text-sm font-semibold text-white mb-2">Client conversation</h3>
        <p className="text-slate-400/70 text-sm mb-3">
          Messages between you, the client, and assigned developer
        </p>

        <div className="conversation-messages space-y-4" role="list">
          {messages.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              isCurrentUser={message.role === (userRole ?? "admin")}
            />
          ))}

          {/* No more messages */}
          {messages.length === 0 && (
            <p className="text-slate-400/70 text-sm italic">No messages yet</p>
          )}
        </div>

        {/* Message input area */}
        <Card className="p-4 border-t border-white/[0.05]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (userRole === "admin" || userRole === "developer") {
                sendMessage();
              } else {
                sendMessage();
              }
            }}
            className="space-y-3"
          >
            <div className="flex gap-3">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={userRole === "admin" || userRole === "developer" ? "Type a message to the client…" : "Type a message…"}
                disabled={isSending || !!readOnly}
                className="flex-1 rounded-border px-4 py-2 border border-white/[0.1] bg-white/[0.02] text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
                aria-label="Type a message"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || isSending || !!readOnly}
                className="rounded-border py-2 px-4"
              >
                {isSending ? "Sending…" : "Send"}
              </Button>
            </div>
          </form>
        </Card>

        {/* Developer assignment info */}
        {userRole === "admin" && (
          <div className="mt-4 p-3 rounded-xl border border-violet-500/20 bg-violet-500/05">
            <p className="text-xs font-medium uppercase tracking-[0.1em] text-violet-300/80">
              Assigned developer
            </p>
            <p className="mt-1 text-slate-300">
              {resolvedDeveloperName || "Not assigned yet"}
            </p>
            <p className="mt-2 text-violet-300/50 text-xs">
              Assign a developer to enable client delegation.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}