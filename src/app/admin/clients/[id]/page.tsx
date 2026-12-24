"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Phone, Building2 } from "lucide-react";

interface Project {
  id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  assigned_developer_id?: string | null;
}

interface ClientDetail {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  role: string;
  createdAt: string;
}

interface ClientDetailApiProject {
  id: string;
  title: string;
  description: string;
  status: string;
  createdAt?: string;
  created_at?: string;
  assignedDeveloperId?: string | null;
  assigned_developer_id?: string | null;
}

export default function AdminClientDetail({ params }: { params: Promise<{ id: string }> }) {
  const [clientId, setClientId] = useState<string>("");
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    params.then((p) => {
      const id = p.id;
      setClientId(id);
      fetch(`/api/admin/clients/${id}`, { cache: "no-store" })
        .then(async (res) => {
          const json = await res.json();
          if (!res.ok || !json.success) {
            throw new Error(json?.error?.message ?? "Could not load client.");
          }
          if (!active) return;
          setClient(json.data.client as ClientDetail);
          const rows = (json.data.projects ?? []) as ClientDetailApiProject[];
          setProjects(
            rows.map((project) => ({
              id: project.id,
              title: project.title,
              description: project.description,
              status: project.status,
              created_at: project.createdAt ?? project.created_at ?? "",
              assigned_developer_id: project.assignedDeveloperId ?? project.assigned_developer_id ?? null,
            })),
          );
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(err instanceof Error ? err.message : "Could not load client.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [params]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <p className="text-slate-400">Loading client details…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      </div>
    );
  }

  if (!client) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <p className="text-center text-slate-400">Client not found.</p>
      </div>
    );
  }

  const displayName = client.fullName || client.email || "Client";

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/clients" className="text-violet-300 hover:underline text-sm">
          ← Back to client directory
        </Link>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-center gap-4">
          <div className="flex size-16 items-center justify-center rounded-full bg-violet-600 text-xl font-semibold text-white">
            {displayName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-white">{displayName}</h1>
            <p className="text-sm text-slate-400">{client.email}</p>
            {client.phone && (
              <p className="text-xs text-slate-400">
                <Phone className="size-2 mr-1" aria-hidden /> {client.phone}
              </p>
            )}
            {client.company && (
              <p className="text-xs text-slate-400">
                <Building2 className="size-2 mr-1" aria-hidden /> {client.company}
              </p>
            )}
            <p className="text-xs text-slate-500 capitalize">{client.role}</p>
          </div>
        </div>
      </div>

      {clientId && projects.length > 0 ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
          <h2 className="text-lg font-semibold text-white mb-4">Project History</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-white/5 text-slate-300">
                <tr>
                  <th className="p-3 text-left">Project</th>
                  <th className="p-3 text-left">Status</th>
                  <th className="p-3 text-left">Created</th>
                  <th className="p-3 text-left">Assigned</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr key={project.id} className="border-t border-white/5">
                    <td className="p-3 text-white">
                      <Link
                        href={`/admin/projects/${project.id}`}
                        className="text-violet-300 hover:underline text-sm"
                      >
                        {project.title}
                      </Link>
                    </td>
                    <td className="p-3 text-slate-400">{project.status}</td>
                    <td className="p-3 text-slate-400">
                      {project.created_at ? new Date(project.created_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="p-3 text-slate-400">
                      {project.assigned_developer_id
                        ? `Dev ${project.assigned_developer_id.slice(0, 4)}...`
                        : "Unassigned"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-400 mb-4">This client has no projects yet.</p>
      )}

      <div className="mt-4">
        <Link
          href="/admin/clients"
          className="text-violet-300 hover:underline text-sm inline-flex items-center gap-1"
        >
          ← Back to clients
        </Link>
      </div>
    </div>
  );
}
