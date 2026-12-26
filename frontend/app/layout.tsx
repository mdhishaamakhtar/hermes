import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { SkipLink } from "@/components/SkipLink";
import { defaultTitle, getSiteUrl, siteConfig } from "@/lib/site";
import { display, mono, sans } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  applicationName: siteConfig.name,
  title: { default: defaultTitle, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: [...siteConfig.keywords],
  authors: [{ name: siteConfig.creator }],
  creator: siteConfig.creator,
  publisher: siteConfig.creator,
  referrer: "origin-when-cross-origin",
  manifest: "/manifest.webmanifest",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#101010",
  colorScheme: "dark",
  // Paint edge to edge; the bars pad themselves out of the notch and the
  // home indicator with env(safe-area-inset-*).
  viewportFit: "cover",
  // Android's keyboard shrinks the layout, as iOS does, so docks stay above it.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${display.variable} ${mono.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <SkipLink />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
