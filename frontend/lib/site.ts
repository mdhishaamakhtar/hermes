import type { Metadata } from "next";

export const siteConfig = {
  name: "Hermes",
  tagline: "Live quizzes, run like a broadcast",
  description:
    "Run live quiz sessions. Put a question on screen and watch answers arrive in real time. Players join from any phone with a six-character code, no account needed.",
  url: "https://hermes.hishaam.dev",
  ogImageAlt: "Hermes: live quizzes, run like a broadcast",
  iconPath: "/icon.svg",
  creator: "Md Hishaam Akhtar",
  keywords: [
    "live quiz",
    "real-time quiz platform",
    "classroom quiz",
    "trivia night",
    "audience polling",
    "join code quiz",
    "Hermes",
  ],
} as const;

export const defaultTitle = `${siteConfig.name} | ${siteConfig.tagline}`;

function normalizeUrl(value: string) {
  if (!value) return siteConfig.url;
  return value.startsWith("http://") || value.startsWith("https://")
    ? value
    : `https://${value}`;
}

export function getSiteUrl() {
  return normalizeUrl(
    process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.SITE_URL ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_URL ||
      siteConfig.url,
  );
}

export function absoluteUrl(path = "/") {
  return new URL(path, getSiteUrl()).toString();
}

/**
 * What a public page says about itself to search engines and link previews.
 * Each names its own address: inheriting the homepage's would tell a search
 * engine that the page is a copy of it.
 */
export function pageMetadata({
  path,
  title,
  description = siteConfig.description,
}: {
  path: string;
  title?: string;
  description?: string;
}): Metadata {
  const fullTitle = title ? `${title} | ${siteConfig.name}` : defaultTitle;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: absoluteUrl(path),
      siteName: siteConfig.name,
      title: fullTitle,
      description,
      locale: "en_US",
      images: [
        {
          url: absoluteUrl("/opengraph-image"),
          width: 1200,
          height: 630,
          alt: siteConfig.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [absoluteUrl("/twitter-image")],
    },
  };
}
