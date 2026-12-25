/**
 * Prototype HTML imports — resolved by Wrangler rules (type: Text) at deploy time.
 * In Vitest the .html imports will be stubbed.
 */
// @ts-expect-error — raw text import via wrangler rules (type: Text, globs: src/prototypes/*.html)
import protoA from "./prototype-a-search-first.html";
// @ts-expect-error — raw text import via wrangler rules
import protoB from "./prototype-b-journey-first.html";

export const PROTOTYPES: Record<string, string> = { a: protoA, b: protoB };
