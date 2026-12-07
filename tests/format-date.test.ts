import { describe, it, expect } from "vitest";
import { formatDate, formatDateTime } from "@/lib/format-date";

describe("formatDate (Australian style)", () => {
  it("shows day, short month and year, not a US-style 10/10/2026", () => {
    expect(formatDate("2026-10-10T01:00:00.000Z")).toBe("10 Oct 2026");
  });
  it("uses Sydney time, so a late UTC evening is already the next day", () => {
    expect(formatDate("2026-10-09T20:00:00.000Z")).toBe("10 Oct 2026");
  });
  it("accepts a Date", () => {
    expect(formatDate(new Date("2026-03-02T03:00:00Z"))).toBe("2 Mar 2026");
  });
  it("returns an unreadable value unchanged instead of 'Invalid Date'", () => {
    expect(formatDate("not a date")).toBe("not a date");
  });
});

describe("formatDateTime", () => {
  it("adds the time, Australian style", () => {
    expect(formatDateTime("2026-10-10T01:05:00.000Z")).toMatch(/^10 Oct 2026, 12:05\s?pm$/);
  });
});
