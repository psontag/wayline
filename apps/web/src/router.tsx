import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect,
} from "@tanstack/react-router";
import { AppShell } from "./components/AppShell";
import { ErrorScreen, NotFoundScreen } from "./components/ErrorPanel";
import { DevComponentsPage } from "./pages/DevComponentsPage";
import { validateDayTripSearch } from "./pages/dayTrip/search";
import { validateExploreSearch } from "./pages/explore/search";
import { validateMultiTripSearch } from "./pages/multiTrip/search";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { validateTripEditorSearch } from "./pages/tripEditor/search";
import { validateTripListSearch } from "./pages/tripList/search";

// Each screen owns its folder in pages/, including its search params.
// Screens with a map load lazily: MapLibre is large.

const rootRoute = createRootRoute({
  component: AppShell,
});

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: ({ location }) => {
    // Older links to the trip list with filters.
    const search = validateTripListSearch(location.search);
    if (Object.keys(search).length > 0) {
      throw redirect({ to: "/trips", search, replace: true });
    }
  },
  component: lazyRouteComponent(
    () => import("./pages/newTrip/StartPage"),
    "StartPage",
  ),
});

// Older links.
const newTripRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/new",
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});

const tripListRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/trips",
  validateSearch: validateTripListSearch,
  component: lazyRouteComponent(
    () => import("./pages/tripList/TripListPage"),
    "TripListPage",
  ),
});

const dayTripRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/day",
  validateSearch: validateDayTripSearch,
  component: lazyRouteComponent(
    () => import("./pages/dayTrip/DayTripPage"),
    "DayTripPage",
  ),
});

const multiTripRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/multi",
  validateSearch: validateMultiTripSearch,
  component: lazyRouteComponent(
    () => import("./pages/multiTrip/MultiTripPage"),
    "MultiTripPage",
  ),
});

const exploreRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/explore",
  validateSearch: validateExploreSearch,
  component: lazyRouteComponent(
    () => import("./pages/explore/ExplorePage"),
    "ExplorePage",
  ),
});

const importTripRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/import",
  component: lazyRouteComponent(
    () => import("./pages/importTrip/ImportTripPage"),
    "ImportTripPage",
  ),
});

const tripEditorRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/trips/$tripId",
  validateSearch: validateTripEditorSearch,
  component: lazyRouteComponent(
    () => import("./pages/tripEditor/TripEditorPage"),
    "TripEditorPage",
  ),
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});

const mapRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/map",
  component: lazyRouteComponent(() => import("./pages/MapPage"), "MapPage"),
});

const devComponentsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dev/components",
  component: DevComponentsPage,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  newTripRoute,
  tripListRoute,
  dayTripRoute,
  multiTripRoute,
  exploreRoute,
  importTripRoute,
  tripEditorRoute,
  settingsRoute,
  mapRoute,
  devComponentsRoute,
]);

export const router = createRouter({
  routeTree,
  // Errors in a screen show inside the app shell, with the top bar.
  defaultErrorComponent: ({ error, reset }) => (
    <ErrorScreen
      error={error}
      onRetry={() => {
        reset();
        void router.invalidate();
      }}
    />
  ),
  defaultNotFoundComponent: NotFoundScreen,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
  interface HistoryState {
    /** The trip was opened from its proposals, one step back. */
    fromProposals?: boolean;
  }
}
