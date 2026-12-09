import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHANGELOG,
  CHANGELOG_ICON_NAMES,
  CHANGELOG_SHOWN,
  LAST_SEEN_KEY,
  formatChangelogDate,
  latestVersion,
  loadLastSeen,
  parseKeys,
  saveLastSeen,
  shouldShowChangelog,
  visibleReleases,
  type ChangelogRelease,
} from "@/lib/crf-lab/changelog";

const release = (version: string): ChangelogRelease => ({ version, date: "2026-12-09", features: [] });

describe("parseKeys", () => {
  it("leaves plain text alone", () => {
    expect(parseKeys("Nothing special")).toEqual([{ type: "text", text: "Nothing special" }]);
    expect(parseKeys("")).toEqual([]);
  });

  it("turns [Key] into a key badge between the text around it", () => {
    expect(parseKeys("Annotate shortcut: press [A]")).toEqual([
      { type: "text", text: "Annotate shortcut: press " },
      { type: "keys", keys: ["A"] },
    ]);
  });

  it("splits a shortcut on +, and handles several in one line", () => {
    expect(parseKeys("[Ctrl+C], then [Ctrl + V] to paste")).toEqual([
      { type: "keys", keys: ["Ctrl", "C"] },
      { type: "text", text: ", then " },
      { type: "keys", keys: ["Ctrl", "V"] },
      { type: "text", text: " to paste" },
    ]);
  });

  it("keeps empty or unclosed brackets as plain text", () => {
    expect(parseKeys("a [] b [ + ] c")).toEqual([{ type: "text", text: "a [] b [ + ] c" }]);
    expect(parseKeys("press [Ctrl")).toEqual([{ type: "text", text: "press [Ctrl" }]);
  });
});

describe("version check", () => {
  it("shows the modal to a browser that has not seen the newest version", () => {
    expect(shouldShowChangelog(null, "1.2")).toBe(true);
    expect(shouldShowChangelog("1.1", "1.2")).toBe(true);
  });

  it("stays closed once the newest version has been seen", () => {
    expect(shouldShowChangelog("1.2", "1.2")).toBe(false);
  });

  it("never shows an empty changelog", () => {
    expect(shouldShowChangelog(null, null)).toBe(false);
    expect(latestVersion([])).toBeNull();
  });

  it("takes the current version from the top entry", () => {
    expect(latestVersion([release("2.0"), release("1.0")])).toBe("2.0");
    expect(latestVersion()).toBe(CHANGELOG[0].version);
  });

  it("shows only the newest two releases", () => {
    const all = [release("4"), release("3"), release("2"), release("1")];
    expect(visibleReleases(all).map((r) => r.version)).toEqual(["4", "3"]);
    expect(CHANGELOG_SHOWN).toBe(2);
  });
});

describe("last seen version storage", () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is empty at first, then remembers the version", () => {
    expect(loadLastSeen()).toBeNull();
    saveLastSeen("1.2");
    expect(loadLastSeen()).toBe("1.2");
    expect(shouldShowChangelog(loadLastSeen(), latestVersion([release("1.2")]))).toBe(false);
    expect(shouldShowChangelog(loadLastSeen(), latestVersion([release("1.3"), release("1.2")]))).toBe(true);
  });

  it("copes with blocked storage", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadLastSeen()).toBeNull();
    expect(() => saveLastSeen("1.2")).not.toThrow();
  });

  it("uses its own storage key", () => {
    expect(LAST_SEEN_KEY).toBe("crf-lab:changelog-seen");
  });
});

describe("formatChangelogDate", () => {
  it("writes the date out in full", () => {
    expect(formatChangelogDate("2026-12-09")).toBe("9 December 2026");
    expect(formatChangelogDate("2027-01-31")).toBe("31 January 2027");
  });

  it("returns anything it cannot read as it is", () => {
    expect(formatChangelogDate("soon")).toBe("soon");
    expect(formatChangelogDate("2026-13-01")).toBe("2026-13-01");
  });
});

describe("changelog.json", () => {
  it("has releases, each with a unique version, a real date and features", () => {
    expect(CHANGELOG.length).toBeGreaterThan(0);
    expect(new Set(CHANGELOG.map((r) => r.version)).size).toBe(CHANGELOG.length);
    for (const r of CHANGELOG) {
      expect(r.version).not.toBe("");
      expect(formatChangelogDate(r.date)).not.toBe(r.date);
      expect(r.features.length).toBeGreaterThan(0);
    }
  });

  it("is newest first", () => {
    const dates = CHANGELOG.map((r) => r.date);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("gives every feature a known icon, a title and a text", () => {
    for (const f of CHANGELOG.flatMap((r) => r.features)) {
      expect(CHANGELOG_ICON_NAMES as readonly string[]).toContain(f.icon);
      expect(f.title.trim()).not.toBe("");
      expect(f.text.trim()).not.toBe("");
    }
  });
});
