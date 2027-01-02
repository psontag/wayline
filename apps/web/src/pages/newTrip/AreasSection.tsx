import {
  MoreRow,
  PanelSection,
  PickList,
  type PickOption,
  RainDot,
  ReachTime,
  useFormat,
} from "@wayline/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type AreaReach, areaThemes, bestAreas } from "./areas";
import { type Reach, reachBand } from "./reach";

/** Rows before "Show all". */
const FIRST_ROWS = 7;

/**
 * Areas within the max train time: the best for the trip days, then the
 * others. A click opens one.
 */
export function AreasSection({
  areas,
  maxHours,
  onPick,
  onHover,
}: {
  /** Areas within the max time, dry first, then fastest. Undefined: loading. */
  areas: AreaReach[] | undefined;
  maxHours: number;
  onPick: (id: string) => void;
  onHover: (id: string | undefined) => void;
}) {
  const { t } = useTranslation("newTrip");
  if (!areas) {
    return (
      <PanelSection icon="areas" title={t("areas.title")}>
        <p className="text-sm text-text-muted" role="status">
          {t("areas.loading")}
        </p>
      </PanelSection>
    );
  }
  const withRain = areas.filter((a) => a.rain);
  const dry = withRain.filter((a) => a.rain === "dry");
  const best = bestAreas(dry);
  const others = areas.filter((a) => !best.includes(a));
  const rows = (label: string, shown: AreaReach[]) => (
    <Rows
      label={label}
      rows={shown.map((a) => ({
        id: a.area.id,
        title: a.area.name,
        themes: areaThemes(a.area).map((theme) => t(`areas.theme.${theme}`)),
        ...(a.reach && { reach: a.reach }),
        ...(a.days && {
          start: <RainDot rain={a.rain} />,
          muted: a.rain === "wet",
        }),
      }))}
      onPick={onPick}
      onHover={onHover}
    />
  );
  return (
    <>
      {best.length > 0 && (
        <PanelSection
          icon="weather"
          title={t("areas.best")}
          summary={t("areas.dry", {
            count: dry.length,
            total: withRain.length,
          })}
        >
          {rows(t("areas.best"), best)}
        </PanelSection>
      )}
      {(others.length > 0 || !best.length) && (
        <PanelSection
          icon="areas"
          title={t(best.length ? "areas.others" : "areas.title")}
          summary={t("areas.inReach", { count: others.length })}
        >
          {areas.length ? (
            rows(t("areas.title"), others)
          ) : (
            <p className="text-sm text-text-muted">
              {t("areas.none", { count: maxHours })}
            </p>
          )}
        </PanelSection>
      )}
    </>
  );
}

/** A list with train times. The first rows, then "Show all". */
function Rows({
  label,
  rows,
  onPick,
  onHover,
}: {
  label: string;
  rows: ({
    id: string;
    title: string;
    themes: string[];
    reach?: Reach;
  } & Pick<PickOption, "start" | "below" | "muted">)[];
  onPick: (id: string) => void;
  onHover?: (id: string | undefined) => void;
}) {
  const { t } = useTranslation("newTrip");
  const format = useFormat();
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <PickList
      aria-label={label}
      onPick={onPick}
      {...(onHover && { onHoverChange: onHover })}
      options={shown.map(({ id, title, themes, reach, ...rest }) => ({
        id,
        title,
        ...rest,
        ...(reach && {
          detail: [
            ...themes,
            t("reach.changes", { count: reach.changes }),
            ...(reach.reservation ? [t("reach.mark")] : []),
          ].join(" · "),
          end: (
            <ReachTime
              time={format.duration(reach.minutes / 60)}
              band={reachBand(reach.minutes)}
            />
          ),
        }),
      }))}
      footer={
        rows.length > FIRST_ROWS && (
          <MoreRow
            label={
              all ? t("areas.fewer") : t("areas.more", { count: rows.length })
            }
            expanded={all}
            onClick={() => setAll(!all)}
          />
        )
      }
    />
  );
}
