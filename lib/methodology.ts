import type { SiteSnapshot } from "@/lib/snapshot";
import type { CheckOutcome, ModuleName } from "@/lib/pipeline/schemas";
import { MODULE_WEIGHTS } from "@/lib/scoring";
import { runTechnicalChecks } from "@/lib/checks/technical";
import { runGeoChecks } from "@/lib/checks/geo";
import { CRAWL_WEIGHTS } from "@/lib/checks/crawl";
import { CITATION_WEIGHTS } from "@/lib/checks/citation";
import { RUBRIC, runContentChecks } from "@/lib/checks/content";
import { MARKETING_RUBRIC, runMarketingChecks } from "@/lib/checks/marketing";
import { runPerformanceChecks } from "@/lib/checks/performance";
import { runSocialChecks } from "@/lib/checks/social";

// The /methodology page lists exactly what is scored. The list is not typed out by hand: it is
// produced by running the real checks on a blank page, so a new or re-weighted check shows up here
// by itself. The one thing written by hand is a plain-words label per check, and a test fails if a
// check has none.

export interface RubricCheck { id: string; weight: number; label: string; ai?: boolean }
export interface ModuleRubric {
  module: Exclude<ModuleName, "competitors">;
  label: string;
  weightInOverall: number;
  source: string;
  checks: RubricCheck[];
}

export const LABELS: Record<string, string> = {
  // SEO
  "status-ok": "The homepage returns HTTP 200", https: "The site is served over HTTPS",
  indexable: "The page is not blocked from search (no noindex)", title: "Has a title tag",
  "title-length": "The title is 15 to 60 characters", "meta-description": "Has a meta description",
  "meta-description-length": "The description is 70 to 160 characters", "single-h1": "Has exactly one H1 heading",
  canonical: "Has a canonical link", "html-lang": "Declares its language", viewport: "Has a mobile viewport tag",
  "image-alt": "Images have alt text", "robots-txt": "Has a robots.txt file", sitemap: "Has an XML sitemap",
  "structured-data": "Has structured data (JSON-LD)", "open-graph": "Has social preview tags",
  hsts: "Sends an HSTS header", "not-truncated": "The HTML is under 2 MB", "mobile-layout": "Fits a phone screen (only when a browser render ran)",
  "json-ld-valid": "Every structured data block is valid JSON", "schema-complete": "Structured data has its required properties and no template text",
  "schema-current": "No structured data of a type Google has retired, such as HowTo (only when the page has structured data)",
  "robots-reachable": "robots.txt does not answer with a server error, which crawlers treat as a block on the whole site (only when it does)",
  "canonical-valid": "The canonical link points at the page itself", "heading-order": "Heading levels step down one at a time",
  "security-headers": "Sends nosniff, frame protection and a referrer policy", "image-dimensions": "Images have width and height so the layout does not jump",
  "internal-links": "The homepage links to at least two other pages", "broken-links": "No followed internal link leads to an error page",
  "sitemap-quality": "The sitemap lists each page once, on the right host (only when a sitemap exists)",
  "robots-sitemap": "robots.txt points to the sitemap (only when robots.txt exists)",
  "hreflang-valid": "Alternate-language (hreflang) links are valid and include the page itself (only when the page declares any)",
  "article-authorship": "Articles name an author and a publish date (only on pages that declare an article)",
  "question-answers": "Each question heading is followed by an answer that can be quoted (only when the page has question headings)",
  "https-redirect": "The http:// address redirects to https:// (only when it could be tested)",
  "host-redirect": "Only one of the www and non-www addresses serves the site (only when the other could be tested)",
  "soft-404": "A page that does not exist returns 404, not 200 (only when it could be tested)",
  "pages-titles": "Inner pages each have their own title (only when inner pages were read)",
  "pages-descriptions": "Inner pages each have their own meta description (only when inner pages were read)",
  "pages-h1": "Inner pages have exactly one H1 (only when inner pages were read)",
  "pages-content": "Inner pages have at least 100 words (only when inner pages were read)",
  // AI visibility
  "ai-crawler-oai-searchbot": "OAI-SearchBot (ChatGPT search) is allowed in robots.txt", "ai-crawler-claude-searchbot": "Claude-SearchBot (Claude search) is allowed in robots.txt",
  "ai-crawler-perplexitybot": "PerplexityBot (Perplexity) is allowed in robots.txt", "ai-crawler-googlebot": "Googlebot (Google Search and AI Overviews) is allowed in robots.txt",
  "freshness-signals": "A machine-readable date shows when the page was last updated",
  "content-in-html": "The content is in the HTML, not only added by JavaScript", "organisation-schema": "Organisation schema identifies the business",
  "question-headings": "Questions are answered under question headings", "citable-passage": "Has a 40 to 200 word paragraph that can be quoted",
  "llms-txt": "Has an llms.txt file (one point: Google does not use it, some other AI tools do)",
  "ai-snippets": "No nosnippet or max-snippet:0 rule, which would also keep the page out of Google's AI Overviews and AI Mode",
  "ai-usage-signals": "robots.txt usage preferences (Content-Signal or Content-Usage) do not refuse search or use in AI answers (only when robots.txt declares any)",
  // Content and conversion
  "cta-present": "Has a clear call to action", "headline-clear": "The headline is 3 to 20 words", "contact-info": "Has a way to contact the business",
  "trust-signals": "Shows social proof (reviews, ratings, guarantees)", navigation: "Has a menu with three or more links",
  analytics: "An analytics or advertising tag is installed, so marketing can be measured",
  "lead-capture": "A visitor can leave an email, book or request a quote",
  "offer-clarity": "A price, offer or pricing link is visible",
  "content-hub": "Links to a blog, guides or other published content",
  "reviews-markup": "Reviews and ratings are marked up or use a review widget",
  "risk-reversal": "A guarantee, free returns, trial or no-obligation offer lowers the buyer's risk",
  "specific-proof": "Proof is specific: a number, a rating, years in business or a named testimonial",
  "contact-channels": "At least two ways to contact the business",
  "benefits-first": "AI review: the copy leads with what the customer gets",
  "customer-problem": "AI review: the customer's problem is named",
  objections: "AI review: likely doubts are answered near the call to action",
  "next-step-reward": "AI review: it is clear what the next step delivers",
  "message-focus": "AI review: the first screen carries one main message",
  voice: "AI review: the writing is specific and in plain language",
  "about-page": "Links to an About, team or company-story page on the same site", "policy-pages": "Links to a privacy policy",
  "content-depth": "The homepage has at least 300 words of copy outside the menu and footer",
  readability: "The copy is easy to read (Flesch reading ease of 50 or more)",
  "copyright-year": "The footer's copyright year is current (this year or last)",
  "value-prop": "AI review: the value is clear", audience: "AI review: it says who it is for",
  "cta-clarity": "AI review: the next step is clear", differentiation: "AI review: something concrete sets it apart",
  // Speed
  "perf-score": "Mobile performance score of 90 or more", lcp: "The main content appears within 2.5 seconds", cls: "The layout does not jump (shift under 0.1)",
  tbt: "The page is not frozen by scripts (under 200 ms)", fcp: "Something appears within 1.8 seconds",
  // Social
  "has-profiles": "Links two or more social profiles", "profile-links-valid": "No placeholder links to a platform's front page",
  "key-platforms": "Links Facebook, Instagram or LinkedIn", "schema-sameas": "Lists the profiles in the Organization sameAs field",
  "profiles-reachable": "Every linked profile exists", "profile-activity": "A linked profile posted in the last six months",
  // Crawlability and rendering
  "canonical-consistency": "Every page's canonical points to the page itself (or to a real duplicate)",
  "orphan-pages": "Every page in the sitemap is linked from a page that was read (only when the crawl was not capped)",
  "internal-redirects": "Internal links point straight at the final address, not through a redirect",
  "render-links": "The HTML holds the internal links a browser shows (only when a browser render ran)",
  "render-schema": "Structured data is in the HTML, not only added by JavaScript (only when a browser render ran)",
  "render-headings": "The main heading is in the HTML, not only added by JavaScript (only when a browser render ran)",
  "render-hydration": "The page hydrates without errors, so the server HTML matches what the browser builds (only when a browser render ran)",
  // AI citation potential
  "entity-early": "The first paragraph names the business",
  definition: "An opening sentence says plainly what the business does",
  "answer-passage": "Has a self-contained passage of about 134 to 167 words (a 40 to 200 word paragraph earns half). A readability heuristic: Google says there is no ideal length",
  facts: "States at least three concrete figures an AI can quote",
  structure: "No paragraph runs over 200 words, and long pages have subheadings",
  clarity: "Few unsupported superlatives, and acronyms are spelled out",
  "schema-fit": "Content that calls for Article or Product has that structured data",
  authority: "Article pages of 300 words or more link to at least two outside sources",
  "external-authority": "The domain has a link-based rank of 3 or more, a Wikidata entry, or is discussed on Hacker News (score only, when measured)",
};

const SOURCES: Record<ModuleRubric["module"], string> = {
  technical: "A plain fetch of the homepage and up to ten inner pages, robots.txt, the sitemap and the response headers. No AI.",
  geo: "The same fetch, read for AI search crawler rules (ChatGPT search, Claude search, Perplexity, Google), snippet rules that also apply to Google's AI Overviews and AI Mode, usage preferences declared in robots.txt, the text in the HTML, structured data and dates. Blocking an AI training crawler such as GPTBot, or refusing AI training in a usage preference, is shown as a choice, never as a problem. The report also lists every AI crawler it knows with what each one governs. No AI.",
  content: "Fixed checks on the page text (80 points), plus a small AI review (20 points). The AI's answers only count when they quote a specific passage that is really on the page.",
  marketing: "Fixed checks on the page's own HTML (70 points): measurement tags, lead capture, a visible offer, a content hub, review markup, risk reversal, specific proof and contact channels. Plus a messaging review by AI (30 points) whose answers only count when they quote a specific passage that is really on the page.",
  performance: "Google PageSpeed Insights, one mobile lab run. Needs a free API key. Each vital earns full marks when good, half in Google's needs-improvement band and none when poor; the overall speed score earns its share in proportion.",
  citation: "Fixed rules over the HTML of every page read: whether the first paragraph names the business and says what it does, whether a passage of about 134 to 167 words can be lifted whole, concrete figures, structure, vague claims, matching structured data, outside sources, and (when a free key or a public lookup answered) the site's rank, Wikidata entry and Hacker News mentions, which cost score but never raise a finding. Each page also gets its own score. A separate AI answer-extraction simulation is shown beside the report, and only with a quote from the page. It is never scored. No AI sets any of these points.",
  crawl: "How the pages that were read fit together: canonicals across pages, sitemap pages that nothing links to, internal redirects, and (when the browser step ran) whether the links, headings and structured data a browser shows are already in the HTML a bot is served. Rules only, no AI.",
  social: "Social links found on the homepage, then each public profile page read without logging in. Pages that need a login are reported as unchecked. When a public page states its audience in the description it shows to anyone (for example Facebook's \"621,509 followers\"), that count is shown. Instagram business and creator accounts are read through Meta's official API when the server owner has connected one, which adds their follower count and latest post.",
};

const LABEL: Record<ModuleRubric["module"], string> = {
  technical: "SEO", geo: "AI visibility", content: "Content and conversion", marketing: "Marketing", performance: "Speed", social: "Social media",
  citation: "AI citation potential", crawl: "Crawlability and rendering",
};

const blank = (body = "<html><head></head><body></body></html>"): SiteSnapshot => ({
  origin: "https://example.com", domain: "example.com",
  home: { url: "https://example.com/", finalUrl: "https://example.com/", status: 200, headers: {}, contentType: "text/html", body, truncated: false },
  pages: [], robotsTxt: null, robots: null, sitemapUrl: null, sitemapXml: null, llmsTxt: null, fetchedAt: new Date(0).toISOString(),
});

const PERFECT_PSI = {
  lighthouseResult: {
    categories: { performance: { score: 1 } },
    audits: {
      "largest-contentful-paint": { numericValue: 1000 }, "cumulative-layout-shift": { numericValue: 0 },
      "total-blocking-time": { numericValue: 0 }, "first-contentful-paint": { numericValue: 500 },
    },
  },
};

const toChecks = (outcomes: CheckOutcome[]): RubricCheck[] =>
  outcomes.map((o) => ({ id: o.id, weight: o.weight, label: LABELS[o.id] ?? "" }));

export async function rubricTable(): Promise<ModuleRubric[]> {
  const content = await runContentChecks(blank(), null);
  const marketing = await runMarketingChecks(blank(), null);
  const performance = await runPerformanceChecks("https://example.com/", {
    apiKey: "docs", quotaOk: () => true, fetchJson: async () => PERFECT_PSI,
  });
  const social = await runSocialChecks(
    blank('<html><body><a href="https://www.facebook.com/example">f</a></body></html>'),
    async () => ({ status: "found", lastActivityAt: "2026-09-01T00:00:00Z" }),
    undefined,
    Date.parse("2026-10-01T00:00:00Z"),
  );

  const modules: [ModuleRubric["module"], RubricCheck[]][] = [
    ["technical", toChecks(runTechnicalChecks(blank()))],
    ["geo", toChecks(runGeoChecks(blank()))],
    ["crawl", Object.entries(CRAWL_WEIGHTS).map(([id, weight]) => ({ id, weight, label: LABELS[id] ?? "" }))],
    ["citation", Object.entries(CITATION_WEIGHTS).map(([id, weight]) => ({ id, weight, label: LABELS[id] ?? "" }))],
    ["content", [...toChecks(content.outcomes), ...RUBRIC.map((r) => ({ id: r.id, weight: 5, label: LABELS[r.id] ?? "", ai: true }))]],
    ["marketing", [...toChecks(marketing.outcomes), ...MARKETING_RUBRIC.map((r) => ({ id: r.id, weight: 5, label: LABELS[r.id] ?? "", ai: true }))]],
    ["performance", toChecks(performance.outcomes)],
    ["social", toChecks(social.outcomes)],
  ];
  return modules.map(([module, checks]) => ({
    module, label: LABEL[module], weightInOverall: MODULE_WEIGHTS[module], source: SOURCES[module], checks,
  }));
}
