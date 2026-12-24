"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminSettingsPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin"); // Navigate back to dashboard; settings UI can be added later
  }, [router]);
  return (
    <div className="mx-auto max-w-6xl p-6">
      <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center">
        <h1 className="text-2xl font-semibold text-white mb-4">Settings</h1>
        <p className="text-slate-400">
          Admin settings page. Configure application preferences, developer assignments, and notification settings here.
        </p>
        <button
          onClick={() => void router.replace("/admin")}
          className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
        >
          Back to Dashboard
        </button>
      </div>
    </div>
  );
}