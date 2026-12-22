"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: "client" | "developer" | "admin";
  createdAt: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () => {
    setError(null);
    fetch("/api/admin/users", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) {
          setError(json?.error?.message ?? "Could not load users.");
        } else {
          setUsers(json.data as AdminUser[]);
        }
      })
      .catch(() => setError("Could not load users."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetch("/api/admin/users", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) {
          setError(json?.error?.message ?? "Could not load users.");
        } else {
          setUsers(json.data as AdminUser[]);
        }
      })
      .catch(() => setError("Could not load users."))
      .finally(() => setLoading(false));
  }, []);

  async function changeRole(user: AdminUser, role: AdminUser["role"]) {
    setSavingId(user.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message ?? "Could not change the role.");
        return;
      }
      setNotice(`Updated ${user.email} to ${role}.`);
      await load();
    } catch {
      setError("Could not change the role.");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Users and roles</h1>
          <p className="text-sm text-slate-400">
            Administrators assign client, developer and administrator roles. Every change is audited.
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <Link href="/admin" className="text-violet-300 hover:underline">
            Review queue
          </Link>
          <Link href="/admin/notifications" className="text-violet-300 hover:underline">
            Email delivery
          </Link>
        </div>
      </div>

      {loading ? <p className="text-slate-400">Loading…</p> : null}
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-sm text-emerald-100">
          {notice}
        </p>
      ) : null}

      {!loading && !error ? (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="min-w-full text-sm">
            <thead className="bg-white/5 text-slate-300">
              <tr>
                <th className="p-3 text-left">Name</th>
                <th className="p-3 text-left">Email</th>
                <th className="p-3 text-left">Role</th>
                <th className="p-3 text-left">Created</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id} className="border-t border-white/5">
                  <td className="p-3 text-white">{user.name || "—"}</td>
                  <td className="p-3 text-slate-300">{user.email}</td>
                  <td className="p-3">
                    <label className="sr-only" htmlFor={`role-${user.id}`}>
                      Role for {user.email}
                    </label>
                    <select
                      id={`role-${user.id}`}
                      value={user.role}
                      disabled={savingId === user.id}
                      onChange={(event) =>
                        void changeRole(user, event.target.value as AdminUser["role"])
                      }
                      className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1.5 text-slate-100"
                    >
                      <option value="client">client</option>
                      <option value="developer">developer</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-3 text-slate-400">{user.createdAt?.slice(0, 10) ?? "—"}</td>
                </tr>
              ))}
              {users.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500">
                    No users found.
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
