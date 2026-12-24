"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { UserRound, Mail, Phone, Building2, Calendar, Save, Loader2, CheckCircle } from "lucide-react";

interface Profile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  company: string;
  role: string;
  createdAt: string;
  updatedAt: string;
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" })
      .then((res) => res.json().then((json) => ({ res, json })))
      .then(({ res, json }) => {
        if (!res.ok || !json.success) {
          setError(json?.error?.message ?? "Could not load profile.");
        } else {
          const p = json.data as Profile;
          setProfile(p);
          setFullName(p.fullName);
          setPhone(p.phone);
          setCompany(p.company);
        }
      })
      .catch(() => setError("Could not load profile."))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, phone, company }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json?.error?.message ?? "Could not save profile.");
      } else {
        setProfile(json.data as Profile);
        setNotice("Profile updated successfully.");
      }
    } catch {
      setError("Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        <p className="text-slate-400">Loading profile…</p>
      </div>
    );
  }

  if (error && !profile) {
    return (
      <div className="mx-auto max-w-2xl space-y-6 p-6">
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      </div>
    );
  }

  const initials = (profile?.fullName ?? "U")
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard" className="text-violet-300 hover:underline text-sm">
          ← Back to dashboard
        </Link>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-center gap-4">
          <div className="flex size-16 items-center justify-center rounded-full bg-violet-600 text-xl font-semibold text-white">
            {initials}
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-white">{profile?.fullName}</h1>
            <p className="text-sm text-slate-400">{profile?.email}</p>
            <p className="text-xs text-slate-500 capitalize">{profile?.role}</p>
          </div>
        </div>
      </div>

      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-sm text-emerald-100">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-sm text-rose-100">
          {error}
        </p>
      ) : null}

      <div className="space-y-4 rounded-2xl border border-white/10 bg-white/5 p-6">
        <h2 className="text-lg font-semibold text-white">Edit Profile</h2>

        <div className="space-y-2">
          <label htmlFor="profile-name" className="flex items-center gap-2 text-sm text-slate-300">
            <UserRound className="size-4" aria-hidden /> Full name
          </label>
          <input
            id="profile-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <Mail className="size-4" aria-hidden /> Email address
          </label>
          <input
            type="email"
            value={profile?.email ?? ""}
            disabled
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-slate-400"
          />
          <p className="text-xs text-slate-500">Email changes require verification through your email provider.</p>
        </div>

        <div className="space-y-2">
          <label htmlFor="profile-phone" className="flex items-center gap-2 text-sm text-slate-300">
            <Phone className="size-4" aria-hidden /> Mobile number
          </label>
          <input
            id="profile-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="profile-company" className="flex items-center gap-2 text-sm text-slate-300">
            <Building2 className="size-4" aria-hidden /> Company name
          </label>
          <input
            id="profile-company"
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-white"
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <Calendar className="size-4" aria-hidden /> Account created
          </label>
          <p className="text-sm text-slate-400">
            {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "—"}
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save changes
        </button>
      </div>
    </div>
  );
}
