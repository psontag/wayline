import { useNavigate } from "@tanstack/react-router";
import {
  asksIfRidden,
  draftEnds,
  localTimeToDate,
  type Trip,
} from "@wayline/domain";
import {
  Badge,
  Button,
  ChangeNotice,
  IconButton,
  InlineEdit,
  Menu,
  MenuItem,
  MenuSeparator,
  SaveStatus,
  useFormat,
} from "@wayline/ui";
import {
  CalendarCheck,
  Copy,
  Download,
  Ellipsis,
  Eye,
  Pencil,
  Redo2,
  Share2,
  Trash2,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TopBarActions } from "../../components/TopBarSlot";
import { useDeleteTrip, useDuplicateTrip } from "../../data/queries";
import { downloadTripGpx } from "../../data/gpx";
import { today } from "../../today";
import type { TripEditorState } from "./useTripEditor";

/** Save state and trip actions, in the app top bar. */
export function TripActions({
  trip,
  editor,
  canShare,
  onShare,
}: {
  trip: Trip;
  editor: TripEditorState;
  /** Only with trips on the server. */
  canShare: boolean;
  onShare: () => void;
}) {
  const { t } = useTranslation("tripEditor");

  return (
    <TopBarActions>
      {editor.readOnly ? (
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm text-text-muted">
            {t("header.sharedBy", { owner: trip.owner })}
          </span>
          <Badge size="md">
            <Eye className="mr-1 size-3.5" aria-hidden />
            {t("header.viewOnly")}
          </Badge>
        </div>
      ) : (
        <>
          <SaveStatus state={editor.saveState} />
          <div className="flex gap-1">
            <IconButton
              size="sm"
              label={t("header.undo")}
              icon={<Undo2 aria-hidden />}
              disabled={!editor.canUndo}
              onClick={editor.undo}
            />
            <IconButton
              size="sm"
              label={t("header.redo")}
              icon={<Redo2 aria-hidden />}
              disabled={!editor.canRedo}
              onClick={editor.redo}
            />
          </div>
          <Button size="sm" disabled={!canShare} onClick={onShare}>
            <Share2 aria-hidden />
            {t("header.share")}
          </Button>
        </>
      )}
      <Button size="sm" onClick={() => downloadTripGpx(trip)}>
        <Download aria-hidden />
        {t("header.exportGpx")}
      </Button>
    </TopBarActions>
  );
}

/** Trip name, editable on Rename, and the trip menu for a panel header. */
export function useTripTitle(trip: Trip, editor: TripEditorState) {
  const { t } = useTranslation("tripEditor");
  const [renaming, setRenaming] = useState(false);
  return {
    title: renaming ? (
      <InlineEdit
        value={trip.name}
        aria-label={t("header.renameLabel")}
        onCommit={(name) => {
          editor.rename(name);
          setRenaming(false);
        }}
        onCancel={() => setRenaming(false)}
      />
    ) : (
      trip.name
    ),
    actions: (
      <TripMenu
        trip={trip}
        editor={editor}
        onRename={() => setRenaming(true)}
      />
    ),
  };
}

/** Says when a draft goes away. Keep saves it. */
export function DraftNotice({
  trip,
  editor,
}: {
  trip: Trip;
  editor: TripEditorState;
}) {
  const { t } = useTranslation("tripEditor");
  const format = useFormat();
  return (
    <ChangeNotice
      title={t("draft.title")}
      detail={t("draft.detail", {
        date: format.date(
          localTimeToDate(
            draftEnds({ ...trip, stageCount: trip.stages.length }),
          ),
        ),
      })}
      actionLabel={t("draft.keep")}
      onAction={editor.keep}
      disabled={!editor.canEdit}
    />
  );
}

/** The dates are over and nobody said yet if the trip was ridden. */
export const asksNow = (trip: Trip, editor: TripEditorState) =>
  !editor.readOnly &&
  asksIfRidden({ ...trip, stageCount: trip.stages.length }, today());

/** "Did you ride it?" */
export function RiddenNotice({ editor }: { editor: TripEditorState }) {
  const { t } = useTranslation("tripEditor");
  return (
    <ChangeNotice
      icon={<CalendarCheck className="size-4 shrink-0" aria-hidden />}
      title={t("dates.ridden")}
      actionLabel={t("dates.riddenYes")}
      onAction={() => editor.answerRidden(true)}
      secondary={{
        label: t("dates.riddenNo"),
        onClick: () => editor.answerRidden(false),
      }}
      disabled={!editor.canEdit}
    />
  );
}

/** Rename, duplicate and delete, next to the trip name in the panel. */
export function TripMenu({
  trip,
  editor,
  onRename,
}: {
  trip: Trip;
  editor: TripEditorState;
  onRename: () => void;
}) {
  const { t } = useTranslation("tripEditor");
  const navigate = useNavigate();
  const duplicate = useDuplicateTrip();
  const remove = useDeleteTrip();

  return (
    <Menu
      trigger={
        <IconButton
          size="sm"
          label={t("header.menu")}
          icon={<Ellipsis aria-hidden />}
        />
      }
    >
      {!editor.readOnly && (
        <MenuItem
          icon={<Pencil aria-hidden />}
          disabled={!editor.canEdit}
          onSelect={onRename}
        >
          {t("header.rename")}
        </MenuItem>
      )}
      <MenuItem
        icon={<Copy aria-hidden />}
        onSelect={() =>
          duplicate.mutate(
            { id: trip.id, name: t("header.copyName", { name: trip.name }) },
            {
              onSuccess: (copy) =>
                void navigate({
                  to: "/trips/$tripId",
                  params: { tripId: copy.id },
                }),
            },
          )
        }
      >
        {t("header.duplicate")}
      </MenuItem>
      {!editor.readOnly && (
        <>
          <MenuSeparator />
          <MenuItem
            icon={<Trash2 aria-hidden />}
            tone="danger"
            onSelect={() => {
              if (!confirm(t("header.deleteConfirm", { name: trip.name }))) {
                return;
              }
              remove.mutate(trip.id, {
                onSuccess: () => void navigate({ to: "/trips" }),
              });
            }}
          >
            {t("header.delete")}
          </MenuItem>
        </>
      )}
    </Menu>
  );
}
