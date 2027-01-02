import {
  Badge,
  Button,
  Card,
  Chip,
  IconButton,
  Input,
  Label,
  SegmentedControl,
  Switch,
  WindMarker,
  Select,
  ChangeNotice,
  ChoiceList,
  DayCard,
  MoreRow,
  PanelHeader,
  PanelSection,
  StatTile,
  Stat,
  statIcons,
  type StatIcon,
  DayList,
  SurfaceBar,
  SurfaceLegend,
  ClimbLegend,
  ThemeScope,
  ThemeToggle,
  Toast,
  ToastProvider,
  ToastViewport,
  useFormat,
  type ResolvedTheme,
  Combobox,
  ConfirmDialog,
  Dialog,
  DateField,
  EmptyState,
  FormField,
  MapHint,
  ChartPanel,
  MapLayerMenu,
  MapLegend,
  Menu,
  NumberInput,
  PlaceMarker,
  RadioCards,
  TripRow,
  AlternativeMarker,
  DateButton,
  ElevationProfile,
  EndpointMarker,
  GhostViaMarker,
  ClusterMarker,
  HotelMarker,
  StationMarker,
  TownMarker,
  HotelRow,
  TrainRow,
  HoverMarker,
  InlineEdit,
  MenuItem,
  MenuSeparator,
  type ProfilePoint,
  SaveStatus,
  StopMarker,
  TextLink,
  PlaceBar,
  PlacePin,
  PreviewLabel,
  ViaActions,
  ViaMarker,
  ViaRow,
  type RideStop,
  RideTimeline,
  type RouteCard,
  RouteCards,
  type TimelineHour,
  WeatherTimeline,
  MessagePanel,
  ProgressBar,
  ProposalCard,
  ProposalCardSkeleton,
  ReachLabel,
  type ReachBand,
  ReachLegend,
  ReachTime,
  PickList,
  RouteLabel,
  routeColors,
  FloatingButton,
  FloatingTitle,
  DayWeather,
  LinkRow,
  ForecastDays,
  MapColorSwitch,
  RainDot,
  type RainKind,
  RainLegend,
  RainStrip,
  RideDayPicker,
  TripKindCard,
} from "@wayline/ui";
import {
  Mountain,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Ellipsis,
  EllipsisVertical,
  MousePointerClick,
  Pencil,
  Redo2,
  Share2,
  TrainFront,
  Trash2,
  Undo2,
} from "lucide-react";
import { WaylineError } from "@wayline/domain";
import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ErrorPanel, NotFoundScreen } from "../components/ErrorPanel";

const demoColor = "weather";

const demoRain: RainKind[] = [
  "dry",
  "dry",
  "showers",
  "wet",
  "wet",
  "showers",
  "dry",
  "dry",
  "dry",
  "showers",
  "dry",
  "dry",
  "wet",
  "dry",
  "showers",
  "dry",
];

const stages = [
  {
    day: 1,
    date: new Date(2027, 5, 12),
    from: "Bamberg",
    to: "Coburg",
    distance: 78_000,
    ascent: 650,
    surface: { paved: 70, gravel: 18, unpaved: 12 },
    temperature: { min: 15, max: 21 },
    feelsLike: 13,
    ridingHours: 4.25,
    wind: { kind: "tail", share: 0.6, speedKmh: 14 },
    color: "a",
  },
  {
    day: 2,
    date: new Date(2027, 5, 13),
    from: "Coburg",
    to: "Kronach",
    distance: 64_000,
    ascent: 720,
    surface: { paved: 62, gravel: 24, unpaved: 14 },
    temperature: { min: 17, max: 23 },
    feelsLike: 14,
    ridingHours: 3.5,
    wind: { kind: "head", share: 0.45, speedKmh: 16 },
    color: "b",
  },
  {
    day: 3,
    date: new Date(2027, 5, 14),
    from: "Kronach",
    to: "Kulmbach",
    distance: 58_000,
    ascent: 540,
    surface: { paved: 88, gravel: 12, unpaved: 0 },
    temperature: { min: 16, max: 24 },
    feelsLike: 15,
    ridingHours: 4.75,
    wind: { kind: "cross", share: 0.5, speedKmh: 9 },
    color: "a",
  },
] as const;

const alternatives = [
  { name: "Küps", distance: 56_000 },
  { name: "Kronach", distance: 64_000 },
  { name: "Steinwiesen", distance: 75_000 },
];

const errorDemos = [
  new WaylineError("OFFLINE", "offline"),
  new WaylineError("CONFLICT", "conflict"),
  new WaylineError("NOT_FOUND", "not found"),
  new TypeError("Failed to fetch dynamically imported module"),
];

export function DevComponentsPage() {
  const { t } = useTranslation("devComponents");
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2">
      <Column theme="light" title={t("light")} />
      <Column theme="dark" title={t("dark")} />
    </div>
  );
}

function Column({ theme, title }: { theme: ResolvedTheme; title: string }) {
  const { t } = useTranslation("devComponents");
  const format = useFormat();
  const profileLabelId = useId();
  const [profile, setProfile] = useState("touring");
  const [selectedDay, setSelectedDay] = useState(2);
  const [stop, setStop] = useState("Kronach");

  return (
    <ThemeScope
      theme={theme}
      className="flex min-w-0 flex-col gap-8 p-4 sm:p-6"
    >
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        <ThemeToggle />
      </div>

      <Section title={t("section.buttons")}>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary">{t("demo.planTrip")}</Button>
          <Button>
            <Download aria-hidden />
            {t("demo.exportGpx")}
          </Button>
          <Button variant="ghost">{t("demo.cancel")}</Button>
          <IconButton
            variant="secondary"
            label={t("demo.undo")}
            icon={<Undo2 aria-hidden />}
          />
          <IconButton label={t("demo.redo")} icon={<Redo2 aria-hidden />} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary" size="sm">
            <Download aria-hidden />
            {t("demo.exportGpx")}
          </Button>
          <Button size="sm">
            <Share2 aria-hidden />
            {t("demo.share")}
          </Button>
          <Button variant="ghost" size="sm">
            {t("demo.cancel")}
          </Button>
          <IconButton
            size="sm"
            label={t("demo.undo")}
            icon={<Undo2 aria-hidden />}
          />
          <Button variant="primary" disabled>
            {t("demo.planTrip")}
          </Button>
        </div>
      </Section>

      <Section title={t("section.fields")}>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-24">
            <Input
              label={t("demo.kmPerDay")}
              defaultValue="80"
              inputMode="numeric"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label id={profileLabelId}>{t("demo.profile")}</Label>
            <SegmentedControl
              aria-labelledby={profileLabelId}
              value={profile}
              onValueChange={setProfile}
              options={[
                { value: "touring", label: t("demo.touring") },
                { value: "fast", label: t("demo.fast") },
                { value: "scenic", label: t("demo.scenic") },
                { value: "quiet", label: t("demo.quiet") },
              ]}
            />
          </div>
        </div>
        <div className="flex max-w-sm flex-col gap-1.5">
          <Label htmlFor={`${profileLabelId}-rating`}>{t("demo.rating")}</Label>
          <Select
            id={`${profileLabelId}-rating`}
            defaultValue="8"
            options={ratingOptions(t("demo.ratingAny"))}
          />
        </div>
      </Section>

      <Section title={t("section.chips")}>
        <div className="flex flex-wrap items-center gap-1.5">
          {alternatives.map((alt) => (
            <Chip
              key={alt.name}
              selected={alt.name === stop}
              onClick={() => setStop(alt.name)}
            >
              {t("demo.alternative", {
                name: alt.name,
                distance: format.distance(alt.distance),
              })}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{t("demo.oneWay")}</Badge>
          <Badge>{t("demo.dayLoop")}</Badge>
          <Badge tone="accent">{t("demo.draft")}</Badge>
        </div>
      </Section>

      <Section title={t("section.stats")}>
        <Card className="flex flex-col gap-4">
          <SurfaceBar shares={{ paved: 70, gravel: 18, unpaved: 12 }} />
          <SurfaceBar
            caption
            shares={{ paved: 0.3, gravel: 0.1, unpaved: 0 }}
          />
          <SurfaceLegend unknown />
        </Card>
      </Section>

      <IconDemos />

      <Section title={t("section.stages")}>
        <div className="flex max-w-panel flex-col rounded-md bg-surface">
          <PanelHeader
            title={t("demo.tripName")}
            controls={
              <DateButton value="2027-06-12" onChange={() => undefined}>
                {format.date(new Date(2027, 5, 12))}
              </DateButton>
            }
            actions={
              <IconButton
                size="sm"
                label={t("demo.more")}
                icon={<Ellipsis aria-hidden />}
              />
            }
          />
          <PanelSection
            icon="trip"
            title={t("demo.sectionTrip")}
            summary={t("demo.tripSummary")}
          >
            <div className="grid grid-cols-3 gap-2">
              <StatTile
                icon="distance"
                label={t("demo.distance")}
                value={format.distance(252_000)}
              />
              <StatTile
                icon="ascent"
                label={t("demo.ascent")}
                value={format.elevation(2140)}
              />
              <StatTile
                icon="ridingTime"
                label={t("demo.ridingTime")}
                value={format.duration(16.2)}
                detail={t("demo.tileDetail")}
              />
            </div>
          </PanelSection>
          <PanelSection
            icon="days"
            title={t("demo.sectionDays")}
            summary={t("demo.daysHint")}
          >
            {stages.map((stage) => (
              <DayCard
                key={stage.day}
                label={String(stage.day)}
                date={format.date(stage.date)}
                place={stage.day === 2 ? stop : stage.to}
                color={stage.day % 2 ? "stage-a" : "stage-b"}
                distance={format.distance(stage.distance)}
                ascent={format.elevation(stage.ascent)}
                ridingTime={format.duration(stage.ridingHours)}
                dated
                weather={
                  stage.day !== 3 && (
                    <DayWeather
                      compact
                      temperature={stage.temperature}
                      rain={stage.day === 2 ? 1.2 : 0}
                      wind={stage.wind}
                      {...(stage.day === 1 && {
                        warnings: [t("demo.coldStart"), t("demo.lateArrival")],
                      })}
                    />
                  )
                }
                hotel={t("demo.hotelName")}
                changed={stage.day === 3}
                highlighted={stage.day === selectedDay}
                onClick={() => setSelectedDay(stage.day)}
              />
            ))}
          </PanelSection>
          <PanelSection
            icon="stop"
            title={t("demo.sectionStop")}
            summary={stop}
            collapsible
            notice={
              <ChangeNotice
                title={t("demo.changed")}
                detail={t("demo.changedDetail")}
                actionLabel={t("demo.revert")}
                onAction={() => setStop("Kronach")}
              />
            }
          >
            <ChoiceList
              aria-label={t("demo.sectionStop")}
              value={stop}
              onValueChange={setStop}
              options={alternatives.map((alt) => ({
                id: alt.name,
                title: alt.name,
                detail: format.distance(alt.distance),
                ...(alt.name === "Kronach" && { tag: t("demo.proposed") }),
              }))}
              footer={
                <MoreRow
                  label={t("demo.moreStops")}
                  expanded={false}
                  onClick={() => {}}
                />
              }
            />
          </PanelSection>
          <PanelSection
            icon="trains"
            title={t("demo.sectionTrains")}
            collapsible
            defaultOpen={false}
            summary={t("demo.trainsSummary")}
          >
            <LinkRow
              icon={<TrainFront aria-hidden />}
              title={t("demo.gettingThere")}
              subtitle={t("demo.trainTo")}
              onClick={() => setSelectedDay(1)}
            />
          </PanelSection>
        </div>
      </Section>

      <Section title={t("section.toast")}>
        <ToastProvider>
          <Toast
            open
            duration={Infinity}
            message={t("demo.toastMessage")}
            action={{ label: t("demo.toastAction"), onClick: () => undefined }}
          />
          <ToastViewport placement="inline" />
        </ToastProvider>
      </Section>

      <Section title={t("section.errors")}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {errorDemos.map((error) => (
            <Card key={error.message} padding="none">
              <ErrorPanel error={error} onRetry={() => undefined} />
            </Card>
          ))}
          <Card padding="none">
            <NotFoundScreen />
          </Card>
        </div>
      </Section>

      <FormDemos />
      <TripDemos />

      <SortFilterDemo />
      <TripEditorParts />
      <ProposalDemos />

      <PhoneParts />
    </ThemeScope>
  );
}

function IconDemos() {
  const { t } = useTranslation("devComponents");
  const format = useFormat();
  const [selected, setSelected] = useState(2);
  const [hovered, setHovered] = useState<number>();
  const days = [
    {
      label: "1",
      place: "Coburg",
      distance: format.distance(78_000),
      ascent: format.elevation(650),
    },
    {
      label: "2",
      place: "Kronach",
      distance: format.distance(64_000),
      ascent: format.elevation(720),
      warning: t("demo.fewBeds"),
    },
    {
      label: "3",
      place: "Kulmbach",
      distance: format.distance(31_000),
      ascent: format.elevation(240),
      tag: t("demo.halfDay"),
    },
  ];
  return (
    <Section title={t("section.icons")}>
      <Card className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {(Object.entries(statIcons) as [StatIcon, typeof Mountain][]).map(
            ([key, Icon]) => (
              <span key={key} className="flex items-center gap-2 text-sm">
                <Icon aria-hidden className="size-4 text-text-muted" />
                {t(`icon.${key}`)}
              </span>
            ),
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-3">
          <Stat
            icon="distance"
            value={format.distance(199_000)}
            label={t("demo.distance")}
          />
          <Stat
            icon="ascent"
            value={format.elevation(444)}
            label={t("demo.ascent")}
          />
          <Stat
            icon="ridingTime"
            value={format.duration(11.25)}
            label={t("icon.ridingTime")}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Stat
            size="sm"
            icon="distance"
            value={format.distance(199_000)}
            label={t("demo.distance")}
          />
          <Stat
            size="sm"
            icon="ascent"
            value={format.elevation(444)}
            label={t("demo.ascent")}
          />
          <Stat
            size="sm"
            icon="ridingTime"
            value={format.duration(11.25)}
            label={t("icon.ridingTime")}
          />
        </div>
        <SurfaceBar caption shares={{ paved: 97, gravel: 2, unpaved: 1 }} />
      </Card>
      <Card className="flex max-w-panel flex-col gap-4">
        <DayList
          days={days}
          selectedDay={selected}
          onSelectDay={setSelected}
          onHoverDay={setHovered}
        />
        <DayList
          days={days.map((day, i) => ({
            ...day,
            color: i % 2 ? "stage-b" : "stage-a",
          }))}
        />
        <span className="text-xs text-text-muted">
          {t("demo.hoveredDay", { day: hovered ?? "–" })}
        </span>
      </Card>
    </Section>
  );
}

const profile: ProfilePoint[] = Array.from({ length: 61 }, (_, i) => ({
  km: i,
  ele: 300 + 120 * Math.sin(i / 9) + 40 * Math.sin(i / 2.5),
  surface: i > 18 && i < 30 ? "gravel" : i > 44 && i < 50 ? "unpaved" : "paved",
}));

const profileClimbs = [
  { startKm: 3, endKm: 17 },
  { startKm: 41, endKm: 60, maxGrade: 9.5, steepKm: 0.6 },
];

// A proposed route that stayed in the valley between km 26 and 38.
const proposedProfile = profile
  .filter((p) => p.km >= 26 && p.km <= 38)
  .map((p) => ({
    km: p.km,
    ele: p.ele - 70 * Math.sin(((p.km - 26) / 12) * Math.PI),
  }));

const hours: TimelineHour[] = Array.from({ length: 12 }, (_, i) => {
  const hour = 7 + i;
  return {
    hour,
    rain: hour === 7 ? 1.4 : hour === 8 ? 0.6 : hour === 16 ? 0.2 : 0,
    rainChance: hour < 9 ? 0.8 : 0.3,
    feelsLike: 2 + 5 * Math.sin(((hour - 8) / 10) * Math.PI),
    clouds: hour < 9 ? 1 : hour < 12 ? 0.6 : 0.2,
    wind: {
      to: 60,
      speed: 12 + i,
      gusts: hour === 16 ? 48 : 20 + i,
    },
  };
});

const rideStops: RideStop[] = [
  {
    km: 0,
    hour: 9,
    name: "Bamberg",
    kind: "end",
    detail: "15 km",
    feelsLike: 9,
    wind: { kind: "cross", speed: 17 },
  },
  {
    km: 15,
    hour: 10,
    name: "Baunach",
    kind: "town",
    detail: "31 km",
    feelsLike: 11,
    wind: { kind: "tail", speed: 21 },
  },
  {
    km: 46,
    hour: 12.05,
    name: "Highest point",
    kind: "top",
    detail: "359 m · 20 km",
    feelsLike: 14,
    wind: { kind: "head", speed: 25 },
    rain: 2.3,
  },
  {
    km: 66,
    hour: 13.35,
    name: "Bamberg",
    kind: "end",
    detail: "3 h 20 before sunset",
    feelsLike: 15,
  },
];

const loop = (lon: number, lat: number): [number, number][] =>
  Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * 2 * Math.PI;
    return [
      10.9 + lon * Math.sin(a) * (1 + 0.3 * Math.cos(3 * a)),
      49.9 + lat * Math.cos(a),
    ];
  });

const loopCards: RouteCard[] = [
  {
    id: "a",
    name: "via Hirschaid, Pommersfelden",
    line: loop(0.2, 0.08),
    color: "route2",
    distance: 67_000,
    ascent: 329,
    detail: "Hillier",
  },
  {
    id: "b",
    name: "via Lohndorf",
    line: loop(0.1, 0.12),
    color: "route3",
    distance: 71_000,
    ascent: 695,
    detail: "Hillier · Scenic",
  },
];

function TripEditorParts() {
  const { t } = useTranslation("devComponents");
  const [hoverKm, setHoverKm] = useState<number>();
  const [rideStart, setRideStart] = useState(9);
  const [mapTime, setMapTime] = useState(10);
  const [rideStop, setRideStop] = useState<number>();
  const [loopId, setLoopId] = useState<string>();
  const [date, setDate] = useState("2027-06-12");
  const [name, setName] = useState("Franconia, four days");
  const [renaming, setRenaming] = useState(false);
  const [trainSaved, setTrainSaved] = useState(true);
  return (
    <Section title={t("section.tripEditor")}>
      <Card className="flex flex-col gap-3">
        <ClimbLegend />
        <ElevationProfile
          axes
          points={profile}
          climbs={profileClimbs}
          compare={proposedProfile}
          hoverKm={hoverKm}
          onHoverKm={setHoverKm}
          aria-label={t("demo.elevation")}
        />
        <ElevationProfile axes points={[]} aria-label={t("demo.elevation")} />
        <ChartPanel
          title={t("demo.chartPanel")}
          tabs={
            <SegmentedControl
              options={[
                { value: "weather", label: t("demo.weather") },
                { value: "elevation", label: t("demo.elevationView") },
              ]}
              value="weather"
              onValueChange={() => {}}
            />
          }
        >
          <WeatherTimeline
            hours={hours}
            sunrise={7.1}
            sunset={16.75}
            start={rideStart}
            duration={4.25}
            onStartChange={setRideStart}
            describe={(h) =>
              h < 9 ? t("demo.rideRain") : t("demo.rideHeadwind")
            }
            windOf={(h) => [
              { from: h, to: h + 1.5, kind: "tail" },
              { from: h + 1.5, to: h + 2.5, kind: "cross" },
              { from: h + 2.5, to: h + 4.25, kind: "head" },
            ]}
            best={{ start: 9.5, reason: t("demo.bestReason") }}
            time={mapTime}
            onTimeChange={setMapTime}
          />
        </ChartPanel>
      </Card>
      <Card className="flex flex-col gap-3">
        <RideTimeline
          aria-label={t("demo.ride")}
          stops={rideStops}
          active={rideStop}
          onHover={setRideStop}
        />
        <RouteCards
          aria-label={t("demo.loops")}
          routes={loopCards}
          hoveredId={loopId}
          onHover={setLoopId}
          onSelect={setLoopId}
        />
      </Card>
      <Card className="flex flex-col gap-3">
        <HotelRow
          name="Hotel Bauerngirgl"
          stars={3}
          distance={400}
          website="https://example.com"
          action={
            <Button variant="ghost" size="sm">
              {t("demo.change")}
            </Button>
          }
        />
        <TextLink href="https://www.bahn.de" target="_blank" rel="noreferrer">
          <TrainFront aria-hidden />
          {t("demo.train")}
        </TextLink>
        <div className="-mx-2 flex flex-col">
          <TrainRow
            departure={new Date(2026, 5, 12, 6, 12)}
            arrival={new Date(2026, 5, 12, 9, 28)}
            changes={1}
            lines={["ICE 591", "RE 10"]}
            href="https://www.bahn.de"
            reservation
            saved={trainSaved}
            onToggleSave={() => setTrainSaved(!trainSaved)}
          />
          <TrainRow
            departure={new Date(2026, 5, 12, 7, 12)}
            arrival={new Date(2026, 5, 12, 10, 2)}
            changes={0}
            lines={["IC 2063"]}
            href="https://www.bahn.de"
            reservation
          />
        </div>
      </Card>
      <div className="flex flex-wrap items-center gap-3">
        <SaveStatus state="saved" />
        <SaveStatus state="saving" />
        <SaveStatus state="error" />
        <DateButton value={date} onChange={setDate}>
          {date}
        </DateButton>
        <Menu
          trigger={
            <IconButton
              size="sm"
              label={t("demo.menu")}
              icon={<EllipsisVertical aria-hidden />}
            />
          }
        >
          <MenuItem
            icon={<Pencil aria-hidden />}
            onSelect={() => setRenaming(true)}
          >
            {t("demo.rename")}
          </MenuItem>
          <MenuSeparator />
          <MenuItem icon={<Trash2 aria-hidden />} tone="danger">
            {t("demo.delete")}
          </MenuItem>
        </Menu>
        {renaming ? (
          <InlineEdit
            value={name}
            aria-label={t("demo.rename")}
            onCommit={(next) => {
              setName(next);
              setRenaming(false);
            }}
            onCancel={() => setRenaming(false)}
          />
        ) : (
          <span className="text-md font-bold">{name}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-md bg-bg p-4">
        <EndpointMarker name="Bamberg" station />
        <WindMarker from={250} speed={8} label={t("demo.windMarker")} />
        <WindMarker from={250} speed={22} label={t("demo.windMarker")} />
        <StopMarker day={1} name="Coburg" />
        <StopMarker day={1} name="Coburg" tone="start" />
        <StopMarker day={2} name="Kronach" selected />
        <StopMarker day={3} name="Ludwigsstadt" tone="muted" />
        <EndpointMarker name="Bamberg" station tone="start" />
        <AlternativeMarker
          label={t("demo.alternative", { name: "Küps", distance: "56 km" })}
        />
        <AlternativeMarker
          label={t("demo.alternative", { name: "Mitwitz", distance: "61 km" })}
          beds={4}
          color="route3"
          day={2}
        />
        <AlternativeMarker
          label={t("demo.alternative", { name: "Pressig", distance: "72 km" })}
          beds={6}
          color="route5"
          day={2}
          selected
        />
        <TownMarker name="Kronach" hotels={14} />
        <TownMarker name="Coburg" hotels={52} selected />
        <HotelMarker
          name="Hotel Krone"
          kind="hotel"
          stars={3}
          detour={1200}
          website="https://example.com"
        />
        <HotelMarker
          name="Pension Rose"
          kind="guest_house"
          detour={400}
          selected
        />
        <HotelMarker
          name="Gasthof Post"
          kind="guest_house"
          detour={800}
          compact
        />
        <ClusterMarker kind="hotels" count={7} />
        <StationMarker name="Lichtenfels" href="https://www.bahn.de" />
        <ClusterMarker kind="stations" count={3} />
        <HoverMarker />
        <ViaMarker aria-label={t("demo.removeVia")} />
        <ViaMarker aria-label={t("demo.viaName")} selected />
        <GhostViaMarker />
        <ViaActions
          label={t("demo.viaName")}
          removeLabel={t("demo.remove")}
          onRemove={() => undefined}
          moveLabel={t("demo.move")}
          onMove={() => undefined}
        />
        <PlacePin />
        <PreviewLabel warning={t("demo.twice")}>{t("demo.delta")}</PreviewLabel>
      </div>
      <PlaceBar
        title={t("demo.placeTitle")}
        detail={t("demo.delta")}
        warning={t("demo.twice")}
        cancelLabel={t("demo.cancel")}
        doneLabel={t("demo.done")}
        onCancel={() => undefined}
        onDone={() => undefined}
      />
      <div className="flex max-w-sm flex-col gap-1">
        <ViaRow
          n={1}
          name="Lichtenfels"
          detail="34 km"
          onSelect={() => undefined}
          removeLabel={t("demo.removeVia")}
          onRemove={() => undefined}
        />
        <ViaRow
          n={2}
          name="Kloster Banz"
          detail="58 km"
          selected
          onSelect={() => undefined}
          removeLabel={t("demo.removeVia")}
          onRemove={() => undefined}
        />
      </div>
    </Section>
  );
}

function PhoneParts() {
  const { t } = useTranslation("devComponents");
  return (
    <Section title={t("section.phone")}>
      <div className="flex items-center gap-2 rounded-md bg-hover p-3">
        <FloatingButton label={t("demo.back")}>
          <ChevronLeft aria-hidden />
        </FloatingButton>
        <FloatingTitle
          title={t("demo.tripName")}
          subtitle="Sat 12 Jun – Tue 15 Jun · 252 km"
        />
        <FloatingButton label={t("demo.undo")}>
          <Undo2 aria-hidden />
        </FloatingButton>
        <FloatingButton label={t("demo.redo")} disabled>
          <Redo2 aria-hidden />
        </FloatingButton>
        <FloatingButton label={t("demo.more")}>
          <Ellipsis aria-hidden />
        </FloatingButton>
      </div>
    </Section>
  );
}

function ratingOptions(any: string) {
  return [
    { value: "any", label: any },
    { value: "7", label: "7+" },
    { value: "8", label: "8+" },
    { value: "9", label: "9+" },
  ];
}

function MapLayerDemo() {
  const { t } = useTranslation("devComponents");
  const [on, setOn] = useState({
    network: true,
    hotels: true,
    stations: false,
    rain: true,
    wind: true,
  });
  return (
    <MapLayerMenu
      groups={[
        {
          title: t("demo.layersMap"),
          items: [
            { kind: "network", label: t("demo.network"), checked: on.network },
            { kind: "hotels", label: t("demo.hotels"), checked: on.hotels },
            {
              kind: "stations",
              label: t("demo.stations"),
              checked: on.stations,
            },
          ],
        },
        {
          title: t("demo.layersWeather"),
          items: [
            { kind: "rain", label: t("demo.rain"), checked: on.rain },
            { kind: "wind", label: t("demo.wind"), checked: on.wind },
          ],
        },
      ]}
      onCheckedChange={(kind, checked) => setOn({ ...on, [kind]: checked })}
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-md font-bold text-text-muted">{title}</h2>
      {children}
    </section>
  );
}

const demoPlaces = ["Bamberg", "Coburg", "Kronach", "Kulmbach", "Lichtenfels"];

function FormDemos() {
  const { t } = useTranslation("devComponents");
  const id = useId();
  const [kind, setKind] = useState("one-way");
  const [days, setDays] = useState<number | undefined>(3);
  const [km, setKm] = useState<number | undefined>(70);
  const [date, setDate] = useState("2027-06-12");
  const [place, setPlace] = useState("Bamberg");
  const [search, setSearch] = useState("");
  const [profile, setProfile] = useState("touring");
  const [withWind, setWithWind] = useState(true);
  const placeOption = (name: string) => ({
    value: name,
    label: name,
    description: t("demo.station"),
    icon: <TrainFront aria-hidden />,
  });

  return (
    <Section title={t("section.forms")}>
      <div className="flex max-w-panel flex-col gap-4">
        <FormField label={t("demo.kind")} labelId={`${id}-kind`}>
          <RadioCards
            aria-labelledby={`${id}-kind`}
            value={kind}
            onValueChange={setKind}
            options={[
              {
                value: "one-way",
                label: t("demo.oneWayTrip"),
                hint: t("demo.oneWayHint"),
              },
              {
                value: "loop",
                label: t("demo.loop"),
                hint: t("demo.loopHint"),
              },
            ]}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label={t("demo.start")} htmlFor={`${id}-place`}>
            <Combobox
              id={`${id}-place`}
              options={demoPlaces
                .filter((p) => p.toLowerCase().includes(search.toLowerCase()))
                .map(placeOption)}
              onSearchChange={setSearch}
              value={place}
              selected={placeOption(place)}
              onValueChange={setPlace}
            />
          </FormField>
          <FormField label={t("demo.startDate")} htmlFor={`${id}-date`}>
            <DateField
              id={`${id}-date`}
              clearable
              value={date}
              onValueChange={setDate}
            />
          </FormField>
          <FormField label={t("demo.days")} htmlFor={`${id}-days`}>
            <NumberInput
              id={`${id}-days`}
              value={days}
              onValueChange={setDays}
            />
          </FormField>
          <FormField
            label={t("demo.kmPerDay")}
            htmlFor={`${id}-km`}
            error={km ? undefined : t("demo.kmError")}
          >
            <NumberInput
              id={`${id}-km`}
              unit={t("demo.km")}
              value={km}
              onValueChange={setKm}
              aria-invalid={!km}
              aria-describedby={km ? undefined : `${id}-km-error`}
            />
          </FormField>
        </div>
        <FormField
          label={t("demo.profile")}
          labelId={`${id}-profile`}
          hint={t("demo.profileHint")}
        >
          <SegmentedControl
            stretch
            aria-labelledby={`${id}-profile`}
            value={profile}
            onValueChange={setProfile}
            options={[
              { value: "touring", label: t("demo.touring") },
              { value: "fast", label: t("demo.fast") },
              { value: "scenic", label: t("demo.scenic") },
              { value: "quiet", label: t("demo.quiet") },
            ]}
          />
        </FormField>
        <Switch
          checked={withWind}
          onCheckedChange={setWithWind}
          label={t("demo.withWind")}
          hint={t("demo.withWindHint")}
        />
      </div>
    </Section>
  );
}

function TripDemos() {
  const { t } = useTranslation("devComponents");
  const [dialog, setDialog] = useState(false);
  const [shareDialog, setShareDialog] = useState(false);
  const [openRow, setOpenRow] = useState(true);
  const [checked, setChecked] = useState(true);
  return (
    <Section title={t("section.trips")}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ul className="flex flex-col gap-1">
          <TripRow
            title={t("demo.tripName")}
            color="route1"
            stats={t("demo.tripStats")}
            open={openRow}
            onClick={() => setOpenRow(!openRow)}
            selection={{
              checked: false,
              label: t("demo.selectTrip"),
              onToggle: () => undefined,
            }}
          >
            <Button size="sm">{t("demo.openTrip")}</Button>
            <Menu
              trigger={
                <IconButton
                  size="sm"
                  label={t("demo.actions")}
                  icon={<Ellipsis aria-hidden />}
                />
              }
            >
              <MenuItem icon={<Copy aria-hidden />}>
                {t("demo.duplicate")}
              </MenuItem>
              <MenuItem
                icon={<Trash2 aria-hidden />}
                tone="danger"
                onSelect={() => setDialog(true)}
              >
                {t("demo.delete")}
              </MenuItem>
            </Menu>
          </TripRow>
          <TripRow
            title={t("demo.tripName")}
            color="route3"
            badge={<Badge>{t("demo.draft")}</Badge>}
            subtitle={t("demo.sharedBy")}
            stats={t("demo.tripStats")}
            end={
              <IconButton
                size="sm"
                label={t("demo.openTrip")}
                icon={<ChevronRight aria-hidden />}
              />
            }
            onClick={() => setChecked(!checked)}
            selection={{
              checked,
              label: t("demo.selectTrip"),
              onToggle: () => setChecked(!checked),
            }}
            notice={
              <ChangeNotice
                title={t("demo.ridden")}
                actionLabel={t("demo.yes")}
                onAction={() => undefined}
                secondary={{ label: t("demo.no"), onClick: () => undefined }}
              />
            }
          />
        </ul>
        <div className="flex flex-col items-start gap-3">
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => setDialog(true)}>
              <Trash2 aria-hidden />
              {t("demo.delete")}
            </Button>
            <Button onClick={() => setShareDialog(true)}>
              <Share2 aria-hidden />
              {t("demo.share")}
            </Button>
          </div>
          <PlaceMarker name={t("demo.placeName")} />
          <MapLegend
            items={[
              { label: t("demo.network"), line: "network" },
              { label: t("demo.route"), line: "route" },
              { label: t("demo.area"), line: "dashed" },
            ]}
          />
          <MapLayerDemo />
          <MapHint icon={<MousePointerClick aria-hidden />}>
            {t("demo.mapHint")}
          </MapHint>
        </div>
      </div>
      <EmptyState
        title={t("demo.emptyTitle")}
        text={t("demo.emptyText")}
        action={<Button variant="primary">{t("demo.planTrip")}</Button>}
      />
      <ConfirmDialog
        open={dialog}
        onOpenChange={setDialog}
        title={t("demo.deleteTitle")}
        description={t("demo.deleteText")}
        confirmLabel={t("demo.delete")}
        tone="danger"
        onConfirm={() => undefined}
      />
      <Dialog
        open={shareDialog}
        onOpenChange={setShareDialog}
        title={t("demo.shareTitle")}
        description={t("demo.shareText")}
        footer={
          <Button variant="primary" onClick={() => setShareDialog(false)}>
            {t("demo.done")}
          </Button>
        }
      >
        <Input label={t("demo.email")} type="email" />
      </Dialog>
    </Section>
  );
}

/** Last changed first. */
const filterTrips = [
  { name: "Bamberg – Kulmbach", group: "Planned", days: 3, km: 200, up: 1900 },
  { name: "Loop from Pforzheim", group: "Wanted", days: 1, km: 64, up: 820 },
  { name: "Karlsruhe – Speyer", group: "Planned", days: 1, km: 58, up: 140 },
  { name: "Würzburg – Bamberg", group: "Wanted", days: 2, km: 142, up: 760 },
  { name: "Loop from Heidelberg", group: "Wanted", days: 1, km: 81, up: 1050 },
] as const;
const filterGroups = ["Planned", "Wanted"] as const;
const filterLengths = ["Any", "One", "Several"] as const;
const sortOrders = ["Changed", "Short", "Flat"] as const;

/** The pattern from "Sort and filter" in the design system. */
function SortFilterDemo() {
  const { t } = useTranslation("devComponents");
  const format = useFormat();
  const [q, setQ] = useState("");
  const [length, setLength] = useState<string>("Any");
  const [group, setGroup] = useState<string>();
  const [sort, setSort] = useState<string>("Changed");

  const found = filterTrips.filter(
    (trip) =>
      trip.name.toLowerCase().includes(q.trim().toLowerCase()) &&
      (length === "Any" || (length === "One") === (trip.days === 1)),
  );
  const inGroup = (name?: string) =>
    found.filter((trip) => !name || trip.group === name);
  const shown = inGroup(group);
  if (sort !== "Changed") {
    const value = (trip: (typeof shown)[number]) =>
      sort === "Short" ? trip.km : trip.up;
    shown.sort((a, b) => value(a) - value(b) || a.name.localeCompare(b.name));
  }

  return (
    <Section title={t("section.sortFilter")}>
      <div className="max-w-panel overflow-hidden rounded-lg border border-border bg-surface">
        <PanelHeader
          title={t("demo.filterTitle")}
          notice={
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    type="search"
                    aria-label={t("demo.filterSearch")}
                    placeholder={t("demo.filterSearch")}
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                  />
                </div>
                <div className="shrink-0">
                  <Select
                    aria-label={t("demo.filterLength")}
                    value={length}
                    onValueChange={setLength}
                    options={filterLengths.map((value) => ({
                      value,
                      label: t(`demo.filterLength${value}`),
                    }))}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Chip selected={!group} onClick={() => setGroup(undefined)}>
                  {t("demo.filterCount", {
                    name: t("demo.filterAll"),
                    count: found.length,
                  })}
                </Chip>
                {filterGroups.map((name) => (
                  <Chip
                    key={name}
                    selected={group === name}
                    onClick={() => setGroup(name)}
                  >
                    {t("demo.filterCount", {
                      name: t(`demo.filter${name}`),
                      count: inGroup(name).length,
                    })}
                  </Chip>
                ))}
              </div>
            </div>
          }
        />
        {shown.length > 0 ? (
          <PanelSection
            icon="days"
            title={t("demo.filterTitle")}
            summary={t("demo.filterTrips", { count: shown.length })}
          >
            <div className="self-end">
              <Select
                size="sm"
                aria-label={t("demo.sortLabel")}
                value={sort}
                onValueChange={setSort}
                options={sortOrders.map((value) => ({
                  value,
                  label: t(`demo.sort${value}`),
                }))}
              />
            </div>
            <PickList
              aria-label={t("demo.filterTitle")}
              onPick={() => undefined}
              options={shown.map((trip) => ({
                id: trip.name,
                title: trip.name,
                detail: [
                  t("demo.filterDays", { count: trip.days }),
                  format.distance(trip.km * 1000),
                  format.elevation(trip.up),
                ].join(" · "),
              }))}
            />
          </PanelSection>
        ) : (
          <div className="flex flex-col items-start gap-3 p-4">
            <p className="text-sm text-text-muted" role="status">
              {t("demo.filterNothing")}
            </p>
            <Button
              size="sm"
              onClick={() => {
                setQ("");
                setLength("Any");
                setGroup(undefined);
              }}
            >
              {t("demo.filterClear")}
            </Button>
          </div>
        )}
      </div>
    </Section>
  );
}

function ProposalDemos() {
  const { t } = useTranslation("devComponents");
  const format = useFormat();
  const [selected, setSelected] = useState(2);
  const stats = [
    {
      icon: "distance" as const,
      value: format.distance(252_000),
      label: t("demo.distance"),
    },
    {
      icon: "ascent" as const,
      value: format.elevation(2340),
      label: t("demo.ascent"),
    },
    {
      icon: "ridingTime" as const,
      value: format.duration(15.5),
      label: t("icon.ridingTime"),
    },
  ];
  const days = [
    { label: "1", place: "Coburg", distance: format.distance(21_000) },
    {
      label: "2",
      place: "Kronach",
      distance: format.distance(29_000),
      tag: t("demo.shortDay"),
    },
    { label: "3", place: "Bayreuth", distance: format.distance(11_000) },
  ];
  return (
    <Section title={t("section.proposals")}>
      <Card className="flex flex-col gap-2">
        <span className="font-bold">{t("demo.routing")}</span>
        <ProgressBar value={0.68} aria-label={t("demo.routing")} />
      </Card>
      <div className="flex flex-col gap-2">
        {[1, 2].map((n) => (
          <ProposalCard
            key={n}
            letter={n === 1 ? "A" : "B"}
            color={n === 1 ? "route1" : "route2"}
            title={t("demo.proposalTitle")}
            subtitle={t("demo.proposalSubtitle")}
            tags={
              n === 2
                ? [
                    {
                      label: t("demo.flattest"),
                      hint: t("demo.flattestHint"),
                    },
                  ]
                : [
                    { label: t("demo.tagWater"), hint: t("demo.tagHint") },
                    { label: t("demo.tagNature"), hint: t("demo.tagHint") },
                    { label: t("demo.tagDry"), hint: t("demo.tagHint") },
                    { label: t("demo.tagRoute"), hint: t("demo.tagHint") },
                    {
                      label: t("demo.flattest"),
                      hint: t("demo.flattestHint"),
                    },
                  ]
            }
            stats={stats}
            surface={{ paved: 84, gravel: 12, unpaved: 4 }}
            dayKm={(n === 1 ? [52, 74, 108] : [68, 72, 70]).map((km) => ({
              km,
              target: 70,
            }))}
            days={days}
            selected={selected === n}
            onSelect={() => setSelected(n)}
            onDiscard={() => undefined}
          >
            <Button variant="primary">{t("demo.openTrip")}</Button>
          </ProposalCard>
        ))}
        <ProposalCardSkeleton />
      </div>
      <div className="flex items-center gap-3">
        <RouteLabel label="1" color="route1" selected />
        {routeColors.slice(1).map((color, i) => (
          <RouteLabel key={color} label={String(i + 2)} color={color} />
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <ReachLabel
          name={t("demo.reachStation")}
          time={t("demo.reachTime")}
          changes={t("demo.reachChanges")}
          reservation={{
            mark: t("demo.reachMark"),
            label: t("demo.reachHint"),
          }}
        />
        <ReachLegend
          bands={([1, 2, 3, 4, 6] as const).map((hours, i) => ({
            band: (i + 1) as ReachBand,
            label: t("demo.reachBand", { count: hours }),
          }))}
          over={t("demo.reachOver")}
          reservation={{
            mark: t("demo.reachMark"),
            name: t("demo.reachName"),
            label: t("demo.reachHint"),
          }}
        />
      </div>
      <div className="max-w-panel">
        <PickList
          aria-label={t("demo.areas")}
          onPick={() => {}}
          options={(
            [
              ["kraichgau", t("demo.areaKraichgau"), 40, 1],
              ["pfalz", t("demo.areaPfalz"), 65, 2],
              ["tauber", t("demo.areaTauber"), 170, 3],
              ["allgaeu", t("demo.areaAllgaeu"), 235, 4],
              ["harz", t("demo.areaHarz"), 310, 5],
            ] as const
          ).map(([id, title, minutes, band], row) => ({
            id,
            title,
            detail: t("demo.reachChanges"),
            end: <ReachTime time={format.duration(minutes / 60)} band={band} />,
            start: <RainDot rain={demoRain[(row * 3) % 16]} />,
            muted: demoRain[(row * 3) % 16] === "wet",
            below: (
              <RainStrip
                aria-label={t("demo.rainStrip")}
                days={demoRain.map((_, i) => ({
                  rain: demoRain[(i + row * 3) % 16] ?? "dry",
                  rough: i > 10,
                  selected: i >= 2 && i < 5,
                }))}
              />
            ),
          }))}
        />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <TripKindCard
          kind="day"
          title={t("demo.kindDay")}
          text={t("demo.kindText")}
          className="md:col-span-2"
        >
          <RideDayPicker
            aria-label={t("demo.rideDays")}
            days={[
              {
                label: t("demo.rideToday"),
                rain: "showers",
                weather: t("demo.rideTodayWeather"),
                wind: { to: 90, speed: 24, text: t("demo.rideTodayWind") },
                onPick: () => {},
              },
              {
                label: t("demo.rideTomorrow"),
                selected: true,
                rain: "dry",
                weather: t("demo.rideTomorrowWeather"),
                wind: { to: 45, speed: 12, text: t("demo.rideTomorrowWind") },
                onPick: () => {},
              },
            ]}
            other={{
              label: t("demo.rideOther"),
              hint: t("demo.rideOther"),
              value: "",
              min: "2027-01-01",
              onPick: () => {},
            }}
          />
        </TripKindCard>
        <TripKindCard
          kind="multi"
          title={t("demo.kindMulti")}
          text={t("demo.kindText")}
        />
        <TripKindCard
          kind="explore"
          title={t("demo.kindExplore")}
          text={t("demo.kindText")}
        />
      </div>
      <div className="flex max-w-panel flex-col gap-3">
        <ForecastDays
          aria-label={t("demo.forecastDays")}
          onPick={() => {}}
          days={demoRain.map((_, i) => ({
            weekday: ["S", "S", "M", "T", "W", "T", "F"][i % 7] ?? "",
            day: String(14 + i),
            label: t("demo.forecastDays"),
            counts: {
              dry: 10 + ((i * 7) % 20),
              showers: (i * 5) % 9,
              wet: i % 4,
            },
            rough: i > 10,
            weekend: i % 7 < 2,
            selected: i >= 2 && i < 5,
          }))}
        />
        <RainStrip
          size="md"
          aria-label={t("demo.rainStrip")}
          days={demoRain.map((rain, i) => ({ rain, rough: i > 10 }))}
        />
        <div className="self-start">
          <MapColorSwitch
            aria-label={t("demo.colorBy")}
            options={[
              { value: "reach", label: t("demo.byReach") },
              { value: "weather", label: t("demo.byWeather") },
            ]}
            value={demoColor}
            onValueChange={() => {}}
            legend={
              <RainLegend
                labels={{
                  dry: t("demo.dry"),
                  showers: t("demo.showers"),
                  wet: t("demo.wet"),
                }}
                over={t("demo.reachOver")}
              />
            }
          />
        </div>
      </div>
      <Card padding="none">
        <MessagePanel
          icon={<Mountain aria-hidden />}
          title={t("demo.noResultTitle")}
          text={t("demo.noResultText")}
          actions={
            <Button variant="primary">{t("demo.noResultAction")}</Button>
          }
        />
      </Card>
    </Section>
  );
}
