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

export const metadata: Metadata = {
  title: {
    default: "Briefly AI — From vague idea to validated project brief",
    template: "%s · Briefly AI",
  },
  description:
    "Briefly AI turns vague client ideas into validated, structured, and traceable software project briefs. Every requirement keeps its evidence, and assumptions never become confirmed facts by accident.",
  applicationName: "Briefly AI",
  keywords: [
    "requirement engineering",
    "project brief",
    "AI requirements",
    "software discovery",
    "traceability",
  ],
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
