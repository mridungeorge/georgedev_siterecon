// What each fixture site must produce. `expect` findings must appear. `absent` findings must not.
// `exact` means nothing else may appear in the checked modules. `error` means the scan itself must
// stop with that error (a site that forbids crawlers, or serves a bot challenge).

export interface Truth {
  expect: string[];
  absent?: string[];
  exact?: boolean;
  error?: string;
}

export const TRUTH: Record<string, Truth> = {
  "healthy-bakery": { expect: [], exact: true },

  "bare-page": {
    expect: [
      "technical:title", "technical:meta-description", "technical:single-h1", "technical:canonical", "technical:html-lang",
      "technical:viewport", "technical:robots-txt", "technical:sitemap", "technical:structured-data", "technical:open-graph", "technical:hsts",
      "geo:content-in-html", "geo:organisation-schema", "geo:question-headings", "geo:citable-passage", "geo:llms-txt", "geo:freshness-signals",
      "content:cta-present", "content:headline-clear", "content:contact-info", "content:trust-signals", "content:navigation",
      "social:has-profiles", "social:key-platforms", "social:schema-sameas",
    ],
    absent: [
      "technical:status-ok", "technical:https", "technical:indexable", "technical:image-alt", "technical:title-length",
      "technical:meta-description-length", "technical:not-truncated", "geo:ai-crawler-oai-searchbot", "geo:ai-crawler-googlebot", "social:profile-links-valid",
    ],
  },

  noindex: { expect: ["technical:indexable"], absent: ["technical:title", "geo:content-in-html"], exact: true },

  "ai-blocked": {
    expect: ["geo:ai-crawler-oai-searchbot", "geo:ai-crawler-claude-searchbot"],
    absent: ["geo:ai-crawler-perplexitybot", "geo:ai-crawler-googlebot"],
    exact: true,
  },

  // Blocking the training crawlers (GPTBot, ClaudeBot, Google-Extended, CCBot) is a choice, never a finding.
  "training-opt-out": { expect: [], exact: true },

  "js-shell": {
    expect: ["geo:content-in-html", "technical:meta-description", "technical:single-h1", "technical:structured-data"],
    absent: ["technical:viewport", "technical:title", "technical:html-lang"],
  },

  "broken-meta": {
    expect: ["technical:title-length", "technical:meta-description-length", "technical:single-h1", "technical:image-alt"],
    absent: ["technical:title", "technical:meta-description", "technical:viewport", "technical:html-lang"],
  },

  "no-contact-cta": {
    expect: [
      "content:cta-present", "content:contact-info", "content:trust-signals", "content:navigation",
      "social:has-profiles", "social:key-platforms", "social:schema-sameas",
      "technical:robots-txt", "technical:sitemap", "geo:llms-txt", "geo:question-headings", "geo:freshness-signals",
    ],
    absent: [
      "technical:title", "technical:meta-description", "technical:viewport", "technical:structured-data",
      "content:headline-clear", "geo:organisation-schema", "geo:citable-passage",
    ],
  },

  // One seeded problem each, on an otherwise healthy site, so every new check has a case it must catch
  // and a clean control (the healthy bakery, which must report nothing).
  // Broken JSON-LD is ignored by search engines, so the page also counts as having no structured data.
  "schema-broken": {
    // The ratings were inside the broken block, so they are lost with it.
    expect: ["technical:json-ld-valid", "technical:structured-data", "geo:organisation-schema", "social:schema-sameas", "marketing:reviews-markup"],
    absent: ["technical:schema-complete"],
    exact: true,
  },
  "schema-incomplete": { expect: ["technical:schema-complete"], absent: ["technical:json-ld-valid", "technical:structured-data"], exact: true },
  "bad-canonical": { expect: ["technical:canonical-valid"], absent: ["technical:canonical"], exact: true },
  "broken-link": { expect: ["technical:broken-links"], exact: true },
  "duplicate-pages": {
    expect: ["technical:pages-titles", "technical:pages-descriptions", "technical:pages-h1", "technical:pages-content"],
    exact: true,
  },
  "no-security-headers": { expect: ["technical:security-headers"], absent: ["technical:hsts"], exact: true },
  "layout-shift": { expect: ["technical:heading-order", "technical:image-dimensions"], absent: ["technical:image-alt", "geo:question-headings"], exact: true },
  "bad-sitemap": { expect: ["technical:sitemap-quality"], absent: ["technical:sitemap"], exact: true },
  "robots-no-sitemap": { expect: ["technical:robots-sitemap"], absent: ["technical:robots-txt"], exact: true },
  "no-https-redirect": { expect: ["technical:https-redirect"], absent: ["technical:https"], exact: true },
  "www-duplicate": { expect: ["technical:host-redirect"], exact: true },
  "soft-404": { expect: ["technical:soft-404"], exact: true },
  "hreflang-broken": { expect: ["technical:hreflang-valid"], exact: true },
  // An article that names no author also cites no outside source.
  "article-no-author": { expect: ["technical:article-authorship", "citation:authority"], absent: ["technical:schema-complete"], exact: true },
  "unanswered-question": { expect: ["geo:question-answers"], absent: ["geo:question-headings"], exact: true },
  "no-analytics": { expect: ["marketing:analytics"], exact: true },
  "no-lead-capture": { expect: ["marketing:lead-capture"], exact: true },
  "no-offer": { expect: ["marketing:offer-clarity"], exact: true },
  "no-content-hub": { expect: ["marketing:content-hub"], exact: true },
  "no-review-markup": { expect: ["marketing:reviews-markup"], exact: true },
  "no-guarantee": { expect: ["marketing:risk-reversal"], exact: true },
  // With the figures taken out, the homepage also has nothing concrete an AI could quote.
  "vague-proof": { expect: ["marketing:specific-proof", "citation:facts"], absent: ["content:trust-signals"], exact: true },
  "one-contact-route": { expect: ["marketing:contact-channels", "content:contact-info"], exact: true },
  // The About page is in the sitemap but nothing links to it any more.
  "no-trust-pages": { expect: ["content:about-page", "content:policy-pages", "crawl:orphan-pages"], absent: ["content:navigation"], exact: true },
  "stale-copyright": { expect: ["content:copyright-year"], exact: true },
  "thin-homepage": { expect: ["content:content-depth"], absent: ["geo:content-in-html"], exact: true },
  "hard-to-read": { expect: ["content:readability"], absent: ["content:content-depth"], exact: true },

  // Crawlability and citation potential: one problem each, on the otherwise healthy site.
  "canonical-to-home": { expect: ["crawl:canonical-consistency"], absent: ["technical:canonical-valid"], exact: true },
  "faq-no-schema": { expect: [], exact: true },
  // Search guidance as of December 2026: snippet rules, usage preferences, retired markup, a failing robots.txt.
  "no-snippet": { expect: ["geo:ai-snippets"], absent: ["technical:indexable"], exact: true },
  "ai-input-refused": { expect: ["geo:ai-usage-signals"], absent: ["geo:ai-crawler-oai-searchbot"], exact: true },
  "ai-train-refused": { expect: [], exact: true },
  "retired-schema": { expect: ["technical:schema-current"], absent: ["technical:json-ld-valid"], exact: true },
  "robots-error": { expect: ["technical:robots-reachable", "technical:robots-txt"], absent: ["geo:ai-crawler-googlebot"] },
  "wall-of-text": { expect: ["citation:structure"], absent: ["geo:citable-passage"], exact: true },
  "vague-claims": { expect: ["citation:clarity"], exact: true },
  "no-entity-opening": { expect: ["citation:entity-early"], absent: ["citation:definition"], exact: true },

  "blocked-by-robots": { expect: [], error: "BlockedByRobotsError" },
  "bot-challenge": { expect: [], error: "TargetUnreachableError" },
};
