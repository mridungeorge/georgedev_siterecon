import * as cheerio from "cheerio";
import type { SiteSnapshot } from "@/lib/snapshot";
import type { CheckOutcome } from "@/lib/pipeline/schemas";
import { isAllowed, usagePreferences } from "@/lib/robots";
import { clip, makeChecker } from "./helpers";

export type CrawlerRole = "search" | "google" | "user" | "training";
export interface CrawlerInfo { bot: string; role: CrawlerRole; governs: string; scored?: boolean }

/**
 * What each AI crawler actually controls, taken from each operator's own documentation (read
 * December 2026). The distinction matters: GPTBot and ClaudeBot are the *training* crawlers, so
 * blocking them opts a site out of model training but does not remove it from ChatGPT or Claude
 * search. The search crawlers and Googlebot, which Google's AI Overviews and AI Mode follow, decide
 * whether the site can be cited. Only the four marked `scored` cost score. The rest are reported:
 * training crawlers as a choice, and user-triggered fetchers because several of their operators say
 * robots.txt may not apply to a page a person asked for.
 */
export const CRAWLERS: CrawlerInfo[] = [
  { bot: "OAI-SearchBot", role: "search", scored: true, governs: "ChatGPT search: whether the site can be shown and cited in ChatGPT answers" },
  { bot: "Claude-SearchBot", role: "search", scored: true, governs: "Claude search: whether the site can be shown and cited in Claude answers" },
  { bot: "PerplexityBot", role: "search", scored: true, governs: "Perplexity: whether the site can be shown and cited in Perplexity answers" },
  { bot: "Googlebot", role: "google", scored: true, governs: "Google Search and Google's AI Overviews and AI Mode, which follow Googlebot" },
  { bot: "Bingbot", role: "search", governs: "Bing Search, whose index Microsoft Copilot answers draw on" },
  { bot: "Applebot", role: "search", governs: "Siri, Spotlight and Safari search" },
  { bot: "meta-webindexer", role: "search", governs: "Meta AI: whether Meta's AI products can cite and link to the site" },
  { bot: "Amzn-SearchBot", role: "search", governs: "Amazon search experiences such as Alexa. Not used for model training" },
  { bot: "MistralAI-Index", role: "search", governs: "Mistral's search index. Not used for model training" },
  { bot: "DuckAssistBot", role: "search", governs: "DuckDuckGo's AI-assisted answers. Not used for model training" },
  { bot: "ChatGPT-User", role: "user", governs: "A page a ChatGPT user asked for. OpenAI says robots.txt rules may not apply" },
  { bot: "Claude-User", role: "user", governs: "A page a Claude user asked for" },
  { bot: "Perplexity-User", role: "user", governs: "A page a Perplexity user asked for. Perplexity says it generally ignores robots.txt" },
  { bot: "GPTBot", role: "training", governs: "OpenAI model training only. It does not affect ChatGPT search" },
  { bot: "ClaudeBot", role: "training", governs: "Anthropic model training only. It does not affect Claude search" },
  { bot: "Google-Extended", role: "training", governs: "Gemini and Vertex AI training only. Google Search, AI Overviews and AI Mode ignore it" },
  { bot: "Applebot-Extended", role: "training", governs: "Apple Intelligence training only. Siri and Spotlight search follow Applebot" },
  { bot: "meta-externalagent", role: "training", governs: "Meta AI model training" },
  { bot: "Amazonbot", role: "training", governs: "Amazon products and services, and possibly Amazon AI model training" },
  { bot: "MistralAI-Training", role: "training", governs: "Mistral model training only" },
  { bot: "CCBot", role: "training", governs: "Common Crawl's open dataset, which many AI models are trained on" },
];

/** For each known AI crawler: what it controls, and whether this site's robots.txt lets it in. */
export function crawlerAccess(s: SiteSnapshot): (CrawlerInfo & { allowed: boolean })[] {
  const path = new URL(s.home.finalUrl).pathname;
  return CRAWLERS.map((c) => ({ ...c, allowed: isAllowed(s.robots, c.bot, path) }));
}

/**
 * A snippet rule that keeps the page out of AI answers. Google documents that nosnippet, and
 * max-snippet:0 which means the same, also stop a page being used as a direct input for AI Overviews
 * and AI Mode. Returns the rule as written, or null.
 */
export function snippetBlock(s: SiteSnapshot, $: cheerio.CheerioAPI): string | null {
  const blocks = (v: string) => /\bnosnippet\b/i.test(v) || /\bmax-snippet\s*:\s*0\b/i.test(v);
  for (const el of $('meta[name="robots" i], meta[name="googlebot" i]').toArray()) {
    const content = $(el).attr("content") ?? "";
    if (blocks(content)) return `<meta name="${($(el).attr("name") ?? "robots").toLowerCase()}" content="${clip(content, 120)}">`;
  }
  const header = s.home.headers["x-robots-tag"] ?? "";
  return blocks(header) ? `X-Robots-Tag: ${clip(header, 120)}` : null;
}

/** What the report shows about AI access. Never scored on its own: the scored parts are checks. */
export interface AiAccess {
  crawlers: { bot: string; role: CrawlerRole; governs: string; allowed: boolean }[];
  /** What robots.txt declares for crawlers in general (Content-Signal or Content-Usage), or null when it declares nothing. */
  signals: { search: boolean | null; aiInput: boolean | null; aiTrain: boolean | null; lines: string[] } | null;
  /** The snippet rule that keeps the page out of AI answers, or null. */
  snippetBlock: string | null;
  llmsTxt: boolean;
}

export function aiAccess(s: SiteSnapshot): AiAccess {
  const path = new URL(s.home.finalUrl).pathname;
  const prefs = usagePreferences(s.robots, "*", path);
  return {
    crawlers: crawlerAccess(s).map(({ bot, role, governs, allowed }) => ({ bot, role, governs, allowed })),
    signals: prefs.lines.length > 0 ? { ...prefs, lines: prefs.lines.slice(0, 6) } : null,
    snippetBlock: snippetBlock(s, cheerio.load(s.home.body)),
    llmsTxt: s.llmsTxt !== null,
  };
}

/** Parseable dates that say when the page was written or last changed, from any of the usual places. */
function freshnessDates(s: SiteSnapshot, $: cheerio.CheerioAPI): string[] {
  const valid = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v)) && Date.parse(v) > Date.parse("1990-01-01");
  const found: string[] = [];
  const header = s.home.headers["last-modified"];
  if (valid(header)) found.push(header);
  $("time[datetime]").each((_, el) => {
    const v = $(el).attr("datetime");
    if (valid(v)) found.push(v);
  });
  $('meta[property="article:published_time"], meta[property="article:modified_time"], meta[property="og:updated_time"], meta[itemprop="dateModified"], meta[itemprop="datePublished"]').each((_, el) => {
    const v = $(el).attr("content");
    if (valid(v)) found.push(v);
  });
  const walk = (node: unknown, depth: number): void => {
    if (depth > 8 || node === null || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((item) => walk(item, depth + 1));
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if ((key === "dateModified" || key === "datePublished") && valid(value)) found.push(value);
      else walk(value, depth + 1);
    }
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).text()), 0);
    } catch {
      // invalid JSON-LD is ignored
    }
  });
  return found;
}

const ORGANISATION_TYPES = new Set([
  "Organization", "Corporation", "LocalBusiness", "Store", "OnlineStore", "OnlineBusiness",
  "ProfessionalService", "Restaurant", "NGO", "EducationalOrganization", "MedicalOrganization",
]);

/** Every @type used in the page's valid JSON-LD, including nested and @graph items. */
function jsonLdTypes($: cheerio.CheerioAPI): Set<string> {
  const types = new Set<string>();
  const walk = (node: unknown, depth: number): void => {
    if (depth > 8 || node === null || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((item) => walk(item, depth + 1));
    const record = node as Record<string, unknown>;
    const type = record["@type"];
    for (const t of Array.isArray(type) ? type : [type]) if (typeof t === "string") types.add(t);
    for (const value of Object.values(record)) walk(value, depth + 1);
  };
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      walk(JSON.parse($(el).text()), 0);
    } catch {
      // invalid JSON-LD is ignored
    }
  });
  return types;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

export function runGeoChecks(s: SiteSnapshot): CheckOutcome[] {
  const { outcomes, check } = makeChecker("geo");
  const $ = cheerio.load(s.home.body);
  const url = s.home.finalUrl;
  const path = new URL(url).pathname;
  const robotsUrl = `${s.origin}/robots.txt`;

  // Only crawlers that decide whether the site can be cited are scored. Training crawlers are not:
  // blocking them is a legitimate choice, and it does not remove the site from AI search.
  for (const c of CRAWLERS.filter((x) => x.scored)) {
    check(`ai-crawler-${c.bot.toLowerCase()}`, c.role === "google" ? 6 : 10, isAllowed(s.robots, c.bot, path), {
      severity: c.role === "google" ? "critical" : "high", effort: "low",
      title: `robots.txt blocks ${c.bot}`,
      detail: `${c.bot} is not allowed to read this page. It controls ${c.governs}, so the site cannot be cited there.`,
      fix: `Remove the Disallow rule for ${c.bot} in robots.txt, unless keeping the site out of that product is deliberate.`,
      evidence: [{ url: robotsUrl, note: `${c.bot} is disallowed for ${path}` }],
    });
  }

  // A snippet rule is read before the scripts are stripped below.
  const blockedBy = snippetBlock(s, $);
  check("ai-snippets", 3, blockedBy === null, {
    severity: "high", effort: "low",
    title: "A no-snippet rule keeps this page out of Google's AI answers",
    detail: "The page forbids text snippets. Google documents that nosnippet (and max-snippet:0, which means the same) also stops a page being used as a direct input for AI Overviews and AI Mode, so it cannot be quoted or linked there. Search results also show it with no description.",
    fix: "Remove nosnippet (or max-snippet:0) from the robots meta tag and the X-Robots-Tag header. To hold back one part of a page, mark only that part with the data-nosnippet attribute.",
    evidence: [{ url, note: "a snippet rule that also applies to AI Overviews and AI Mode", ...(blockedBy ? { quote: blockedBy } : {}) }],
  });

  // Only when robots.txt declares usage preferences: do they turn AI answers or search away?
  const prefs = usagePreferences(s.robots, "*", path);
  if (prefs.lines.length > 0) {
    const refused = [prefs.search === false ? "search" : "", prefs.aiInput === false ? "use in AI answers" : ""].filter(Boolean);
    check("ai-usage-signals", 3, refused.length === 0, {
      severity: "high", effort: "low",
      title: `robots.txt asks crawlers not to use the site for ${refused.join(" or ")}`,
      detail: "robots.txt carries a usage preference (a Content-Signal or Content-Usage line) that refuses this use. Crawlers that honour it will leave the site out of search results or AI answers, even though no Disallow rule blocks them. Refusing AI training alone is a choice and is not counted here.",
      fix: "If the site should appear in search and AI answers, set search=yes and ai-input=yes on the Content-Signal line (or search=y and ai-use=y on a Content-Usage line). Keep ai-train=no if you want to stay out of model training.",
      evidence: prefs.lines.slice(0, 3).map((line) => ({ url: robotsUrl, note: "usage preference declared for all crawlers", quote: clip(line) })),
    });
  }

  // Most AI crawlers do not run JavaScript. What matters is the text in the HTML itself.
  $("script, style, noscript, template, svg").remove();
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const wordCount = words(bodyText);
  // When the optional browser render ran, a gap between what a browser sees and what is in the
  // raw HTML is direct proof that AI crawlers are missing content.
  const browserWords = s.rendered?.words ?? 0;
  const jsOnly = browserWords >= 150 && wordCount < 150;
  check("content-in-html", 20, wordCount >= 150, {
    severity: "critical", effort: "high",
    title: jsOnly
      ? `Only ${wordCount} words are in the HTML, but a browser shows ${browserWords}`
      : `Only ${wordCount} words of content are in the HTML of the page`,
    detail: jsOnly
      ? "A real browser shows far more text than the HTML contains, so the content is added by JavaScript. Most AI crawlers do not run JavaScript and see an almost empty page."
      : "Most AI crawlers do not run JavaScript. If the content only appears after scripts run, they see an almost empty page.",
    fix: "Render the main content on the server (SSR or static generation) so it is present in the initial HTML.",
    evidence: [{
      url,
      note: jsOnly
        ? `${wordCount} words in the raw HTML against ${browserWords} words in a real browser`
        : `${wordCount} words of visible text in the raw HTML`,
      ...(bodyText ? { quote: clip(bodyText) } : {}),
    }],
  });

  const fresh = cheerio.load(s.home.body);
  const types = jsonLdTypes(fresh);
  check("organisation-schema", 12, [...types].some((t) => ORGANISATION_TYPES.has(t)), {
    severity: "medium", effort: "medium",
    title: "No organisation schema tells AI systems who runs this site",
    detail: "Organization or LocalBusiness markup gives AI systems a reliable source for the brand name, logo, location and profiles.",
    fix: "Add Organization (or LocalBusiness) JSON-LD with name, url, logo, sameAs links and contact details.",
    evidence: [{ url, note: types.size ? `schema types found: ${[...types].join(", ")}` : "no JSON-LD types found" }],
  });

  const questionHeadings = fresh("h2, h3").filter((_, el) => fresh(el).text().trim().endsWith("?"));
  check("question-headings", 10, questionHeadings.length > 0 || types.has("FAQPage") || types.has("QAPage"), {
    severity: "medium", effort: "medium",
    title: "The page does not answer questions in a form AI systems can lift",
    detail: "AI answers are built from passages that directly answer a question. Question headings with a short answer underneath are the easiest to cite.",
    fix: "Add an FAQ or question-style H2 and H3 headings, each followed by a direct two-to-three sentence answer.",
    evidence: [{ url, note: "no question headings and no FAQPage schema" }],
  });

  // Only when the page has question headings: a question with no answer under it gives an AI nothing to quote.
  if (questionHeadings.length > 0) {
    const unanswered = questionHeadings.toArray().filter((el) => {
      const next = fresh(el).next();
      const tag = String(next.prop("tagName") ?? "").toLowerCase();
      if (tag === "p") {
        const n = words(next.text().replace(/\s+/g, " ").trim());
        return n < 20 || n > 200;
      }
      if (tag === "ul" || tag === "ol") return next.children("li").length < 2;
      return true;
    });
    check("question-answers", 3, unanswered.length === 0, {
      severity: "medium", effort: "low",
      title: `${unanswered.length} question heading${unanswered.length === 1 ? " has" : "s have"} no answer directly beneath ${unanswered.length === 1 ? "it" : "them"}`,
      detail: "AI answer engines lift the passage that sits right under a question. When the next thing after the question is another heading, a very short line or a long wall of text, there is nothing clean to quote.",
      fix: "Put a direct answer of two to four sentences (about 20 to 100 words) immediately under each question heading, then add detail after it.",
      evidence: unanswered.slice(0, 4).map((el) => ({ url, note: "no answer directly beneath this question", quote: clip(fresh(el).text()) })),
    });
  }

  const paragraphs = fresh("p").map((_, el) => fresh(el).text().replace(/\s+/g, " ").trim()).get();
  const citable = paragraphs.find((p) => words(p) >= 40 && words(p) <= 200);
  check("citable-passage", 14, Boolean(citable), {
    severity: "medium", effort: "medium",
    title: "No paragraph is substantial enough to be quoted",
    detail: "AI systems quote self-contained passages of roughly 40 to 200 words. Short fragments and slogans do not get cited.",
    fix: "Add at least one paragraph that explains what the business does, for whom and why, in plain complete sentences.",
    evidence: [{ url, note: `${paragraphs.length} paragraphs found, none between 40 and 200 words` }],
  });

  check("llms-txt", 1, s.llmsTxt !== null, {
    severity: "low", effort: "low",
    title: "The site has no llms.txt file",
    detail: "llms.txt is a convention that gives AI agents a short guide to the site. Google confirmed in June 2026 that Search and its AI features do not use it and that it neither helps nor harms visibility there. Some other AI tools read it, so it is worth one point and no more.",
    fix: "Add a /llms.txt with a one-paragraph summary of the business and links to its most important pages.",
    evidence: [{ url: `${s.origin}/llms.txt`, note: "not found" }],
  });

  const dates = freshnessDates(s, fresh);
  check("freshness-signals", 4, dates.length > 0, {
    severity: "low", effort: "low",
    title: "Nothing on the page says when it was written or last updated",
    detail: "Google's guidance for its AI features asks for facts that are accurate and up to date, and AI answer engines favour pages that show they are current. A machine-readable date (a Last-Modified header, a <time datetime> element, or datePublished/dateModified in the schema) is how they tell.",
    fix: "Add dateModified (and datePublished) to the page's JSON-LD, or wrap the \"last updated\" date in <time datetime=\"2026-01-31\">.",
    evidence: [{ url, note: "no Last-Modified header, <time datetime>, article date meta tag or schema date found" }],
  });

  return outcomes;
}
