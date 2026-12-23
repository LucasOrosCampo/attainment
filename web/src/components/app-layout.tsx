import { useEffect, useRef } from "react";
import { Outlet, useLocation, useMatches } from "@tanstack/react-router";
import { Menu, Moon, Search, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Brand, Sidebar } from "@/components/sidebar";
import { SearchDialog } from "@/components/search-dialog";
import { cn } from "@/lib/utils";
import { categoryPath, destinations, sections, unitPath } from "@/navigation";
import { usePreferences } from "@/preferences";

function Greeting() {
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 6 || hour >= 21 ? "Buenas noches" : hour < 13 ? "Buenos días" : "Buenas tardes";
  const date = now.toLocaleDateString("es-ES", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{greeting}</h1>
      <p className="mt-1.5 text-[0.9375rem] text-muted-foreground first-letter:uppercase">{date}</p>
    </div>
  );
}

export function AppLayout() {
  const { dark, setTheme, collapsed } = usePreferences();
  const menu = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const path = useMatches({
    select: matches => matches.some(match => match._notFound || match.status === "notFound")
      ? undefined
      : matches.at(-1)?.routeId,
  });
  const study = path === categoryPath || path === unitPath;
  const pathname = useLocation({ select: location => location.pathname });
  const previousPath = useRef(pathname);
  const title = destinations.find(item => item.path === path)?.label ??
    sections.find(item => item.path === path)?.label ?? "Página no encontrada";
  const themeLabel = dark ? "Activar modo claro" : "Activar modo oscuro";

  useEffect(() => {
    if (!study) document.title = title + " · Attainment";
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    menu.current?.close();
    search.current?.close();
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname, study, title]);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    function closeMenu() {
      if (wide.matches) menu.current?.close();
    }
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (document.querySelector("main dialog[open]")) return;
        menu.current?.close();
        search.current?.showModal();
        search.current?.querySelector("input")?.focus();
      }
    }
    wide.addEventListener("change", closeMenu);
    window.addEventListener("keydown", shortcut);
    return () => {
      wide.removeEventListener("change", closeMenu);
      window.removeEventListener("keydown", shortcut);
    };
  }, []);

  return (
    <div className="flex min-h-dvh">
      <a href="#contenido" className="sr-only z-10 rounded-md bg-card focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:p-3">
        Saltar al contenido
      </a>
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 border-r lg:block", collapsed ? "w-20" : "w-64")}>
        <Sidebar />
      </aside>
      <dialog ref={menu} aria-label="Menú principal"
        className="m-0 h-dvh max-h-dvh w-72 max-w-[90vw] bg-card text-foreground backdrop:bg-black/40"
        onClick={event => { if (event.target === event.currentTarget) menu.current?.close(); }}>
        <Sidebar close={() => menu.current?.close()} />
      </dialog>
      <SearchDialog dialog={search} />
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1240px] px-5 pb-12 sm:px-9 lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-2 lg:px-11 lg:pt-11 xl:px-14">
          <header className="flex items-center justify-between gap-2 pt-4 pb-8 lg:col-start-2 lg:row-start-1 lg:z-10 lg:self-center lg:py-0">
            <div className="flex items-center gap-2 lg:hidden">
              <Button size="icon" variant="ghost" className="-ml-3" aria-label="Abrir menú"
                aria-haspopup="dialog" onClick={() => menu.current?.showModal()}><Menu /></Button>
              <Brand />
            </div>
            <div className="flex items-center gap-1 sm:gap-3">
              <Button variant="outline" aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"
                onClick={() => search.current?.showModal()} aria-label="Buscar secciones"
                className="size-11 border-transparent bg-transparent px-0 font-normal text-muted-foreground sm:w-60 sm:justify-start sm:border-border sm:bg-card sm:px-3">
                <Search aria-hidden="true" />
                <span className="hidden sm:inline">Buscar secciones</span>
                <kbd className="ml-auto hidden rounded-sm border bg-background px-1.5 py-0.5 font-sans text-xs sm:inline">Ctrl K</kbd>
              </Button>
              <Button size="icon" variant="outline" className="border-transparent bg-transparent sm:border-border sm:bg-card"
                aria-label={themeLabel} title={themeLabel} onClick={() => setTheme(dark ? "light" : "dark")}>
                {dark ? <Sun /> : <Moon />}
              </Button>
            </div>
          </header>
          <main ref={main} id="contenido" tabIndex={-1}
            className="scroll-mt-4 outline-none lg:col-span-full lg:row-start-1 lg:row-end-3 lg:grid lg:grid-cols-subgrid lg:grid-rows-subgrid">
            {study ? <Outlet /> : (
              <>
                <div className="lg:self-center">
                  {path === "/" ? <Greeting /> : <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>}
                </div>
                <div className="pt-6 lg:col-span-full lg:pt-8">
                  <Outlet />
                </div>
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
