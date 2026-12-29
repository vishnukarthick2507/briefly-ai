"use client";

import { useState, useEffect, useRef } from "react";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, SectionHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";

interface InternalMessage {
  id: string;
  project_id: string;
  sender_id: string;
  recipient_role: string;
  content: string;
  created_at: string;
}

export function InternalMessagesPanel({
  projectId,
  adminMode = false,
}: {
  projectId: string;
  adminMode?: boolean;
}) {
  const querySuffix = adminMode ? "?admin=1" : "?team=1";
  const { toast } = useToast();
  const [messages, setMessages] = useState<InternalMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const res = await fetch(`/api/projects/${projectId}/internal-messages${querySuffix}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        setError(json?.error?.message ?? "Could not load internal messages.");
        return;
      }
      setMessages((json.messages ?? []) as InternalMessage[]);
      setError(null);
    } catch {
      setError("Could not load internal messages.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function send() {
    if (!draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/internal-messages${querySuffix}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: draft }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message ?? "Failed to send.");
      }
      setDraft("");
      await load();
      toast({ title: "Sent", description: "Internal message sent.", variant: "success" });
    } catch (err) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Failed to send.", variant: "error" });
    } finally {
      setSending(false);
    }
  }

  return (
    <Card className="p-4 space-y-3">
      <SectionHeader
        eyebrow="Internal team"
        title="Internal messages"
        description="Visible only to admins and the assigned developer."
      />
      {loading ? (
        <div className="flex items-center gap-2 text-slate-400">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
        </div>
      ) : error ? (
        <p className="text-rose-300 text-sm">{error}</p>
      ) : (
        <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-white/5 bg-white/[0.02] p-3">
          {messages.length === 0 ? (
            <p className="text-sm italic text-slate-500">No internal messages yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="rounded-lg bg-white/5 p-2 text-sm">
                <p className="text-slate-200 whitespace-pre-wrap">{m.content}</p>
                <p className="mt-1 text-[10px] text-slate-500">
                  {new Date(m.created_at).toLocaleString()} · to {m.recipient_role}
                </p>
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Internal team message…"
          className="flex-1 rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-400/30"
          aria-label="Internal message"
        />
        <Button type="submit" disabled={!draft.trim() || sending} className="px-3">
          {sending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
        </Button>
      </form>
    </Card>
  );
}
