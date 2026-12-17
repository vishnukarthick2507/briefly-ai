
import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#080B14] text-white">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          Briefly<span className="text-violet-400">AI.</span>
        </Link>

        <div className="hidden items-center gap-8 text-sm text-gray-400 md:flex">
          <a href="#workflow" className="hover:text-white">How it works</a>
          <a href="#features" className="hover:text-white">Features</a>
          <a href="#about" className="hover:text-white">About</a>
        </div>

        <Link
          href="/dashboard"
          className="rounded-lg bg-violet-600 px-5 py-3 text-sm font-semibold hover:bg-violet-500"
        >
          Get Started →
        </Link>
      </nav>

      <section className="mx-auto max-w-7xl px-6 pb-24 pt-24 text-center">
        <div className="mx-auto mb-8 w-fit rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-2 text-sm text-violet-300">
          ✦ AI-powered Requirement Engineering
        </div>

        <h1 className="mx-auto max-w-4xl text-5xl font-bold leading-tight tracking-tight md:text-7xl">
          Turn vague ideas into
          <span className="block bg-gradient-to-r from-violet-400 to-blue-400 bg-clip-text text-transparent">
            clear project requirements.
          </span>
        </h1>

        <p className="mx-auto mt-8 max-w-2xl text-lg leading-8 text-gray-400">
          Stop guessing what clients really want. Briefly AI analyzes project
          ideas, discovers missing requirements, asks intelligent questions
          and creates development-ready project briefs.
        </p>

        <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
          <Link
            href="/dashboard"
            className="rounded-xl bg-violet-600 px-8 py-4 font-semibold hover:bg-violet-500"
          >
            Create Your First Project →
          </Link>
          <a
            href="#workflow"
            className="rounded-xl border border-white/15 px-8 py-4 font-semibold hover:bg-white/5"
          >
            Explore Workflow
          </a>
        </div>

        <div className="mx-auto mt-20 grid max-w-4xl grid-cols-1 gap-4 text-left sm:grid-cols-3">
          {[
            ["01", "Analyze", "Extract requirements from vague ideas."],
            ["02", "Clarify", "Discover gaps with intelligent questions."],
            ["03", "Generate", "Create structured project briefs."],
          ].map(([number, title, description]) => (
            <div key={number} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <p className="text-sm text-violet-400">{number}</p>
              <h3 className="mt-4 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-gray-400">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="workflow" className="border-t border-white/10 bg-white/[0.02] px-6 py-20">
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-violet-400">
            The workflow
          </p>
          <h2 className="mt-4 text-3xl font-bold md:text-4xl">
            From idea to implementation.
          </h2>
          <p className="mt-4 text-gray-400">
            A structured journey with evidence-backed AI assistance at every step.
          </p>
          <div className="mt-12 grid gap-4 text-left sm:grid-cols-2 lg:grid-cols-3">
            {[
              "Capture the client's idea",
              "Extract and classify requirements",
              "Identify gaps, risks and assumptions",
              "Ask prioritized questions",
              "Validate client answers",
              "Approve and generate the project brief",
            ].map((item, index) => (
              <div key={item} className="rounded-xl border border-white/10 p-5">
                <span className="text-sm text-violet-400">STEP 0{index + 1}</span>
                <p className="mt-3 font-medium">{item}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold">Built for better requirements</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            ["Evidence-based traceability", "Every requirement is linked to its source. Assumptions never become confirmed facts automatically."],
            ["Intelligent clarification", "AI identifies missing information and asks clients focused questions."],
            ["Professional project briefs", "Generate organized requirements, scope, constraints and acceptance criteria."],
          ].map(([title, description]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-7">
              <h3 className="text-lg font-semibold text-violet-300">{title}</h3>
              <p className="mt-4 text-sm leading-7 text-gray-400">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <footer id="about" className="border-t border-white/10 px-6 py-8 text-center text-sm text-gray-500">
        © 2026 Briefly AI. Turning ideas into clarity.
      </footer>
    </main>
  );
}
