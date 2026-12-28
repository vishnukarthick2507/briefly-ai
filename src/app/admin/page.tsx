"use client";

const sampleProjects = [
  { name: "Customer onboarding portal", status: "In progress", owner: "Sample Client" },
  { name: "Inventory insights dashboard", status: "Awaiting review", owner: "Sample Client" },
  { name: "Appointment booking system", status: "Completed", owner: "Sample Client" },
];

const metrics = [
  { label: "Total clients", value: "12" },
  { label: "Total projects", value: "18" },
  { label: "Awaiting review", value: "4" },
  { label: "In progress", value: "8" },
  { label: "Completed", value: "6" },
  { label: "Unassigned", value: "2" },
];

export default function AdminDashboardPage() {
  return (
    <div className="space-y-7 p-5 sm:p-8">
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">Overview</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Admin dashboard</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-400">
          This public page is a presentation demo. The figures and projects below are sample data,
          not live customer records. Admin APIs and database operations remain protected.
        </p>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {metrics.map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{metric.label}</p>
            <p className="mt-3 text-3xl font-semibold text-white">{metric.value}</p>
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
        <div className="border-b border-white/10 px-5 py-4">
          <h2 className="font-semibold text-white">Recent projects</h2>
          <p className="mt-1 text-xs text-slate-400">Illustrative sample records</p>
        </div>
        <div className="divide-y divide-white/10">
          {sampleProjects.map((project) => (
            <div key={project.name} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium text-slate-100">{project.name}</p>
                <p className="mt-1 text-xs text-slate-400">{project.owner}</p>
              </div>
              <span className="w-fit rounded-full border border-violet-300/20 bg-violet-300/10 px-3 py-1 text-xs text-violet-200">
                {project.status}
              </span>
            </div>
          ))}
        </div>
      </section>
      <p className="text-xs text-slate-500">
        Demo only · No customer names, project details, or private database records are exposed on this public dashboard.
      </p>
    </div>
  );
}
