import { describe, it, expect } from "vitest";
import { aiAccess, crawlerAccess, CRAWLERS, runGeoChecks } from "@/lib/checks/geo";
import { FindingSchema } from "@/lib/pipeline/schemas";
import { page, snap } from "./helpers/snap";

const PASSAGE = "Acme Storage is an Australian retailer of modular shelving for small homes. " +
  "Every system is cut to size in Melbourne, ships flat packed within five working days, " +
  "and comes with a free design consultation so customers can plan a wardrobe, pantry or garage before they buy anything.";

const GOOD = `<html><head>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite"},{"@type":["Organization","Store"],"name":"Acme"}]}</script>
</head><body><h1>Shelving</h1><time datetime="2026-09-01">1 September 2026</time><p>${PASSAGE}</p><h2>How long does delivery take?</h2><p>${PASSAGE}</p><p>${PASSAGE}</p><p>${PASSAGE}</p></body></html>`;

const failed = (o: ReturnType<typeof runGeoChecks>) => o.filter((x) => !x.passed).map((x) => x.id);

describe("runGeoChecks", () => {
  it("passes a page that is open to AI crawlers and easy to cite", () => {
    const outcomes = runGeoChecks(snap(GOOD, { llmsTxt: "# Acme", robotsTxt: "User-agent: *\nAllow: /" }));
    expect(failed(outcomes)).toEqual([]);
    // question-answers only exists when the page has question headings, so it is on top of the 100
    expect(outcomes.filter((o) => o.id !== "question-answers").reduce((sum, o) => sum + o.weight, 0)).toBe(100);
  });

  it("reports each AI search crawler that robots.txt blocks, quoting the rule's agent", () => {
    const outcomes = runGeoChecks(snap(GOOD, { llmsTxt: "# Acme", robotsTxt: "User-agent: OAI-SearchBot\nUser-agent: Claude-SearchBot\nDisallow: /" }));
    expect(failed(outcomes).sort()).toEqual(["ai-crawler-claude-searchbot", "ai-crawler-oai-searchbot"]);
    const f = outcomes.find((o) => o.id === "ai-crawler-oai-searchbot")!.finding!;
    expect(f.evidence[0].url).toBe("https://example.com/robots.txt");
    expect(f.title).toContain("OAI-SearchBot");
    expect(f.detail).toMatch(/ChatGPT/);
  });

  it("flags a blocked PerplexityBot", () => {
    const ids = failed(runGeoChecks(snap(GOOD, { llmsTxt: "x", robotsTxt: "User-agent: PerplexityBot\nDisallow: /" })));
    expect(ids).toEqual(["ai-crawler-perplexitybot"]);
  });

  it("flags a blocked Googlebot and says Google's AI Overviews follow it", () => {
    const outcomes = runGeoChecks(snap(GOOD, { llmsTxt: "x", robotsTxt: "User-agent: Googlebot\nDisallow: /" }));
    expect(failed(outcomes)).toEqual(["ai-crawler-googlebot"]);
    expect(outcomes.find((o) => o.id === "ai-crawler-googlebot")!.finding!.detail).toMatch(/AI Overviews/);
  });

  it("does not penalise blocking the AI training crawlers, which is a legitimate choice", () => {
    const robots = "User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: Google-Extended\nUser-agent: CCBot\nDisallow: /";
    const ids = failed(runGeoChecks(snap(GOOD, { llmsTxt: "# Acme", robotsTxt: robots })));
    expect(ids).toEqual([]);
  });

  it("treats no robots.txt as open to AI crawlers", () => {
    const ids = failed(runGeoChecks(snap(GOOD, { llmsTxt: "# Acme" })));
    expect(ids.filter((id) => id.startsWith("ai-crawler"))).toEqual([]);
  });

  it("flags a JavaScript-only shell with nothing for an AI crawler to read", () => {
    const shell = `<html><body><div id="root"></div><script>${"var x=1;".repeat(500)}</script><style>.a{}</style></body></html>`;
    const outcomes = runGeoChecks(snap(shell));
    expect(failed(outcomes)).toEqual(expect.arrayContaining([
      "content-in-html", "organisation-schema", "question-headings", "citable-passage", "llms-txt", "freshness-signals",
    ]));
    for (const o of outcomes.filter((x) => !x.passed)) expect(() => FindingSchema.parse(o.finding)).not.toThrow();
  });

  it("accepts FAQPage schema in place of question headings", () => {
    const html = GOOD.replace("<h2>How long does delivery take?</h2>", "<h2>Delivery</h2>")
      .replace('{"@type":"WebSite"}', '{"@type":"FAQPage"}');
    expect(failed(runGeoChecks(snap(html, { llmsTxt: "x" })))).not.toContain("question-headings");
  });

  describe("ai-snippets (rules that also keep a page out of Google's AI Overviews and AI Mode)", () => {
    const withMeta = (content: string, name = "robots") => GOOD.replace("<head>", `<head><meta name="${name}" content="${content}">`);
    const ids = (html: string, headers: Record<string, string> = {}) =>
      failed(runGeoChecks({ ...snap(html, { llmsTxt: "x" }), home: page("https://example.com/", html, { headers }) }));

    it("flags nosnippet in the robots meta tag and quotes the tag", () => {
      const outcomes = runGeoChecks(snap(withMeta("index, nosnippet"), { llmsTxt: "x" }));
      const f = outcomes.find((o) => o.id === "ai-snippets")!.finding!;
      expect(f.evidence[0].quote).toContain("nosnippet");
      expect(f.detail).toMatch(/AI Overviews and AI Mode/);
    });
    it("flags max-snippet:0, a googlebot tag and the X-Robots-Tag header", () => {
      expect(ids(withMeta("max-snippet:0"))).toEqual(["ai-snippets"]);
      expect(ids(withMeta("nosnippet", "googlebot"))).toEqual(["ai-snippets"]);
      expect(ids(GOOD, { "x-robots-tag": "nosnippet" })).toEqual(["ai-snippets"]);
    });
    it("passes a page that only limits the snippet length or the image preview", () => {
      expect(ids(withMeta("max-snippet:160, max-image-preview:large"))).toEqual([]);
      expect(ids(withMeta("max-snippet:-1"))).toEqual([]);
    });
  });

  describe("ai-usage-signals (only when robots.txt declares usage preferences)", () => {
    const run = (robotsTxt: string) => runGeoChecks(snap(GOOD, { llmsTxt: "x", robotsTxt }));
    const has = (o: ReturnType<typeof runGeoChecks>) => o.some((x) => x.id === "ai-usage-signals");

    it("is not scored when robots.txt declares none", () => {
      expect(has(run("User-agent: *\nAllow: /"))).toBe(false);
    });
    it("passes when search and AI answers are allowed, even if AI training is refused", () => {
      const outcomes = run("User-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nAllow: /");
      expect(has(outcomes)).toBe(true);
      expect(failed(outcomes)).toEqual([]);
    });
    it("flags a Content-Signal that refuses use in AI answers, quoting the line", () => {
      const outcomes = run("User-agent: *\nContent-Signal: search=yes, ai-input=no\nAllow: /");
      expect(failed(outcomes)).toEqual(["ai-usage-signals"]);
      const f = outcomes.find((o) => o.id === "ai-usage-signals")!.finding!;
      expect(f.title).toMatch(/AI answers/);
      expect(f.evidence[0].quote).toContain("ai-input=no");
      expect(f.evidence[0].url).toBe("https://example.com/robots.txt");
    });
    it("reads the IETF Content-Usage spelling too", () => {
      expect(failed(run("User-agent: *\nContent-Usage: search=n\nAllow: /"))).toEqual(["ai-usage-signals"]);
      expect(failed(run("User-agent: *\nContent-Usage: train-ai=n\nAllow: /"))).toEqual([]);
    });
  });

  it("returns outcomes instead of throwing on broken input", () => {
    expect(runGeoChecks(snap('<script type="application/ld+json">{oops</script><p>')).length).toBe(11);
  });

  describe("freshness-signals", () => {
    const base = GOOD.replace('<time datetime="2026-09-01">1 September 2026</time>', "");
    const ids = (html: string, headers: Record<string, string> = {}) =>
      failed(runGeoChecks({ ...snap(html, { llmsTxt: "x" }), home: page("https://example.com/", html, { headers }) }));

    it("fails when nothing on the page says when it was written or updated", () => {
      expect(ids(base)).toContain("freshness-signals");
    });
    it("passes with a <time datetime> element", () => {
      expect(ids(GOOD)).not.toContain("freshness-signals");
    });
    it("passes with dateModified in the structured data", () => {
      const html = base.replace('{"@type":"WebSite"}', '{"@type":"WebPage","dateModified":"2026-08-30"}');
      expect(ids(html)).not.toContain("freshness-signals");
    });
    it("passes with an article:modified_time meta tag", () => {
      const html = base.replace("</head>", '<meta property="article:modified_time" content="2026-08-30T10:00:00Z"></head>');
      expect(ids(html)).not.toContain("freshness-signals");
    });
    it("passes with a Last-Modified response header", () => {
      expect(ids(base, { "last-modified": "Tue, 01 Sep 2026 10:00:00 GMT" })).not.toContain("freshness-signals");
    });
    it("ignores a date that is not a real date", () => {
      const html = base.replace("<h1>", '<time datetime="soon">soon</time><h1>');
      expect(ids(html)).toContain("freshness-signals");
    });
  });
});

describe("crawlerAccess (what each AI crawler is allowed to do)", () => {
  const rows = (robotsTxt: string | null) => crawlerAccess(snap(GOOD, { robotsTxt }));
  const row = (robotsTxt: string | null, bot: string) => rows(robotsTxt).find((r) => r.bot === bot)!;

  it("only scores the four crawlers that decide citation, however many are listed", () => {
    const everyOther = CRAWLERS.filter((c) => !c.scored).map((c) => `User-agent: ${c.bot}`).join("\n");
    expect(CRAWLERS.filter((c) => c.scored).map((c) => c.bot)).toEqual(["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot"]);
    expect(failed(runGeoChecks(snap(GOOD, { llmsTxt: "x", robotsTxt: `${everyOther}\nDisallow: /` })))).toEqual([]);
  });
  it("lists the user-requested fetchers and the newer search and training crawlers", () => {
    const bots = rows(null).map((r) => r.bot);
    expect(bots).toEqual(expect.arrayContaining(["ChatGPT-User", "Claude-User", "Perplexity-User", "Bingbot", "meta-webindexer", "MistralAI-Index", "Amzn-SearchBot", "DuckAssistBot", "meta-externalagent", "MistralAI-Training"]));
    expect(row(null, "ChatGPT-User").role).toBe("user");
  });
  it("lists search crawlers, the Google crawler and training crawlers, each with what it governs", () => {
    const all = rows(null);
    expect(all.map((r) => r.role)).toEqual(expect.arrayContaining(["search", "google", "user", "training"]));
    for (const r of all) expect(r.governs.length).toBeGreaterThan(10);
    expect(all.map((r) => r.bot)).toEqual(expect.arrayContaining(["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "GPTBot", "ClaudeBot", "Google-Extended", "CCBot"]));
  });
  it("marks every crawler allowed when there is no robots.txt", () => {
    expect(rows(null).every((r) => r.allowed)).toBe(true);
  });
  it("reports a blocked crawler as blocked and the others as allowed", () => {
    const robots = "User-agent: GPTBot\nDisallow: /";
    expect(row(robots, "GPTBot").allowed).toBe(false);
    expect(row(robots, "OAI-SearchBot").allowed).toBe(true);
  });
  it("says GPTBot is for training, not for ChatGPT search, so blocking it is not a visibility problem", () => {
    expect(row(null, "GPTBot").governs).toMatch(/training/i);
    expect(row(null, "OAI-SearchBot").governs).toMatch(/ChatGPT/);
  });
});

describe("question-answers (only when the page has question headings)", () => {
  const ids = (html: string) => runGeoChecks(snap(html, { llmsTxt: "x" })).map((o) => o.id);
  const ANSWER = "Delivery takes five working days for most orders. Larger orders that ship from our Melbourne warehouse can take up to ten days, and we email a tracking link the day your order leaves.";

  it("is not scored without question headings", () => {
    expect(ids(GOOD.replace("<h2>How long does delivery take?</h2>", "<h2>Delivery</h2>"))).not.toContain("question-answers");
  });
  const QUESTION = "<h2>How long does delivery take?</h2>";
  const run = (afterQuestion: string) => runGeoChecks(snap(GOOD.replace(`${QUESTION}<p>${PASSAGE}</p>`, `${QUESTION}${afterQuestion}`), { llmsTxt: "x" }));
  const scored = (o: ReturnType<typeof runGeoChecks>) => o.map((x) => x.id).includes("question-answers");
  const failedQa = (o: ReturnType<typeof runGeoChecks>) => o.filter((x) => !x.passed).map((x) => x.id).includes("question-answers");

  it("passes when the question is followed directly by an answer of a sensible length", () => {
    const outcomes = run(`<p>${ANSWER}</p>`);
    expect(scored(outcomes)).toBe(true);
    expect(failedQa(outcomes)).toBe(false);
  });
  it("accepts a list as the answer", () => {
    expect(failedQa(run("<ul><li>Five working days for most orders</li><li>Up to ten days for large orders</li></ul>"))).toBe(false);
  });
  it("flags a question that is followed by another heading", () => {
    const outcomes = run("<h2>Next</h2><p>Soon.</p>");
    expect(failedQa(outcomes)).toBe(true);
    expect(outcomes.find((o) => o.id === "question-answers")!.finding!.evidence[0].quote).toContain("How long does delivery take?");
  });
  it("flags an answer that is too short to be quoted", () => {
    expect(failedQa(run("<p>Five days.</p>"))).toBe(true);
  });
});

describe("aiAccess (the AI crawler access section of the report)", () => {
  it("reports each crawler, the declared usage preferences, snippet rules and llms.txt", () => {
    const html = GOOD.replace("<head>", '<head><meta name="robots" content="nosnippet">');
    const a = aiAccess(snap(html, { llmsTxt: "# Acme", robotsTxt: "User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nContent-Signal: search=yes, ai-input=yes, ai-train=no\nAllow: /" }));
    expect(a.crawlers.find((c) => c.bot === "GPTBot")!.allowed).toBe(false);
    expect(a.crawlers.find((c) => c.bot === "OAI-SearchBot")!.allowed).toBe(true);
    expect(a.signals).toMatchObject({ search: true, aiInput: true, aiTrain: false });
    expect(a.snippetBlock).toContain("nosnippet");
    expect(a.llmsTxt).toBe(true);
  });
  it("says nothing was declared when robots.txt has no usage preference", () => {
    const a = aiAccess(snap(GOOD));
    expect(a.signals).toBeNull();
    expect(a.snippetBlock).toBeNull();
    expect(a.llmsTxt).toBe(false);
  });
});
