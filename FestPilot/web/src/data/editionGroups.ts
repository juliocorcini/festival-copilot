import { useCallback, useSyncExternalStore } from "react";
import { useMyGroups } from "./groups";
import { useResolvedFestivalId } from "./useLineup";

const LEGACY_KEY = "fp.activeGroup.v1";
const KEY_PREFIX = "fp.activeGroup.v2:";
const GROUP_SELECTION_CHANGED = "fp:group-selection";
const memory = new Map<string, string>();

function readSelection(festivalId: string | null): string | null {
  if (!festivalId) return null;
  try {
    return localStorage.getItem(KEY_PREFIX + festivalId) ?? memory.get(festivalId) ?? localStorage.getItem(LEGACY_KEY);
  } catch {
    return memory.get(festivalId) ?? null;
  }
}

function subscribeSelection(cb: () => void): () => void {
  window.addEventListener(GROUP_SELECTION_CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(GROUP_SELECTION_CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Squad features are scoped to the active festival, retaining a valid selection per edition. */
export function useEditionGroups() {
  const festivalId = useResolvedFestivalId();
  const { groups: allGroups, status, reload } = useMyGroups();
  const groups = festivalId ? allGroups.filter(g => g.festivalId === festivalId) : [];
  const getSelection = useCallback(() => readSelection(festivalId), [festivalId]);
  const selected = useSyncExternalStore(subscribeSelection, getSelection);
  const active = status === "ready" ? groups.find(g => g.id === selected) ?? groups[0] ?? null : null;

  function select(id: string): void {
    if (!festivalId || !groups.some(g => g.id === id)) return;
    memory.set(festivalId, id);
    try { localStorage.setItem(KEY_PREFIX + festivalId, id); } catch { /* private mode */ }
    window.dispatchEvent(new Event(GROUP_SELECTION_CHANGED));
  }
  return { festivalId, groups, active, status, reload, select };
}
