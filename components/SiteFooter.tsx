import Link from "next/link";

// One footer line for every page. Each link is at least 44px tall so it is easy to tap.
const TAP = "inline-flex min-h-[44px] items-center underline transition-colors hover:text-accent";

export default function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line px-6 py-4">
      <p className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-2 font-mono text-xs text-muted">
        <Link href="/sample" className={TAP}>Sample report</Link> ·
        <Link href="/methodology" className={TAP}>What is checked</Link> ·
        <Link href="/accuracy" className={TAP}>How it is tested</Link> ·
        <a href="https://www.georgemridun.dev" className={TAP}>Built by George Mridun</a>
      </p>
    </footer>
  );
}
