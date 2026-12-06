import { describe, it, expect } from "vitest";
import { parseRobots, isAllowed, usagePreferences } from "@/lib/robots";

const TXT = `
# comment
User-agent: *
Disallow: /admin
Allow: /admin/public
Disallow: /*.pdf$
Disallow:

User-agent: GPTBot
User-agent: ClaudeBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
`;

describe("robots", () => {
  const rules = parseRobots(TXT);

  it("collects sitemaps", () => {
    expect(rules.sitemaps).toEqual(["https://example.com/sitemap.xml"]);
  });
  it("applies the wildcard group to unknown agents", () => {
    expect(isAllowed(rules, "SiteReconBot/0.1", "/")).toBe(true);
    expect(isAllowed(rules, "SiteReconBot/0.1", "/admin/users")).toBe(false);
  });
  it("lets the longest matching rule win", () => {
    expect(isAllowed(rules, "SiteReconBot/0.1", "/admin/public/page")).toBe(true);
  });
  it("supports * and $ patterns", () => {
    expect(isAllowed(rules, "SiteReconBot/0.1", "/files/a.pdf")).toBe(false);
    expect(isAllowed(rules, "SiteReconBot/0.1", "/files/a.pdf.html")).toBe(true);
  });
  it("uses a named group for every agent listed above it", () => {
    expect(isAllowed(rules, "Mozilla/5.0 (compatible; GPTBot/1.2)", "/")).toBe(false);
    expect(isAllowed(rules, "ClaudeBot", "/anything")).toBe(false);
  });
  it("allows everything when there is no robots.txt", () => {
    expect(isAllowed(null, "GPTBot", "/")).toBe(true);
  });
  it("does not throw on junk", () => {
    expect(isAllowed(parseRobots("<html>not robots</html>\n:::\nDisallow"), "x", "/")).toBe(true);
  });
});

describe("usagePreferences (Content-Signal and Content-Usage lines)", () => {
  const prefs = (txt: string, agent = "*", path = "/") => usagePreferences(parseRobots(txt), agent, path);

  it("reads a Cloudflare Content-Signal line under the group it sits in", () => {
    const p = prefs("User-agent: *\nContent-Signal: search=yes, ai-input=no, ai-train=no\nAllow: /");
    expect(p).toMatchObject({ search: true, aiInput: false, aiTrain: false });
    expect(p.lines).toEqual(["Content-Signal: search=yes, ai-input=no, ai-train=no"]);
  });
  it("reads the IETF Content-Usage spelling, with y and n", () => {
    expect(prefs("User-agent: *\nContent-Usage: train-ai=n, search=y")).toMatchObject({ search: true, aiInput: null, aiTrain: false });
  });
  it("applies a Content-Usage path only to pages under it", () => {
    const txt = "User-agent: *\nContent-Usage: /private/ ai-use=n";
    expect(prefs(txt, "*", "/").aiInput).toBeNull();
    expect(prefs(txt, "*", "/private/page").aiInput).toBe(false);
  });
  it("says nothing when robots.txt declares nothing, or there is no robots.txt", () => {
    expect(prefs("User-agent: *\nAllow: /")).toEqual({ search: null, aiInput: null, aiTrain: null, lines: [] });
    expect(usagePreferences(null, "*", "/").lines).toEqual([]);
  });
  it("lets a group that names the crawler replace the * group, as Allow and Disallow do", () => {
    const txt = "User-agent: *\nContent-Signal: ai-input=no\n\nUser-agent: GPTBot\nDisallow: /";
    expect(prefs(txt, "GPTBot").aiInput).toBeNull();
    expect(prefs(txt, "OAI-SearchBot").aiInput).toBe(false);
  });
  it("reports the stricter answer when two lines disagree, and ignores values it does not know", () => {
    expect(prefs("User-agent: *\nContent-Signal: search=no\nContent-Signal: search=yes").search).toBe(false);
    expect(prefs("User-agent: *\nContent-Signal: search=maybe, colour=blue").lines).toEqual([]);
  });
  it("does not disturb the Allow and Disallow rules around it", () => {
    const rules = parseRobots("User-agent: *\nContent-Signal: ai-train=no\nDisallow: /admin");
    expect(isAllowed(rules, "Googlebot", "/admin")).toBe(false);
    expect(isAllowed(rules, "Googlebot", "/")).toBe(true);
  });
});
