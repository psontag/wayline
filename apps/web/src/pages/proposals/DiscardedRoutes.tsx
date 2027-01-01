import type { Discarded } from "@wayline/domain";
import { MoreRow, PanelSection, PickList, useFormat } from "@wayline/ui";
import { Undo2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

/** Rows before "Show all". */
const SHOWN = 5;

/** Panel section with the discarded routes. A click brings one back. */
export function DiscardedRoutes({
  routes,
  defaultOpen = false,
  onBringBack,
}: {
  routes: Discarded[];
  defaultOpen?: boolean;
  onBringBack: (route: Discarded) => void;
}) {
  const { t } = useTranslation("proposals");
  const format = useFormat();
  const [all, setAll] = useState(false);
  if (!routes.length) return null;
  return (
    <PanelSection
      icon="discarded"
      title={t("discarded.title")}
      summary={routes.length}
      collapsible
      defaultOpen={defaultOpen}
    >
      <p className="text-sm text-text-muted">{t("discarded.hint")}</p>
      <PickList
        aria-label={t("discarded.list")}
        options={(all ? routes : routes.slice(0, SHOWN)).map((r) => ({
          id: r.id,
          title: r.name,
          detail: r.via.length
            ? t("discarded.via", {
                distance: format.distance(r.distance),
                towns: format.list(r.via),
              })
            : format.distance(r.distance),
          end: (
            <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-text-muted">
              <Undo2 className="size-4" aria-hidden />
              {t("discarded.back")}
            </span>
          ),
        }))}
        onPick={(id) => {
          const route = routes.find((r) => r.id === id);
          if (route) onBringBack(route);
        }}
        footer={
          routes.length > SHOWN && (
            <MoreRow
              label={
                all
                  ? t("discarded.less")
                  : t("discarded.more", { count: routes.length })
              }
              expanded={all}
              onClick={() => setAll(!all)}
            />
          )
        }
      />
    </PanelSection>
  );
}
