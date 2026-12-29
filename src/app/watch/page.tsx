import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/navigation/logo";
import { buttonStyles } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Demo video",
  description: "A two-minute tour of Briefly AI, from a client's first message to the admin review.",
};

export default function WatchPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8">
      <Logo />
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          See Briefly AI in two minutes
        </h1>
        <p className="mt-3 text-slate-400">
          From a client&apos;s first message to the admin review. Subtitles are shown in the video.
        </p>
      </div>
      <video
        controls
        playsInline
        preload="metadata"
        poster="/demo-poster.jpg"
        width={1920}
        height={1080}
        aria-label="Briefly AI demo video with voice-over and subtitles"
        className="h-auto w-full rounded-2xl border border-white/10 bg-black"
      >
        <source src="/briefly-ai-demo.mp4" type="video/mp4" />
        Your browser cannot play this video.{" "}
        <a href="/briefly-ai-demo.mp4" download>
          Download it instead
        </a>
        .
      </video>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Link href="/" className={buttonStyles("primary", "lg")}>
          Open the client side
        </Link>
        <Link href="/admin" className={buttonStyles("secondary", "lg")}>
          Open the admin side
        </Link>
      </div>
    </main>
  );
}
