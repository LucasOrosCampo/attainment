import type { DocumentClient } from "@/lib/documents";
import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRoute, lazyRouteComponent, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import type { CategoryClient } from "@/lib/categories";
import type { CardClient } from "@/lib/cards";
import type { AiClient } from "@/lib/ai";
import type { UnitClient } from "@/lib/units";
import { categoryPath, design, home, library, settings, unitPath, upcoming } from "@/navigation";
import { Home } from "@/pages/home";
import { SectionPage } from "@/pages/section";
import { Settings } from "@/pages/settings";
import { PreferencesProvider } from "@/preferences";

const rootRoute = createRootRouteWithContext<{
  queryClient: QueryClient;
  categories: CategoryClient;
  units: UnitClient;
  documents: DocumentClient;
  ai: AiClient;
  cards: CardClient;
}>()({
  component: () => <PreferencesProvider><AppLayout /></PreferencesProvider>,
  notFoundComponent: NotFound,
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: home.path,
  component: Home,
});

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: library.path,
  component: lazyRouteComponent(() => import("@/pages/library")),
});

const Study = lazyRouteComponent(() => import("@/pages/study"));
const categoryRoute = createRoute({ getParentRoute: () => rootRoute, path: categoryPath, component: Study });
const unitRoute = createRoute({ getParentRoute: () => rootRoute, path: unitPath, component: Study });

const sectionRoutes = upcoming.map(section => createRoute({
  getParentRoute: () => rootRoute,
  path: section.path,
  component: section.path === "/tarjetas" || section.path === "/examenes" ? lazyRouteComponent(() => import("@/pages/decks")) : () => <SectionPage section={section} />,
}));

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: settings.path,
  component: Settings,
});

const designRoutes = import.meta.env.DEV ? [createRoute({
  getParentRoute: () => rootRoute,
  path: design.path,
  component: lazyRouteComponent(() => import("@/pages/design-system")),
})] : [];

export const routeTree = rootRoute.addChildren([homeRoute, libraryRoute, categoryRoute, unitRoute, ...sectionRoutes, settingsRoute, ...designRoutes]);

function NotFound() {
  return (
    <div className="py-16 text-center">
      <Button asChild><Link to="/">Volver al inicio</Link></Button>
    </div>
  );
}
