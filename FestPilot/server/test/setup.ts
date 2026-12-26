// Ensure Web Crypto (crypto.subtle / getRandomValues) is available under Node.
// Production (Workers) has it globally; Node < 20 may not expose it as a global.
import { webcrypto } from "node:crypto";
import { beforeEach } from "vitest";
import { _clearAuthCache } from "../src/api/users";

const globalRef = globalThis as { crypto?: Crypto };
if (!globalRef.crypto) {
  globalRef.crypto = webcrypto as unknown as Crypto;
}

// Module-level auth cache persists across tests (same process). Each test creates a fresh
// in-memory DB, so stale cache entries from a previous test would return wrong user IDs.
beforeEach(() => {
  _clearAuthCache();
});
