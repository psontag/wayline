import type { Place } from "@wayline/domain";
import { Combobox, type ComboboxOption, useFormat } from "@wayline/ui";
import { Crosshair, House, MapPin, TrainFront } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { nearbyStation, placeKey, searchPlaces } from "@wayline/trips";

type PlaceFieldProps = {
  id: string;
  places: Place[];
  value: Place | null;
  onChange: (place: Place | null) => void;
  /** First option of a start field. */
  home?: Place | undefined;
  /** The field may stay empty. Its first option clears it. */
  optional?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

const ANY = "any";

/** Search and pick a town or station. Towns show their station, if close. */
export function PlaceField({
  id,
  places,
  value,
  onChange,
  home,
  optional = false,
  invalid,
  describedBy,
}: PlaceFieldProps) {
  const { t } = useTranslation("newTrip");
  const format = useFormat();
  const [search, setSearch] = useState("");
  const results = useMemo(() => searchPlaces(places, search), [places, search]);
  const byKey = useMemo(
    () => new Map(places.map((p) => [placeKey(p), p])),
    [places],
  );

  const homeKey = home && placeKey(home);
  const isHome = (place: Place) =>
    place.kind === "custom" && placeKey(place) === homeKey;

  const describe = (place: Place) => {
    if (isHome(place)) return t("placeKind.home");
    if (place.kind === "station") return t("placeKind.station");
    if (place.kind === "custom") return t("placeKind.custom");
    const near = nearbyStation(place, places);
    return near
      ? t("placeKind.townWithStation", {
          distance: format.distance(near.km * 1000),
        })
      : t("placeKind.town");
  };

  const option = (place: Place): ComboboxOption => ({
    value: placeKey(place),
    label: place.name,
    description: describe(place),
    icon: isHome(place) ? (
      <House aria-hidden />
    ) : place.kind === "station" ? (
      <TrainFront aria-hidden />
    ) : place.kind === "custom" ? (
      <Crosshair aria-hidden />
    ) : (
      <MapPin aria-hidden />
    ),
  });

  const any: ComboboxOption = {
    value: ANY,
    label: t("anyStation"),
    description: t("anyStationHint"),
    icon: <TrainFront aria-hidden />,
  };

  return (
    <Combobox
      id={id}
      options={[
        ...(optional && !search ? [any] : []),
        ...(home && !search ? [option(home)] : []),
        ...results.filter((p) => search || placeKey(p) !== homeKey).map(option),
      ]}
      onSearchChange={setSearch}
      value={value ? placeKey(value) : undefined}
      selected={value ? option(value) : undefined}
      onValueChange={(key) => {
        if (key === ANY) {
          onChange(null);
          return;
        }
        const place = key === homeKey ? home : byKey.get(key);
        if (place) onChange(place);
      }}
      placeholder={t(optional ? "anyStation" : "placePlaceholder")}
      searchPlaceholder={t("placeSearch")}
      aria-invalid={invalid}
      aria-describedby={describedBy}
    />
  );
}
