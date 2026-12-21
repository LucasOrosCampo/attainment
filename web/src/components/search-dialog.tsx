import { useState, type RefObject, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Search, X } from "lucide-react";
import { destinations } from "@/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
}

export function SearchDialog({ dialog }: { dialog: RefObject<HTMLDialogElement | null> }) {
  const [query, setQuery] = useState("");
  const term = normalize(query.trim());
  const matches = destinations.filter(item => normalize(item.label).includes(term));

  function handleKeys(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.currentTarget.close();
      return;
    }
    const links = Array.from(event.currentTarget.querySelectorAll("a"));
    if (!links.length) return;
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      links[0].click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const current = links.findIndex(link => link === event.target);
    if (current === 0 && event.key === "ArrowUp") {
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    const next = event.key === "ArrowDown" ? current + 1 : current - 1;
    links[next < 0 ? links.length - 1 : next % links.length].focus();
  }

  return (
    <dialog ref={dialog} aria-label="Buscar secciones" onKeyDown={handleKeys}
      onClose={() => setQuery("")}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      className="m-auto w-[min(32rem,92vw)] rounded-xl bg-card text-foreground shadow-xl backdrop:bg-black/40">
      <div className="flex items-center gap-2 border-b p-3">
        <Search aria-hidden="true" className="ml-2 size-5 text-muted-foreground" />
        <Input type="search" aria-label="Buscar secciones" placeholder="Buscar secciones"
          className="min-w-0 flex-1 border-0 px-1 focus-visible:outline-none"
          value={query} onChange={event => setQuery(event.target.value)} />
        <Button size="compact" variant="ghost" aria-label="Cerrar búsqueda" onClick={() => dialog.current?.close()}>
          <X />
        </Button>
      </div>
      <div className="max-h-[55dvh] overflow-y-auto p-3">
        {matches.map(({ label, icon: Icon, path }) => (
          <Link key={path} to={path} onClick={() => dialog.current?.close()}
            className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-muted focus:bg-accent">
            <Icon size={19} aria-hidden="true" />
            {label}
            <ArrowRight className="ml-auto size-4 text-muted-foreground" aria-hidden="true" />
          </Link>
        ))}
        {!matches.length && <p role="status" className="p-4 text-muted-foreground">No se encontraron secciones.</p>}
      </div>
    </dialog>
  );
}
