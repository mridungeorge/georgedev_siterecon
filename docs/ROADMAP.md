# Roadmap and status

## Built and tested

- The audit: SEO, AI visibility, content and conversion, speed, social, competitors, marketing ideas, fix prompt
- Rate limiting, quotas, queue, cancellation, SSRF protection
- The Python fetch service, including a real Chromium render run through the killable-subprocess path (checked by hand on this machine against example.com and georgemridun.dev; not part of the automated tests)
- `/methodology`, `/accuracy`, `/api/accuracy`, MLflow logging
- Eval harness (9 fixture sites, 48 seeded problems) and an adversarial set (10 cases). Both run in CI, and the deploy workflow only starts after CI succeeds on a push to master. The adversarial competitor case was checked with a mutation test (the defence removed, the case fails).
- The portfolio section (`george-portfolio`, hidden until `NEXT_PUBLIC_SITERECON_URL` is set)
- Report downloads as Markdown and JSON, and a permalink

## Written but not run

These need a real VM, which was not available during the build.

- The fetch service image was built and run on 2026-10-06 with the hardened flags from `deploy/vm/run-fetch.sh` (non-root, `--read-only`, `--cap-drop=ALL`, no-new-privileges, pid, memory and CPU limits). Chromium rendered real pages inside it, and loopback, metadata and IP-literal addresses were refused. That run found one bug, fixed in the Dockerfile: the app user has no home directory, so Chromium died at launch until `HOME=/tmp` was set. Not yet tried on the VM itself: the iptables egress rules, and the Docker build on a 1 GB e2-micro.
- `deploy/vm/setup.sh`, `egress-rules.sh` and `verify-egress.sh` have only been syntax-checked.
- The GitHub workflows have never run. `deploy.yml` needs the variables listed at its top.

## Checked against the real services

- **NVIDIA NIM**: checked live on 2026-10-06 with a real key. It accepts JSON mode (HTTP 200, about 2 s a call), and the content review, competitor discovery and marketing ideas all returned output that passed validation. Full scans of georgemridun.dev took 44 to 116 s.
- **GitHub API, Jina Reader, Chromium, Hacker News**: exercised in the same scans.

## Not verified against the real services

Gemini (the fallback), Tavily, MLflow and the Instagram Graph API reader (`lib/social/instagram.ts`) are tested against fakes only. The Instagram reader needs a connected professional account and a token, and Business Discovery has not yet been confirmed to work with this app's token in development mode.

## Also checked live (2026-10-06)

- **PageSpeed Insights**, with a real key (Google refuses keyless calls). The speed module scored real pages. Scores for the same site moved noticeably between runs (40 and 100 on georgemridun.dev), which is how lab measurements behave, so treat the speed score as indicative.
- **Content review against the real model.** Eight live runs showed the model answering only some of the four questions, quoting short button text, and adding or dropping commas when copying. The review now matches quotes ignoring punctuation and typography (the words and their order must still match), accepts three-word quotes, and asks once more for missing answers. Before this, 12 of 32 answers were thrown away. The evidence rule itself is unchanged.

## Known gaps (deferred review findings)

- The browser request filter is best effort. Playwright does not route service-worker traffic through it, and a DNS-rebinding name can pass its check and then resolve privately. The container firewall is the boundary, which is why the deploy refuses to start the container without it.
- If Scrapling's setup hook fails silently, the page has already loaded before the failure is noticed. Only two numbers leave the worker, but the filter is not guaranteed for that one load.
- The deploy builds on the live machine (`npm run build` rewrites `.next` under the running server) and can pull the container image before the new one is published. A deploy that follows a change to `fetch-service/` may start the previous image until the next deploy.
- `/usr/bin/env npm` in the systemd unit needs npm on the default PATH (an nvm install would need `Environment=PATH=...`).
- Social is scored on 65 weight units when the fetch service is absent, yet still counts 15% of the overall score.
- A failure after MLflow's run is created can leave that run marked RUNNING.

- `extractJson` is slow on huge whitespace and fails when prose before the JSON contains `[`.
- AI quote matching is not Unicode-normalised, so curly versus straight quotes can drop a genuine quote.
- The live-progress parser breaks on the U+2028 character.
- "Couldn't check" text names providers and status codes.
- Trailing-dot hostnames and redirect targets get separate cache and per-target buckets.
- robots.txt answering 5xx is treated as allow-all (the standard says disallow-all).
- The organisation-schema check misses full-IRI types and LocalBusiness subtypes such as Dentist.
- Page bodies are always read as UTF-8.
- Bare domains always use https, with no http fallback.
- Four unusual IPv6 ranges are not blocked (probably unroutable on GCP).
- The overall score is reweighted, without saying so, when PageSpeed is missing.
- A vision-model review of a screenshot is deliberately not built. Anything a vision model says about layout cannot be verified by quoting the page, which is the evidence rule every AI claim here must meet, so it could only ever be an unscored opinion, and an image is one more place for a hostile page to hide instructions. The browser step measures word count and mobile overflow instead, both of which are checkable.
- Marketing ideas are capped at 8 (the spec says 8 to 12).
- An AI-written idea can be factually wrong. One said `llms.txt` carries "language and character encoding". The section is labelled AI-generated, but the wording is not checked. Showing the finding's own fixed explanation first would reduce this.
- Competitor suggestions suit businesses better than individuals: a personal portfolio was compared with Microsoft, NVIDIA and Salesforce.

## Ideas for later

- A vision-model pass over a screenshot of the homepage
- Logged-in social sources as a separate, private mode
- Re-scan scheduling and drift alerts
- More fixture sites in the eval, especially real-world messy ones

## Report depth upgrade (2026-10-09)

Done, test-first and covered by the eval (19 fixture sites, 66 seeded problems, 0 false positives):

- **AI crawlers are judged by what they control.** OAI-SearchBot, Claude-SearchBot, PerplexityBot and Googlebot decide whether the site can be cited, so they are scored. GPTBot, ClaudeBot, Google-Extended and CCBot only control model training; blocking them is reported as a choice, never as a problem. This was wrong before.
- **Structured data is validated**, not just detected: broken JSON-LD blocks, missing required properties, and leftover template text such as [Business Name].
- **About 20 more SEO checks**: canonical correctness, heading order, security headers, image dimensions, internal and broken links, sitemap and robots quality, AI freshness signals.
- **Up to 10 inner pages are read** (four at a time) and checked site-wide: missing or duplicate titles and descriptions, H1s, thin pages.
- **Speed earns partial credit** in Google's needs-improvement band, so a page at 85 no longer scores like a failure.
- **The report opens with a grade and a plain-language verdict**, then a roadmap of every finding by effort (this week, this month, this quarter), then **ready-to-paste fixes** (canonical tag, robots.txt, sitemap.xml, Organization JSON-LD, llms.txt, Open Graph tags, security headers) built only from the site's own data. None of it is written by an AI.

Added after that, in the same way (23 then 26 fixture sites, 74 seeded problems, 0 false positives):

- **Content and E-E-A-T checks with no AI**: an About page, a privacy policy, 300 words of real copy, readability, and a copyright year that is not stale. The eval caught that LinkedIn company links were passing the About check, so it now counts only the site's own links.
- **A table of every page read**: title, H1 count, word count and how many findings point at each page, also in the Markdown export.
- **Competitor comparison by check**: it now says which problems most competitors do not have ("3 of 3 competitors pass this check and you do not: ...").
- **Three probes** (only when they can be made, and not run on competitors): http:// redirecting to https://, the www and non-www spellings, and whether a page that does not exist returns 404.
- **Parsing of model answers**: the model sometimes answers with one JSON object per item instead of a list. Reading only the first threw most ideas away without an error. All objects are now read, with a cap on reply size and restarts.

Marketing module and sharper competitors (2026-10-10; 37 fixture sites, 87 seeded problems, 0 false positives):

- **A Marketing module** with its own score (20% of the overall). Eight checks that use no AI: analytics tag, a way to leave an email or book, a stated offer or price, a blog or guides hub, review markup, a guarantee or risk-reversal line, specific proof (numbers, ratings, years) and at least two ways to get in touch. The eval caught two false results, a phrase like "from over 800 reviews" being read as a price and a newsletter box counting as a contact route; both are fixed and tested.
- **An AI messaging review** (benefits first, the customer's problem, objections, the reward for the next step, one focus, a consistent voice). An answer only counts if the model quotes words that are really on the page, and the model's own wording is never shown.
- **Competitors show how they position themselves** (title, headline, description), are searched for by what your site is and where it trades, and the gap lines use plain check names.
- **Marketing ideas start from the marketing findings**, then content and social, then SEO and speed, with at most five from any module. An unreadable model answer is retried once.
- **The portfolio view** now shows the Marketing score, expandable findings with evidence, ideas, the roadmap, social profiles, competitor positioning and the pages table.

Not done yet:

1. Passage-level scoring of how quotable each paragraph is (the 134 to 167 word range), and content checks on inner pages (the content module reads the homepage only). Question headings with a clean answer under them are checked now.
2. Pagination checks. hreflang validity and article authorship are checked now, but only where a page declares them.
3. Anything that needs something only you can supply: the Instagram token working against the real API, GitHub Actions deploys for this repository, and live runs of Gemini, Tavily and MLflow.

### Social: what each platform gives

Agent-Reach (the open-source tool that gives agents access to social platforms) is used for its zero-login
routes only. Its routes for X, Instagram and Facebook need a logged-in cookie or browser session; those break the
platforms' terms, risk the account, and would put a login on a public server, so they are not used. Anything that
needs a login is reported as such, never worked around. Checked live on 2026-10-11 against public accounts.

| Platform | How it is read | What the report shows |
|---|---|---|
| X | FixTweet's public API, no login | Name, bio, followers and posts, whether the account is protected. No last-post date. Unofficial and third-party, so it can stop working; if it does the report says "could not be read". |
| Instagram | Meta Business Discovery API when a token is set (business and creator accounts) | Followers, posts, latest post date. Without a token it is a login wall. |
| Facebook | Jina Reader | The Page's own description and any follower count in it. Usually a login wall to a bot; a generic front page is reported as a login wall, not as a found profile. Meta's official Page API needs app review, so it is not used. |
| LinkedIn | Jina Reader | Company page title, description and followers when the page shows them. |
| YouTube | yt-dlp | Channel name, description, latest upload. |
| GitHub | GitHub public API | Name, bio, latest public activity. |
| TikTok, Pinterest | Jina Reader | Title, description, and counts the page states about itself. |

Numbers are only ever taken from the page's own description, because a page body can show other accounts'
counts. Nothing else from a profile is copied into a report except a fixed set of fields, cut short.

## AI search and technical intelligence (2026-10-16)

Specs: `docs/superpowers/specs/2026-10-16-ai-search-intelligence-design.md`. Built test-first. 825 unit tests, 134 service
tests, the eval at 42 fixture sites and 95 seeded problems with 0 false positives, and the 10 adversarial cases.

- **AI Readiness Score** (`lib/ai-readiness.ts`): a lens over existing check outcomes with six weighted components and a templated verdict. The overall grade and the existing module weights are unchanged.
- **Positioning**: "Technical SEO + LLM Search Intelligence" on the home page, metadata, README and `/methodology`.
- **Impact vs effort matrix**, **telemetry** (per report, `/telemetry`, MLflow step timings), a **pipeline diagram** and design principles on `/methodology`.
- **Fix kit**: title, description and viewport tags, HSTS, a scheduled GitHub Actions audit, and FAQPage, Article and Product JSON-LD built from the page.
- **Crawl module**: cross-page canonicals, orphan pages (only when the crawl was not capped), internal redirects, and raw against rendered links, headings and JSON-LD. The browser worker returns counts only, so no page text leaves it.
- **Citation module**: eight rules per page, per-page scores, an extractable-facts summary and an AI answer-extraction simulation that is quote-verified and unscored.
- **Core Web Vitals mapping** from PageSpeed audit details: LCP element and file, shifting elements, render blockers, heaviest scripts and field INP. No new scored check, so speed weights are unchanged.
- **Competitor evidence**: schema types, homepage depth and heading topics, each with the competitor named and what to add.

Judgement calls worth knowing:

- Passages of 134 to 167 words are a heuristic, not a rule any engine publishes. A quotable but not ideal passage costs score and raises no finding; only an inner page with nothing quotable does.
- `facts` is held to the homepage only, and `authority` to article-like pages, because the eval showed them firing on every ordinary page.
- Orphan-page detection says nothing when the crawl reached its 10-page cap, because most pages would look orphaned.
- No paid backlink source is used (CLAUDE.md forbids a paid dependency). Authority signals are outbound citations and the existing Hacker News count.
- Core Web Vitals come from one PageSpeed lab run, so element names can vary between runs. A real headless-Chromium measurement was not added.

### Closing the gaps (2026-10-16, second pass)

- **Backoff** (`lib/retry.ts`): PageSpeed, both AI providers, Tavily, Hacker News and the authority lookups retry a 408, 425, 429 or 5xx answer and a network blip, with capped exponential waits, jitter and Retry-After. A refused key is never retried, and a cancelled scan stops at once.
- **Browser vitals** (`fetch-service/app/render.py`): LCP, CLS and INP from the audit's own Chromium, so Core Web Vitals appear even with no PageSpeed key, plus hydration-mismatch detection. The worker still returns only numbers and one element tag from a fixed list. INP comes from one synthetic key press and click, so 0 means "not recorded".
- **Full sitemap crawl** (`lib/site-crawl.ts`): up to 40 sitemap pages the main crawl did not read, 4 at a time, respecting robots.txt. Orphan detection and the status distribution now rest on that link graph and say plainly when the sitemap was too large to cover.
- **Keyword answer extraction and AI clarity review** (`lib/checks/answer-extraction.ts`): the page's own top keywords are put to the model, and vague claims, unexplained terms and unclear references become findings with weight 0. Both need a quote from the page.
- **External authority** (`lib/authority.ts`): Open PageRank (free key) and Wikidata feed one citation criterion worth 12 points. It costs score and never raises a finding. Nothing measured means the criterion is left out.
- **Competitors**: named-entity overlap and sitemap size, and fill-in schema items for the types most competitors publish.
- **Telemetry** now counts the real requests made to each provider and to site pages.
- **Impact chart**: a plotted impact-against-effort chart with a numbered legend, in addition to the lists.
- **CI workflow** is a Node script instead of grep and jq, and `tests/ci-snippet.test.ts` runs the exact script from the fix kit against a local server.
- **Portfolio**: `SiteReconInternals` shows the pipeline diagram, the design principles and the telemetry of one real scan (`content/sample-telemetry.json`, written by `scripts/capture-telemetry.ts`).

### Browser time-out (found and fixed)

A tracker-heavy site (287 requests) made the browser step run past its limit and be skipped. Two causes, both reproduced against real Chromium:

1. The request filter closed every WebSocket the moment it opened. Pages with a chat widget reconnect in a tight loop, which starved the browser. A handler that does nothing mocks the socket and reaches no network.
2. Waiting for "network idle" has no limit of its own in Scrapling and never completes on such a site. The wait is now bounded at 3 s.

That page went from no result in 2 minutes to about 20 s. DNS answers are also cached per render, a hydration match now needs a real mismatch error (a theme logging "hydrating 345 sections" at debug level had triggered it), and a genuine timeout is reported as one.

### Still not done

- `content/sample-report.json` still shows the older layout. Regenerating it needs a scan with the AI keys, and I did not run one against your keys.
- The Open PageRank request is written to its documented format and tested against a fake. It has not been run against the live API, because there is no key here.
- Core Web Vitals element names and files come from PageSpeed. The browser fallback names only the kind of element.
- Mapping to source components is not possible from outside a site: the report gives selectors and files.
- The scan of georgemridun.dev used for the portfolio telemetry ran without AI, PageSpeed or the browser service, and the panel says so.

Search guidance review (2026-12-07; 47 fixture sites, 99 seeded problems, 0 false positives): see PRD section 14. FAQPage advice retired, snippet rules and robots.txt usage preferences checked, 21 AI crawlers listed in the report, llms.txt down to one point, retired schema types and a failing robots.txt reported. Also a site-wide credit link and a link-preview image.
