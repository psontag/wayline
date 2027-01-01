import { Chip, Input, Select } from "@wayline/ui";
import { useTranslation } from "react-i18next";
import { lengthFilters, statusFilters, type TripListSearch } from "./search";

const anyLength = "any";

/** Search, length and status of the trips to show. */
export function TripFilters({
  search,
  q,
  counts,
  onChange,
}: {
  search: TripListSearch;
  q: string;
  counts: Record<(typeof statusFilters)[number] | "all", number>;
  onChange: (next: TripListSearch) => void;
}) {
  const { t } = useTranslation("tripList");
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Input
            type="search"
            aria-label={t("filter.search")}
            placeholder={t("filter.search")}
            value={q}
            onChange={(event) => onChange({ q: event.target.value })}
          />
        </div>
        <div className="shrink-0">
          <Select
            aria-label={t("filter.length")}
            value={search.length ?? anyLength}
            onValueChange={(value) =>
              onChange({ length: lengthFilters.find((l) => l === value) })
            }
            options={[
              { value: anyLength, label: t("filter.any") },
              ...lengthFilters.map((value) => ({
                value,
                label: t(`filter.${value}`),
              })),
            ]}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Chip
          selected={!search.status}
          onClick={() => onChange({ status: undefined })}
        >
          {t("filter.count", { name: t("filter.all"), count: counts.all })}
        </Chip>
        {statusFilters.map((status) => (
          <Chip
            key={status}
            selected={search.status === status}
            onClick={() => onChange({ status })}
          >
            {t("filter.count", {
              name: t(`group.${status}`),
              count: counts[status],
            })}
          </Chip>
        ))}
      </div>
    </div>
  );
}
