"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { LucideIcon } from "lucide-react";
import {
  MessageCircleQuestion,
  Send,
  Loader2,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { useProjects } from "@/lib/providers/project-provider";
import { usePathname, useSearchParams } from "next/navigation";

// Message role types
type MessageRole = "client" | "admin" | "developer" | "ai";

// Message interface
interface Message {
  id: string;
  role: MessageRole;
  senderName: string;
  content: string;
  createdAt: string;
  read: boolean;
}

// Conversation view props
interface ConversationViewProps {
  projectId: string;
}

function MessageBubble({
  message,
  currentUserRole,
  isCurrentUser,
}: {
  message: Message;
  currentUserRole: string;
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
        <p className={cn("text-sm font-medium", message.role === "client" ? "text-slate-900" : message.role === "admin" ? "text-white" : message.role === "developer" ? "text-white" : "text-slate-900")}>
          {message.senderName}
        </p>
        <p className={cn("mt-1 text-[12px] leading-relaxed", message.role === "client" ? "text-slate-500/70" : message.role === "admin" ? "text-white/80" : message.role === "developer" ? "text-white/80" : "text-slate-400/80")}>
          {message.content}
        </p>
        <p className={cn("mt-1 text-[10px]", message.role === "client" ? "text-slate-500/70" : message.role === "admin" ? "text-violet-300/70" : message.role === "developer" ? "text-violet-300/70" : "text-slate-400/60")}>
          {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
    </div>
  );
}

export function ConversationView({ projectId }: ConversationViewProps) {
  const { ready, projects } = useProjects();
  const project = projects.find((p) => p.id === projectId);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  // Message state
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasViewedConversation, setHasViewedConversation] = useState(false);

  // Fetch messages from the real API
  async function loadMessages() {
    if (!project) return;

    setIsSending(true);

    try {
      const supabase = await import("@/lib/supabase/client").then((m) => m.createSupabaseBrowserClient());
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMessages([]);
        setIsSending(false);
        return;
      }

      // Get profile
      const { data: profile } = await supabase.from("profiles").select("id, role, full_name").eq("id", user.id).single();

      if (!profile) {
        setMessages([]);
        setIsSending(false);
        return;
      }

      setUserRole(profile.role);

      // Check project access and fetch messages
      const { data: projectData, error: projError } = await supabase
        .from("projects")
        .select("user_id, status, assigned_developer_id")
        .eq("id", projectId)
        .maybeSingle();

      if (projError || !projectData) {
        setMessages([]);
        setIsSending(false);
        return;
      }

      const role = profile.role;
      let query: any = supabase.from("project_messages").select("*").eq("project_id", projectId).order("created_at", { ascending: true });

      // Determine what messages user can see based on role
      if (role === "client") {
        // Clients can see messages in their project
        query = query.eq("project_id", projectId);
      } else if (role === "admin") {
        // Admins can see all messages in authorized projects
        const isProjectOwner = projectData.user_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        if (isProjectOwner || isProjectAdmin) {
          // Admins see all messages - no additional filter needed
        } else {
          setMessages([]);
          setIsSending(false);
          return;
        }
      } else if (role === "developer") {
        // Developers can see messages in assigned projects
        const isAssigned = projectData.assigned_developer_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        if (isAssigned || isProjectAdmin) {
          // Developers in assigned projects see all messages
        } else {
          setMessages([]);
          setIsSending(false);
          return;
        }
      }

      const { data: apiMessages, error } = await query;

      if (error) throw error;

      setMessages(apiMessages || []);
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

  // Send message via real API
  async function sendMessage() {
    if (!draft.trim() || isSending) return;

    setIsSending(true);

    try {
      const supabase = await import("@/lib/supabase/client").then((m) => m.createSupabaseBrowserClient());
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setIsSending(false);
        return;
      }

      // Get profile
      const { data: profile } = await supabase.from("profiles").select("id, role, full_name").eq("id", user.id).single();

      if (!profile) {
        setIsSending(false);
        return;
      }

      // Check project access and sending permission
      const { data: projectData, error: projError } = await supabase
        .from("projects")
        .select("user_id, status, assigned_developer_id")
        .eq("id", projectId)
        .maybeSingle();

      if (projError || !projectData) {
        setIsSending(false);
        toast({ title: "Error", description: "Project not found", variant: "error" });
        return;
      }

      const userRole = profile.role;
      let canSend = false;

      if (userRole === "client") {
        // Clients can send messages in their own project
        canSend = projectData.user_id === user.id;
      } else if (userRole === "admin") {
        // Admins can send messages in authorized projects
        const isProjectOwner = projectData.user_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        canSend = isProjectOwner || isProjectAdmin;
      } else if (userRole === "developer") {
        // Developers can send messages in assigned projects
        const isAssigned = projectData.assigned_developer_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        canSend = isAssigned || isProjectAdmin;
      }

      if (!canSend) {
        setIsSending(false);
        toast({ title: "Access denied", description: "You cannot send messages to this project", variant: "error" });
        return;
      }

      // Insert message via supabase directly
      const { error } = await supabase.from("project_messages").insert({
        project_id: projectId,
        sender_id: user.id,
        role: userRole,
        content: draft,
      });

      if (error) throw error;

      // Toast feedback
      toast({
        title: "Message sent",
        description: "Your message has been sent successfully.",
      });

      // Load updated messages
      await loadMessages();
    } catch (error) {
      console.error("Error sending message:", error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "error",
      });
    } finally {
      setIsSending(false);
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
  }

  // Message fetch function - returns messages array, does not set state
  async function fetchMessages(): Promise<Message[]> {
    if (!project) return [];

    try {
      const supabase = await import("@/lib/supabase/client").then((m) => m.createSupabaseBrowserClient());
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return [];

      // Get profile
      const { data: profile } = await supabase.from("profiles").select("id, role, full_name").eq("id", user.id).single();
      if (!profile) return [];

      setUserRole(profile.role);

      // Check project access
      const { data: projectData, error: projError } = await supabase
        .from("projects")
        .select("user_id, status, assigned_developer_id")
        .eq("id", projectId)
        .maybeSingle();

      if (projError || !projectData) return [];

      const role = profile.role;
      let query: any = supabase.from("project_messages").select("*").eq("project_id", projectId).order("created_at", { ascending: true });

      // Determine what messages user can see based on role
      if (role === "client") {
        query = query.eq("project_id", projectId);
      } else if (role === "admin") {
        const isProjectOwner = projectData.user_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        if (!isProjectOwner && !isProjectAdmin) return [];
      } else if (role === "developer") {
        const isAssigned = projectData.assigned_developer_id === user.id;
        const isProjectAdmin = profile.role === "admin";
        if (!isAssigned && !isProjectAdmin) return [];
      }

      const { data: apiMessages, error } = await query;
      if (error) throw error;
      return apiMessages || [];
    } catch (err) {
      console.error("fetchMessages error:", err);
      return [];
    }
  }

  // Mark messages as read when conversation is viewed
  async function markMessagesAsRead() {
    try {
      const supabase = await import("@/lib/supabase/client").then((m) => m.createSupabaseBrowserClient());
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Get all unread messages for this project
      const { data: unreadMessages } = await supabase
        .from("project_messages")
        .select("id")
        .eq("project_id", projectId)
        .neq("sender_id", user.id);

      if (!unreadMessages || unreadMessages.length === 0) return;

      // Mark each as read in message_read_state
      const readStates = unreadMessages.map((msg: any) => ({
        project_id: projectId,
        user_id: user.id,
        message_id: msg.id,
        read_at: new Date().toISOString(),
      }));

      // Insert or update read states
      for (const state of readStates) {
        await supabase
          .from("message_read_state")
          .upsert(state, { onConflict: "project_id,user_id,message_id" });
      }

      // Update unread count
      setUnreadCount(0);
    } catch (err) {
      console.error("markMessagesAsRead error:", err);
    }
  }

  // Fetch unread count for this conversation
  async function fetchUnreadCount() {
    try {
      const supabase = await import("@/lib/supabase/client").then((m) => m.createSupabaseBrowserClient());
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      // Count messages not sent by current user that don't have a read state
      const { count } = await supabase
        .from("project_messages")
        .select("id", { count: "exact", head: true })
        .eq("project_id", projectId)
        .neq("sender_id", user.id);

      // Get already read messages
      const { data: readStates } = await supabase
        .from("message_read_state")
        .select("message_id")
        .eq("project_id", projectId)
        .eq("user_id", user.id);

      const readIds = new Set((readStates || []).map((r: any) => r.message_id));
      const unread = (count || 0) - readIds.size;
      setUnreadCount(Math.max(0, unread));
    } catch (err) {
      console.error("fetchUnreadCount error:", err);
    }
  }

  // Initial load
  useEffect(() => {
    fetchMessages().then(setMessages);
    fetchUnreadCount();
  }, [projectId]);

  // Mark as read when conversation is viewed
  useEffect(() => {
    if (project && ready && messages.length > 0) {
      setHasViewedConversation(true);
      markMessagesAsRead();
    }
  }, [messages.length, project, ready]);

  // Poll for new messages every 3 seconds when tab is visible
  useEffect(() => {
    if (!project || !ready) return;

    let intervalId: NodeJS.Timeout | null = null;
    let latestMessageId: string | null = null;
    let isPaused = false;

    // Run once immediately to set baseline
    fetchMessages().then((msgs) => {
      if (msgs.length > 0) {
        latestMessageId = msgs[msgs.length - 1].id;
      }
    });

    function fetchNewMessages() {
      if (isPaused) return;
      fetchMessages().then((newMessages) => {
        if (newMessages.length === 0) return;

        // Avoid duplicate messages by comparing last ID
        if (latestMessageId && newMessages[newMessages.length - 1].id === latestMessageId) {
          return;
        }

        setMessages((prev) => {
          // Only add messages newer than last known ID
          const lastId = prev[prev.length - 1]?.id;
          if (lastId && newMessages[0].id === lastId) return prev;
          // Prevent adding more than 5 new messages per poll to avoid explosion
          const toAdd = newMessages.filter((_, idx) => idx < 5);
          return [...prev, ...toAdd];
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


  if (!ready || !project) {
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
          title={project.title}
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
                currentUserRole={userRole ?? "client"}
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
                disabled={isSending}
                className="flex-1 rounded-border px-4 py-2 border border-white/[0.1] bg-white/[0.02] text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
                aria-label="Type a message"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || isSending}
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
        title={project.title}
        description="Client discussion and internal team coordination"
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
              currentUserRole={userRole ?? "admin"}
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
                placeholder={userRole === "admin" || userRole === "developer" ? "Internal team message..." : "Type a message…"}
                disabled={isSending}
                className="flex-1 rounded-border px-4 py-2 border border-white/[0.1] bg-white/[0.02] text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
                aria-label="Type a message"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || isSending}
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
              {project.assignedDeveloperName || "Not assigned yet"}
              {project.assignedDeveloperId ? ` (${project.assignedDeveloperId})` : ""}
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