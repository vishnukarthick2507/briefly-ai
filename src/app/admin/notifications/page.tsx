"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatDateTime } from "@/lib/utils";

interface NotificationRow {
  id: string;
  type: string;
  recipient_email: string;
  subject: string;
  status: string;
  provider: string | null;
  attempts: number;
  last_error: string | null;
  created_at: string;
  sent_at: string | null;
}

function Timestamp({ value }: { value: string | null }) {
  if (!value) return <span className="text-slate-500">—</span>;
  return (
    <time dateTime={value} title={value} className="whitespace-nowrap text-slate-300">
      {formatDateTime(value)}
    </time>
  );
}

export default function AdminNotificationsPage() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    setError(null);
    fetch("/api/admin/notifications", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) setError(json?.error?.message ?? "Could not load notifications.");
        else setRows(json.data as NotificationRow[]);
      })
      .catch(() => setError("Could not load notifications."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch("/api/admin/notifications", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) setError(json?.error?.message ?? "Could not load notifications.");
        else setRows(json.data as NotificationRow[]);
      })
      .catch(() => setError("Could not load notifications."))
      .finally(() => setLoading(false));
  }, []);

  async function retry(id: string) {
    setBusyId(id);
    try {
      await fetch(`/api/admin/notifications/${id}/retry`, { method: "POST" });
      await load();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-white">Email delivery</h1>
          <p className="text-sm text-slate-400">
            Provider delivery records. Only confirmed provider responses are marked sent.
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin" className="text-violet-300 hover:underline">
            Review queue
          </Link>
          <Link href="/admin/registered-users" className="text-violet-300 hover:underline">
            Registered users
          </Link>
        </div>
      </div>
      {loading ? <p className="text-slate-400">Loading…</p> : null}
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}
      {!loading && !error ? (
        <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[760px] text-xs sm:text-sm">
            <thead className="bg-white/5 text-slate-300">
              <tr>
                <th className="p-2 text-left">Type</th>
                <th className="p-2 text-left">Recipient</th>
                <th className="p-2 text-left">Subject</th>
                <th className="p-2 text-left">Status</th>
                <th className="p-2 text-left">Attempts</th>
                <th className="p-3 text-left whitespace-nowrap">Created (UTC)</th>
                <th className="p-3 text-left whitespace-nowrap">Sent (UTC)</th>
                <th className="p-2 text-left">Error</th>
                <th className="p-2 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-white/5">
                  <td className="p-2 text-white">{row.type}</td>
                  <td className="p-2 break-words text-slate-300">{row.recipient_email}</td>
                  <td className="p-2 break-words text-slate-300">{row.subject}</td>
                  <td className="p-2 text-slate-300">{row.status}</td>
                  <td className="p-2 text-slate-400">{row.attempts}</td>
                  <td className="p-2">
                    <Timestamp value={row.created_at} />
                  </td>
                  <td className="p-2">
                    <Timestamp value={row.sent_at} />
                  </td>
                  <td className="max-w-[180px] whitespace-normal break-words p-2 text-slate-500">
                    {row.last_error ?? "—"}
                  </td>
                  <td className="p-2">
                    {row.status !== "sent" ? (
                      <button
                        type="button"
                        onClick={() => void retry(row.id)}
                        disabled={busyId === row.id}
                        className="text-violet-300 hover:underline disabled:opacity-50"
                      >
                        Retry
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-500">
                    No notifications yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
