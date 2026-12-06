export interface RobotsRule { allow: boolean; path: string }
/**
 * A usage preference declared in robots.txt. Two spellings are in use: Cloudflare's Content Signals
 * ("Content-Signal: search=yes, ai-input=yes, ai-train=no") and the IETF AI Preferences draft
 * ("Content-Usage: train-ai=n", with an optional path first). Both are read into the same three answers.
 */
export interface UsageSignal { search?: boolean; aiInput?: boolean; aiTrain?: boolean; path?: string; line: string }
export interface RobotsGroup { agents: string[]; rules: RobotsRule[]; signals?: UsageSignal[] }
export interface RobotsRules { groups: RobotsGroup[]; sitemaps: string[] }

const SIGNAL_KEYS: Record<string, "search" | "aiInput" | "aiTrain"> = {
  search: "search", "ai-input": "aiInput", "ai-use": "aiInput", "ai-train": "aiTrain", "train-ai": "aiTrain",
};

/** Reads one Content-Signal or Content-Usage value. Null when it states nothing this audit understands. */
function parseSignal(key: string, value: string): UsageSignal | null {
  let rest = value;
  let path: string | undefined;
  // Content-Usage may start with a path: "Content-Usage: /ai-ok/ train-ai=y".
  const withPath = /^(\/\S*)\s+(.*)$/.exec(value);
  if (withPath) {
    path = withPath[1];
    rest = withPath[2] ?? "";
  }
  const signal: UsageSignal = { line: `${key}: ${value}`.slice(0, 200), ...(path ? { path } : {}) };
  let any = false;
  for (const part of rest.split(",")) {
    const [rawName, rawAnswer] = part.split("=").map((x) => x.trim().toLowerCase());
    const name = SIGNAL_KEYS[rawName ?? ""];
    const answer = rawAnswer === "yes" || rawAnswer === "y" ? true : rawAnswer === "no" || rawAnswer === "n" ? false : null;
    if (!name || answer === null) continue;
    signal[name] = answer;
    any = true;
  }
  return any ? signal : null;
}

export function parseRobots(txt: string): RobotsRules {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const sep = line.indexOf(":");
    if (sep === -1) continue;
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();

    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (key === "user-agent") {
      // Consecutive User-agent lines share one group.
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === "allow" || key === "disallow") {
      if (current && value) current.rules.push({ allow: key === "allow", path: value });
      lastWasAgent = false;
    } else if (key === "content-signal" || key === "content-usage") {
      const signal = parseSignal(line.slice(0, sep).trim(), value);
      if (current && signal) (current.signals ??= []).push(signal);
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  return { groups, sitemaps };
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`).test(path);
}

/**
 * The product tokens in a user agent, so "Mozilla/5.0 (compatible; GPTBot/1.2)" gives
 * mozilla, 5.0, compatible, gptbot and 1.2. Our own "(+https://...)" contact URL is
 * dropped, otherwise a robots.txt group named "https" or "methodology" would match us.
 */
function uaTokens(userAgent: string): Set<string> {
  const withoutContactUrl = userAgent.replace(/\(\+[^)]*\)/g, " ");
  return new Set(withoutContactUrl.toLowerCase().split(/[^a-z0-9._-]+/).filter(Boolean));
}

/**
 * Standard robots matching (RFC 9309): every group that names this crawler is merged,
 * and only if none does, every "*" group is. The longest matching rule then wins.
 */
function groupsFor(rules: RobotsRules, userAgent: string): RobotsGroup[] {
  const tokens = uaTokens(userAgent);
  const named = rules.groups.filter((g) => g.agents.some((agent) => agent !== "*" && tokens.has(agent)));
  return named.length > 0 ? named : rules.groups.filter((g) => g.agents.includes("*"));
}

export interface UsagePreferences {
  /** True or false when robots.txt says so for this crawler and path, null when it says nothing. */
  search: boolean | null;
  aiInput: boolean | null;
  aiTrain: boolean | null;
  /** The robots.txt lines the answers came from. */
  lines: string[];
}

/**
 * The usage preferences that apply to a crawler at a path. Like Allow and Disallow, a group that names
 * the crawler replaces the "*" group, so a signal under "*" does not reach a crawler with its own group.
 */
export function usagePreferences(rules: RobotsRules | null, userAgent: string, path: string): UsagePreferences {
  const out: UsagePreferences = { search: null, aiInput: null, aiTrain: null, lines: [] };
  if (!rules) return out;
  for (const signal of groupsFor(rules, userAgent).flatMap((g) => g.signals ?? [])) {
    if (signal.path && !matches(signal.path, path)) continue;
    out.lines.push(signal.line);
    for (const key of ["search", "aiInput", "aiTrain"] as const) {
      // When two lines disagree, the more restrictive one is reported.
      if (signal[key] !== undefined) out[key] = out[key] === false ? false : signal[key]!;
    }
  }
  return out;
}

export function isAllowed(rules: RobotsRules | null, userAgent: string, path: string): boolean {
  if (!rules) return true;
  const groups = groupsFor(rules, userAgent);
  if (groups.length === 0) return true;

  let verdict = true;
  let bestRuleLength = -1;
  for (const rule of groups.flatMap((g) => g.rules)) {
    if (!matches(rule.path, path)) continue;
    const longer = rule.path.length > bestRuleLength;
    const tieGoesToAllow = rule.path.length === bestRuleLength && rule.allow;
    if (longer || tieGoesToAllow) {
      verdict = rule.allow;
      bestRuleLength = rule.path.length;
    }
  }
  return verdict;
}
