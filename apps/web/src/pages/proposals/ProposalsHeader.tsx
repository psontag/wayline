import { Link } from "@tanstack/react-router";
import {
  addDays,
  type GenerateRequest,
  isOpenRide,
  localTimeToDate,
  plansWithWind,
} from "@wayline/domain";
import {
  Button,
  type StatIcon,
  statIcons,
  TextLink,
  PageBar,
  TopBarSpacer,
  useFormat,
} from "@wayline/ui";
import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAreaName } from "../newTrip/useAreas";

/** Places and dates of the search, e.g. "Würzburg → Bamberg". */
export function useRequestSummary(
  request: GenerateRequest | undefined,
  also: GenerateRequest[] = [],
  /** The search ran in this area: it names the search. */
  areaName?: string,
) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  if (!request) return {};
  const from = request.startStation?.name;
  const to = request.endStation?.name;
  const starts = new Set([request, ...also].map((r) => r.startStation?.name))
    .size;
  const places = areaName
    ? areaName
    : starts > 1
      ? t("request.starts", { count: starts })
      : request.kind !== "one-way"
        ? from && t("request.loopFrom", { from })
        : isOpenRide(request)
          ? from && t("request.anywhereFrom", { from })
          : from &&
            (to
              ? t("request.places", { from, to })
              : t("request.anyEnd", { from }));

  const date = (iso: string) => localTimeToDate(`${iso}T00:00`);
  const start = request.startDate;
  const dates = start
    ? request.days > 1
      ? t("request.dates", {
          dates: format.dateRange(
            date(start),
            date(addDays(start, request.days - 1)),
          ),
          count: request.days,
        })
      : t("request.date", { date: format.date(date(start)) })
    : t("request.days", { count: request.days });
  return { places: places || undefined, dates };
}

/** Bar with the search inputs and a way back to change them. */
export function ProposalsHeader({
  request,
  also = [],
  area,
}: {
  request?: GenerateRequest;
  /** More requests, from other starts or with another kind. */
  also?: GenerateRequest[] | undefined;
  /** Back opens the Area step of this area. */
  area?: string | undefined;
}) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  const areaName = useAreaName(area);
  const { places, dates } = useRequestSummary(request, also, areaName);
  const mixed = also.some((r) => r.kind !== request?.kind);

  const chips: { text: string; icon?: StatIcon }[] = request
    ? [
        {
          text: mixed
            ? t("request.loopOrOneWay")
            : t(`request.kind.${request.kind}`),
        },
        ...(places ? [{ text: places }] : []),
        ...(dates ? [{ icon: "dates" as const, text: dates }] : []),
        ...(request.dayShares?.some((share) => share < 1)
          ? [{ text: t("request.shortDays") }]
          : []),
        {
          icon: "distance" as const,
          text: t(
            request.days === 1 ? "request.distance" : "request.kmPerDay",
            { distance: format.distance(request.kmPerDay * 1000) },
          ),
        },
        {
          icon: "ascent" as const,
          text: t("request.maxAscent", {
            ascent: format.elevation(request.maxAscentPerDay),
          }),
        },
        ...(plansWithWind(request)
          ? [{ icon: "wind" as const, text: t("request.withWind") }]
          : []),
      ]
    : [];

  return (
    <PageBar>
      <TextLink asChild className="font-semibold">
        <Link
          to="/plan"
          search={{
            ...(request && { request }),
            ...(area && { step: "area" as const, area }),
          }}
        >
          <ChevronLeft aria-hidden />
          {t("newTrip")}
        </Link>
      </TextLink>
      <h1 className="text-md font-bold">{t("title")}</h1>
      <TopBarSpacer />
      {/* Plain text: these say what was asked, they are not buttons. */}
      {chips.length > 0 && (
        <ul
          aria-label={t("request.label")}
          className="hidden flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm text-text-muted lg:flex"
        >
          {chips.map(({ text, icon }) => {
            const Icon = icon && statIcons[icon];
            return (
              <li key={text} className="flex items-center gap-1">
                {Icon && <Icon aria-hidden className="size-3.5" />}
                {text}
              </li>
            );
          })}
        </ul>
      )}
      <Button asChild size="sm">
        <Link
          to="/plan"
          search={
            request
              ? area
                ? { request, step: "area", area }
                : { request, step: "trip" }
              : {}
          }
        >
          {t("edit")}
        </Link>
      </Button>
    </PageBar>
  );
}
