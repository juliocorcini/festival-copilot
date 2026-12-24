/**
 * Load the festival IDs discovered by global-setup.mjs. Used by specs to seed localStorage
 * with the correct IDs for the local test API, instead of hardcoding production IDs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const IDS_FILE = path.join(here, ".test-ids.json");

let ids;
try {
  ids = JSON.parse(fs.readFileSync(IDS_FILE, "utf-8"));
} catch {
  ids = { festivalId: "x", w1: "", w2: "" };
}

/** Festival ID from the local test API seed. */
export const FESTIVAL_ID = ids.festivalId;
/** Weekend 1 ID from the local test API seed. */
export const W1 = ids.w1;
/** Weekend 2 ID from the local test API seed. */
export const W2 = ids.w2;
