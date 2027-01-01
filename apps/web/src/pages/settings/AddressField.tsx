import { useQuery } from "@tanstack/react-query";
import type { Address } from "@wayline/providers";
import { Combobox, type ComboboxOption } from "@wayline/ui";
import { House, MapPin, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useHomeAddress } from "../../data/homeAddress";
import { useServices } from "../../data/ServicesProvider";
import { useFailedText } from "../../errors";

/** Shorter texts are not searched. */
const MIN_LENGTH = 4;
/** Wait for a pause in typing. */
const PAUSE_MS = 400;
const NONE = "none";

const key = (a: Address) => `${a.name}|${a.coord.join(",")}`;

/** Search and pick the home address, or none. */
export function AddressField({
  id,
  describedBy,
}: {
  id: string;
  describedBy: string;
}) {
  const { t } = useTranslation("settings");
  const { addresses } = useServices();
  const failedText = useFailedText();
  const [home, setHome] = useHomeAddress();
  const [search, setSearch] = useState("");
  const typed = search.trim();
  const [text, setText] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setText(typed), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const long = typed.length >= MIN_LENGTH;
  const query = useQuery({
    queryKey: ["address", text],
    queryFn: () => addresses.search(text),
    enabled: text.length >= MIN_LENGTH,
    staleTime: Infinity,
  });
  const waiting = text !== typed || query.isPending;
  const found = long && !waiting ? (query.data ?? []) : [];

  const none: ComboboxOption = {
    value: NONE,
    label: t("homeAddress.none"),
    icon: <X aria-hidden />,
  };

  return (
    <Combobox
      id={id}
      options={[
        ...(home && !typed ? [none] : []),
        ...found.map((a) => ({
          value: key(a),
          label: a.name,
          description: a.town,
          icon: <MapPin aria-hidden />,
        })),
      ]}
      emptyText={
        !long
          ? t("homeAddress.type")
          : waiting
            ? t("homeAddress.searching")
            : query.error
              ? failedText(t("homeAddress.failed"), query.error)
              : undefined
      }
      onSearchChange={setSearch}
      selected={
        home && { value: "home", label: home.name, icon: <House aria-hidden /> }
      }
      onValueChange={(value) => {
        const address = found.find((a) => key(a) === value);
        if (address) {
          setHome({
            name: [address.name, address.town].filter(Boolean).join(", "),
            coord: address.coord,
          });
        } else if (value === NONE) {
          setHome(undefined);
        }
      }}
      placeholder={t("homeAddress.placeholder")}
      searchPlaceholder={t("homeAddress.search")}
      aria-describedby={describedBy}
    />
  );
}
