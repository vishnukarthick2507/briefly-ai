import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://briefly-ai-three.vercel.app";
const SUMMARY =
  "Paste a client's request and get an editable brief that separates what is confirmed from what is unclear or missing, with the questions to send back.";

export const metadata: Metadata = {
  openGraph: {
    type: "website",
    siteName: "Briefly AI",
    title: "Briefly AI — From vague idea to validated project brief",
    description: SUMMARY,
    url: SITE_URL,
    images: [{ url: `${SITE_URL}/briefly-social.png`, width: 1280, height: 640, alt: "Briefly AI" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Briefly AI — From vague idea to validated project brief",
    description: SUMMARY,
    images: [`${SITE_URL}/briefly-social.png`],
  },
};

export default function Home() {
  return <LandingPage />;
}
