import type { Metadata } from "next";
import { Schibsted_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// The same two typefaces as RepoRecon.
const display = Schibsted_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

const TITLE = "SiteRecon: Technical SEO + LLM Search Intelligence";
const DESCRIPTION = "Evidence-based audits for AI visibility, technical health and competitive gaps. Deterministic scoring and ready-to-paste fixes.";

export const metadata: Metadata = {
  // Link previews need a full address for the image in app/opengraph-image.tsx.
  metadataBase: new URL(process.env.SITE_URL ?? "https://siterecon.georgemridun.dev"),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: "SiteRecon", type: "website" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${jetbrainsMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-ground text-ink font-sans">
        {children}
        <footer className="mt-auto border-t border-line px-4 py-6 text-center font-mono text-xs text-muted">
          Built by <a href="https://georgemridun.dev" className="text-ink-soft underline transition-colors hover:text-accent">George Mridun → georgemridun.dev</a>
        </footer>
      </body>
    </html>
  );
}
