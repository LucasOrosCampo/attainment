import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { SectionIcon } from "@/components/section-icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { upcoming } from "@/navigation";

export function SectionPage({ section }: { section: typeof upcoming[number] }) {
  return (
    <Card className="flex min-h-80 flex-col items-center justify-center py-16 text-center">
      <SectionIcon section={section} className="size-14" />
      <p className="mt-5 text-xs font-semibold tracking-widest text-primary uppercase">Próximamente</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight">{section.heading}</h2>
      <p className="mt-2 max-w-sm text-muted-foreground">{section.description}</p>
      <Button asChild variant="outline" className="mt-6">
        <Link to="/"><ArrowLeft aria-hidden="true" /> Volver al inicio</Link>
      </Button>
    </Card>
  );
}
