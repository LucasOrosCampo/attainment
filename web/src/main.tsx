import { httpDocuments } from "@/lib/documents";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { httpCards } from "@/lib/cards";
import { httpAi } from "@/lib/ai";
import { httpCategories } from "@/lib/categories";
import { httpUnits } from "@/lib/units";
import { routeTree } from "@/routes";
import "./index.css";

const queryClient = new QueryClient();
const router = createRouter({
  routeTree,
  context: { queryClient, categories: httpCategories, units: httpUnits, documents: httpDocuments, ai: httpAi, cards: httpCards },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
