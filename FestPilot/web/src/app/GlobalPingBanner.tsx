/**
 * Global ping alert (F05 / DEC-112): when another member pings "where is everyone?", this shows a
 * toast banner on ANY screen — not just inside the "Where is everyone" view. Polls the selected group's
 * presence inbox every 30s. Dismisses automatically after 15s or on tap (navigates to WhereScreen).
 *
 * Also monitors active safety broadcasts ("I'm lost"). Safety alerts are stronger: persistent (no
 * auto-dismiss), red, with vibration, and navigate to the Safety screen on tap.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../data/api";
import { useEditionGroups } from "../data/editionGroups";
import { useIdentity } from "../data/identity";
import { useT } from "../i18n";
import type { MeetingPointDto, PingDto } from "../data/types";

const POLL_MS = 30_000;
const SAFETY_POLL_MS = 15_000;
const DISMISS_MS = 15_000;
export function GlobalPingBanner(): JSX.Element | null {
  const { active } = useEditionGroups();
  const { user } = useIdentity();
  if (!active || !user?.id) return null;
  return <GroupPingBanner key={JSON.stringify([user.id, active.id])} groupId={active.id} userId={user.id} />;
}

function GroupPingBanner({ groupId, userId }: { groupId: string; userId: string }): JSX.Element | null {
  const navigate = useNavigate();
  const t = useT();
  const [ping, setPing] = useState<PingDto | null>(null);
  const [safetyAlert, setSafetyAlert] = useState<MeetingPointDto | null>(null);
  const seenIds = useRef(new Set<string>());
  const seenSafetyIds = useRef(new Set<string>());

  // Stable group/user dependencies: setting an alert must not restart the
  // polling loop. Ignore in-flight responses after changing group or account.
  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    let busy = false;
    const poll = async (): Promise<void> => {
      if (busy) return;
      busy = true;
      try {
        const data = await api.getGroupPresence(groupId, controller.signal);
        if (!alive || data?.groupId !== groupId) return;
        const unseen = data.inbox?.find((p) => !seenIds.current.has(p.id));
        if (unseen) {
          seenIds.current.add(unseen.id);
          setPing(unseen);
        }
      } catch { if (alive) setPing(null); }
      finally { busy = false; }
    };
    void poll();
    const id = setInterval(poll, POLL_MS);
    return () => { alive = false; controller.abort(); clearInterval(id); };
  }, [groupId]);

  useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    let busy = false;
    const pollSafety = async (): Promise<void> => {
      if (busy) return;
      busy = true;
      try {
        const response = await api.listSafetyPoints(groupId, controller.signal);
        if (!alive) return;
        const points = response.filter(p => p.groupId === groupId);
        const active = points.find(p => p.createdByUserId !== userId && !seenSafetyIds.current.has(p.id));
        if (active) {
          seenSafetyIds.current.add(active.id);
          setSafetyAlert(active);
          if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
        } else {
          setSafetyAlert(previous => previous && points.some(p => p.id === previous.id) ? previous : null);
        }
      } catch { if (alive) setSafetyAlert(null); }
      finally { busy = false; }
    };
    void pollSafety();
    const id = setInterval(pollSafety, SAFETY_POLL_MS);
    return () => { alive = false; controller.abort(); clearInterval(id); };
  }, [groupId, userId]);

  useEffect(() => {
    if (!ping) return;
    const timer = setTimeout(() => setPing(null), DISMISS_MS);
    return () => clearTimeout(timer);
  }, [ping]);

  if (safetyAlert && groupId) {
    const handleSafetyTap = (): void => {
      navigate(`/squad/${groupId}/safety`);
    };
    return (
      <div className="global-ping-banner safety-alert" role="alert" onClick={handleSafetyTap}>
        <span className="ms" aria-hidden="true">emergency</span>
        <span>{t("safety.globalAlert", { name: safetyAlert.createdByName ?? t("where.inboxSomeone") })}</span>
        <button
          className="global-ping-close"
          aria-label={t("common.close")}
          onClick={(e) => { e.stopPropagation(); setSafetyAlert(null); }}
        >
          <span className="ms">close</span>
        </button>
      </div>
    );
  }

  if (!ping || !groupId) return null;

  const handleTap = (): void => {
    setPing(null);
    if (ping.kind === "share_plan") {
      navigate(`/squad/${groupId}/share`);
    } else {
      navigate(`/squad/${groupId}/where`);
    }
  };

  const message = ping.kind === "share_plan"
    ? t("ping.sharePlanRequest", { name: ping.fromName ?? t("where.inboxSomeone") })
    : t(ping.kind === "nudge" ? "where.inboxAskedShare" : "where.inboxAskedWhere", {
        name: ping.fromName ?? t("where.inboxSomeone"),
      });

  const icon = ping.kind === "share_plan" ? "calendar_month" : "person_pin_circle";

  return (
    <div className="global-ping-banner" role="alert" onClick={handleTap}>
      <span className="ms" aria-hidden="true">{icon}</span>
      <span>{message}</span>
      <button
        className="global-ping-close"
        aria-label={t("common.close")}
        onClick={(e) => { e.stopPropagation(); setPing(null); }}
      >
        <span className="ms">close</span>
      </button>
    </div>
  );
}
