"use client";

import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface ProjectErrorProps {
  error: string;
  onRetry: () => void;
  retrying?: boolean;
}

export function ProjectError({ error, onRetry, retrying }: ProjectErrorProps) {
  return (
    <Card className="p-6 text-center">
      <AlertCircle className="mx-auto size-6 text-rose-400 mb-3" aria-hidden />
      <h2 className="text-base font-semibold text-white">Unable to load project</h2>
      <p className="mt-1 text-sm text-slate-400">{error}</p>
      <Button
        onClick={onRetry}
        disabled={retrying}
        className="mt-4 shrink-0"
      >
        {retrying ? <RefreshCw className="size-4 mr-2" aria-hidden /> : null}
        {retrying ? "Retrying…" : "Retry"}
      </Button>
    </Card>
  );
}
