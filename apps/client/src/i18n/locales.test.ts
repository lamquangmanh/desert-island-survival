import { describe, expect, it } from "vitest";
import { LANGUAGES } from "./index";
import vi from "./locales/vi.json";

function flatten(value: unknown, prefix = ""): Map<string, unknown> {
  const entries = new Map<string, unknown>();
  if (typeof value === "object" && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      flatten(child, path).forEach((leaf, leafPath) => entries.set(leafPath, leaf));
    }
  } else {
    entries.set(prefix, value);
  }
  return entries;
}

function placeholders(text: unknown): string[] {
  return [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort();
}

describe("locale files", () => {
  const reference = flatten(vi);

  it.each(LANGUAGES.map((language) => [language.code, language.resource]))(
    "%s has exactly the same keys and placeholders as vi.json, with no empty values",
    (_code, resource) => {
      const translated = flatten(resource);
      expect([...translated.keys()].sort()).toEqual([...reference.keys()].sort());
      for (const [key, value] of translated) {
        expect(typeof value === "string" && value.trim().length > 0, key).toBe(true);
        expect(placeholders(value), key).toEqual(placeholders(reference.get(key)));
      }
    },
  );
});
