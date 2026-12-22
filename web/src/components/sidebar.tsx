import { Link } from "@tanstack/react-router";
import { PanelLeftClose, PanelLeftOpen, Telescope, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { library, navigation } from "@/navigation";
import { usePreferences } from "@/preferences";

export function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link to="/" activeOptions={{ exact: true }} onClick={onNavigate} className="flex items-center gap-2.5 rounded-md text-xl font-bold tracking-tight">
      <span className="grid size-9 place-items-center rounded-[11px] bg-primary text-primary-foreground">
        <Telescope size={23} strokeWidth={1.9} aria-hidden="true" />
      </span>
      Attainment
    </Link>
  );
}

export function Sidebar({ close }: { close?: () => void }) {
  const { collapsed, setCollapsed } = usePreferences();
  const compact = collapsed && !close;
  const toggleLabel = compact ? "Ampliar barra lateral" : "Contraer barra lateral";

  return (
    <div className={cn("flex h-full flex-col overflow-y-auto bg-card py-6", compact ? "px-3" : "px-4")}>
      <div className={cn("flex items-center justify-between", compact ? "justify-center" : "pl-2")}>
        {!compact && <Brand onNavigate={close} />}
        {close ? (
          <Button size="icon" variant="ghost" aria-label="Cerrar menú" onClick={close}><X /></Button>
        ) : (
          <Button size="compact" variant="ghost" onClick={() => setCollapsed(!collapsed)}
            aria-label={toggleLabel} title={toggleLabel} aria-expanded={!compact}>
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        )}
      </div>
      <nav aria-label="Navegación principal" className="mt-9 flex flex-1 flex-col gap-7">
        {navigation.map(({ title, items, showTitle, footer }) => (
          <div key={title} className={cn("space-y-1", footer && "mt-auto border-t pt-4")}>
            {showTitle && (compact ? <hr className="mb-5" /> : (
              <h2 className="mb-3 pl-3 text-xs font-semibold tracking-widest text-muted-foreground uppercase">{title}</h2>
            ))}
            {items.map(({ path, label, icon: Icon }) => (
              <Link key={path} to={path} onClick={close} activeOptions={{ exact: path !== library.path }}
                aria-label={label} title={compact ? label : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md px-3 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                  "aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-primary",
                  compact && "justify-center px-0",
                )}>
                <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                {!compact && label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
    </div>
  );
}
