/**
 * Standalone /trip route wrapper — resolves edition key and festival name,
 * then renders TripSection. Accessible regardless of timetable state.
 */
import { AppHeader } from "../../app/AppHeader";
import { useLineupLegacy as useLineup } from "../../data/useLineup";
import { useActiveEdition } from "../../data/companionStore";
import { useT } from "../../i18n";
import { LoadingState } from "../../ui/states";
import { TripSection } from "./TripSection";

export function TripScreen(): JSX.Element {
  const t = useT();
  const { activeEditionKey } = useActiveEdition();
  const { lineup, status } = useLineup();

  if (status === "loading") return <LoadingState />;

  return (
    <>
      <AppHeader title={t("trip.title")} />
      {activeEditionKey && (
        <TripSection
          editionKey={activeEditionKey}
          festivalName={lineup?.festival.name}
          festivalTz={lineup?.festival.timezone}
        />
      )}
    </>
  );
}
