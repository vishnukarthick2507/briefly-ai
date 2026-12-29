import type { ReactNode } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Providers } from "@/app/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://briefly-ai-three.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Briefly AI — From vague idea to validated project brief",
    template: "%s · Briefly AI",
  },
  description:
    "Briefly AI turns vague client ideas into validated, structured, and traceable software project briefs. Every requirement keeps its evidence, and assumptions never become confirmed facts by accident.",
  applicationName: "Briefly AI",
  keywords: [
    "project brief",
    "client brief generator",
    "requirements gathering",
    "requirement engineering",
    "freelancer tools",
    "scope of work",
    "clarification questions",
    "requirement traceability",
  ],
  category: "productivity",
  authors: [{ name: "The Briefly AI team", url: "https://github.com/vishnukarthick2507/briefly-ai" }],
};

export const viewport: Viewport = {
  themeColor: "#060711",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-[#060711] font-sans text-slate-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
