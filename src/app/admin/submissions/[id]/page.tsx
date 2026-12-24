"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AdminSubmissionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();

  useEffect(() => {
    params.then((p) => {
      router.replace(`/admin/projects/${p.id}`);
    });
  }, [params, router]);

  return <div className="p-6 text-slate-400">Redirecting to project review…</div>;
}