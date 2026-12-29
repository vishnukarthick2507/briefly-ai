"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface Client {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  projectCount: number;
}

export default function AdminClientsPage() {
  const router = useRouter();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function fetchClients() {
      try {
        const res = await fetch(
          `/api/admin/clients?search=${encodeURIComponent(search || "")}&page=${page}&pageSize=${pageSize}`,
          { cache: "no-store", signal: controller.signal },
        );
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.success) {
          setError(json?.error?.message ?? "Could not load clients.");
        } else {
          setClients(json.data.clients as Client[]);
          setTotalPages(json.data.totalPages ?? 1);
          setTotal(json.data.total ?? 0);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Could not load clients.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchClients();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [search, page, pageSize]);

  const handleViewDetails = (clientId: string) => {
    router.push(`/admin/clients/${clientId}`);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <p className="text-slate-400">Loading clients…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Client Directory</h1>
          <p className="text-sm text-slate-400">
            Manage all registered clients and view their project history.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email…"
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-violet-400/30"
            aria-label="Search clients"
          />
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="rounded-xl border border-white/10 bg-white/5 px-2 py-1 text-white"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm text-slate-400">
        <span>Total clients: {total}</span>
        <span>•</span>
        <span>Page {page} of {totalPages}</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/5">
        <table className="min-w-full text-sm">
          <thead className="bg-white/5 text-slate-300">
            <tr>
              <th className="p-3 text-left">Client</th>
              <th className="p-3 text-left">Email</th>
              <th className="p-3 text-left">Phone</th>
              <th className="p-3 text-left">Company</th>
              <th className="p-3 text-left">Projects</th>
              <th className="p-3 text-left">Joined</th>
              <th className="p-3 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  No clients found.
                </td>
              </tr>
            ) : (
              clients.map((client) => (
                <tr key={client.id} className="border-t border-white/5">
                  <td className="p-3 text-white">
                    <div className="font-medium">{client.fullName}</div>
                    <div className="text-xs text-slate-400">{client.email}</div>
                  </td>
                  <td className="p-3 text-slate-300">{client.phone}</td>
                  <td className="p-3 text-slate-300">{client.company}</td>
                  <td className="p-3 text-slate-400">{client.projectCount}</td>
                  <td className="p-3 text-slate-400">
                    {new Date(client.createdAt).toLocaleDateString()}
                  </td>
                  <td className="p-3">
                    <button
                      onClick={() => handleViewDetails(client.id)}
                      className="text-violet-300 hover:underline text-sm"
                    >
                      View details
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-center gap-2">
        <button
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={page <= 1}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white disabled:opacity-50"
        >
          Previous
        </button>
        <span className="text-sm text-slate-400">
          Page {page} of {totalPages}
        </span>
        <button
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          disabled={page >= totalPages}
          className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
