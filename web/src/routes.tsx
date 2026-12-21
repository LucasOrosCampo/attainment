import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, createRoute, Link } from "@tanstack/react-router";
import { Telescope } from "lucide-react";
import { Button } from "@/components/ui/button";

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  notFoundComponent: NotFound,
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Home,
});

export const routeTree = rootRoute.addChildren([homeRoute]);

function Home() {
  return (
    <main className="flex min-h-dvh items-center justify-center gap-3 p-6">
      <Telescope aria-hidden="true" className="size-10 text-primary sm:size-14" strokeWidth={1.6} />
      <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Attainment</h1>
    </main>
  );
}

function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Página no encontrada</h1>
      <Button asChild>
        <Link to="/">Volver al inicio</Link>
      </Button>
    </main>
  );
}
