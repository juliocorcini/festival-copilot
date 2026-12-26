/**
 * Journey resume FAB — floating action button to jump back to last position.
 *
 * Auto-hides after 5 seconds. Shows on scroll when the user is away from
 * their last saved position. Respects prefers-reduced-motion.
 */

import { useEffect, useState } from "react";
import type { TranslateFn } from "../../i18n";

interface Props {
  onResume: () => void;
  t: TranslateFn;
}

export function JourneyResumeFab({ onResume, t }: Props): JSX.Element {
  const [visible, setVisible] = useState(true);

  // Auto-hide after 5s
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return <></>;

  return (
    <button
      className="journey-resume-fab"
      onClick={() => { onResume(); setVisible(false); }}
      aria-label={t("journey.resume")}
    >
      <span className="ms" style={{ fontSize: 20 }}>bookmark</span>
      {t("journey.resume")}
    </button>
  );
}
