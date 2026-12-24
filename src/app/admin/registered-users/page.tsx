"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/form-controls";

interface RegisteredUser {
  id: string;
  fullName: string;
  email: string;
  company: string;
  phone: string;
  role: string;
  createdAt: string;
}

export default function AdminRegisteredUsersPage() {
  const [users, setUsers] = useState<RegisteredUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);

  const load = () => {
    setError(null);
    fetch(`/api/admin/registered-users?search=${encodeURIComponent(search || "")}&page=${page}&pageSize=${pageSize}`, {
      cache: "no-store",
    })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) {
          setError(json?.error?.message ?? "Could not load registered users.");
        } else {
          setUsers(json.data.users as RegisteredUser[]);
          setTotal(json.data.total ?? 0);
        }
      })
      .catch(() => setError("Could not load registered users."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [search, page, pageSize]);

  const handleViewProfile = (userId: string) => {
    window.location.href = `/admin/clients/${userId}`;
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <p className="text-slate-400">Loading registered users…</p>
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
          <h1 className="text-2xl font-semibold text-white">Registered Users</h1>
          <p className="text-sm text-slate-400">
            View and manage all registered customers in the system.
          </p>
        </div>

        <div className="flex gap-2">
          <Input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name or email…"
            className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-violet-400/30"
            aria-label="Search users"
          />
        </div>
      </div>

      {loading ? (
        <p className="text-slate-400">Loading…</p>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      {!loading && !error ? (
        <div className="space-y-4">
          {/* Summary stats */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Total users</span>
              <span className="text-2xl font-semibold text-white">{total}</span>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/5">
            <table className="min-w-full text-sm">
              <thead className="bg-white/5 text-slate-300">
                <tr>
                  <th className="p-3 text-left">Name</th>
                  <th className="p-3 text-left">Email</th>
                  <th className="p-3 text-left">Company</th>
                  <th className="p-3 text-left">Phone</th>
                  <th className="p-3 text-left">Role</th>
                  <th className="p-3 text-left">Registered</th>
                  <th className="p-3 text-left">Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-500">
                      No registered users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="border-t border-white/5">
                      <td className="p-3 text-white">
                        <div className="font-medium">{user.fullName || "—"}</div>
                        <div className="text-xs text-slate-400">{user.email}</div>
                      </td>
                      <td className="p-3 text-slate-300">{user.email}</td>
                      <td className="p-3 text-slate-300">{user.company || "—"}</td>
                      <td className="p-3 text-slate-300">{user.phone || "—"}</td>
                      <td className="p-3">
                        <span className="text-[10px] text-slate-400">{user.role}</span>
                      </td>
                      <td className="p-3 text-slate-400">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-3">
                        <button
                          onClick={() => handleViewProfile(user.id)}
                          className="text-violet-300 hover:underline text-sm"
                        >
                          View profile
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {total > pageSize ? (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-sm text-slate-400">
                Page {page} of {Math.ceil(total / pageSize)}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(Math.ceil(total / pageSize), p + 1))}
                disabled={page >= Math.ceil(total / pageSize)}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white disabled:opacity-50"
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}