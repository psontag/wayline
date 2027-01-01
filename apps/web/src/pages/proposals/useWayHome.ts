import type { GenerateRequest, Proposal } from "@wayline/domain";
import { useFormat } from "@wayline/ui";
import { useTranslation } from "react-i18next";
import type { CardTag } from "./ProposalList";
import { useTrainTime } from "./useTrainTime";

/** First tag of a card: a loop, or the train home from where the trip ends. */
export function useWayHome(date: string) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  const trainTime = useTrainTime(date);
  return (
    proposal: Proposal,
    request: GenerateRequest,
    /** False: the trip starts elsewhere, so the time from home says nothing. */
    timed = true,
  ): CardTag => {
    if (request.kind !== "one-way") {
      return { label: t("way.loop"), hint: t("way.loopHint") };
    }
    const station = proposal.trip.stages.at(-1)?.end;
    const minutes = timed && station && trainTime(station);
    return {
      label: minutes
        ? t("way.trainTime", { time: format.duration(minutes / 60) })
        : t("way.train"),
      hint: t("way.trainHint"),
    };
  };
}
