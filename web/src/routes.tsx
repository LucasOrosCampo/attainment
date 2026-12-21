import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRoute, lazyRouteComponent, Link } from "@tanstack/react-router";
import { AppLayout } from "@/components/app-layout";
import { Button } from "@/components/ui/button";
import type { CategoryClient } from "@/lib/categories";
import { design, home, library, settings, upcoming } from "@/navigation";
import { Home } from "@/pages/home";
import { SectionPage } from "@/pages/section";
import { Settings } from "@/pages/settings";
import { PreferencesProvider } from "@/preferences";

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient; categories: CategoryClient }>()({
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

const sectionRoutes = upcoming.map(section => createRoute({
  getParentRoute: () => rootRoute,
  path: section.path,
  component: () => <SectionPage section={section} />,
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

export const routeTree = rootRoute.addChildren([homeRoute, libraryRoute, ...sectionRoutes, settingsRoute, ...designRoutes]);

function NotFound() {
  return (
    <div className="py-16 text-center">
      <Button asChild><Link to="/">Volver al inicio</Link></Button>
    </div>
  );
}
