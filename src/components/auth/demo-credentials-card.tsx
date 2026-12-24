"use client";

export function DemoCredentialsCard() {
  // Only show in development mode (build-time constant)
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  // In development (including local Supabase config), show the card
  return (
    <div className="rounded-2xl border border-violet-500/20 bg-violet-500/05 p-6 mb-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.1em] text-violet-300/80">Hackathon Demo</p>
          <h3 className="text-xl font-semibold text-white">
            Hackathon Demo Admin Credentials
          </h3>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => navigator.clipboard.writeText("phase3-admin@test.io")}
            className="rounded-xl bg-violet-600 px-2 py-1 text-xs font-medium text-white hover:bg-violet-500 transition"
            aria-label="Copy email"
          >
            Copy
          </button>
          <button
            onClick={() => navigator.clipboard.writeText("admin123")}
            className="rounded-xl bg-violet-600 px-2 py-1 text-xs font-medium text-white hover:bg-violet-500 transition"
            aria-label="Copy password"
          >
            Copy
          </button>
        </div>
      </div>

      <div className="mt-4 text-xs text-violet-300/70">
        <p>
          Email:
          <code className="font-mono text-violet-200">phase3-admin@test.io</code>
        </p>
        <p>
          Password:
          <code className="font-mono text-violet-200">admin123</code>
        </p>
        <p className="mt-2 text-violet-300/50">Demo credentials for hackathon only.</p>
      </div>
    </div>
  );
}