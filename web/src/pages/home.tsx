import { OpenAiSetupPrompt } from "@/components/openai-settings";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionIcon } from "@/components/section-icon";
import { availablePractice, library } from "@/navigation";

export function Home() {
  return (
    <div className="@container">
      <OpenAiSetupPrompt />
      <section className="library-banner flex flex-col items-start rounded-xl px-6 pt-6 pb-48 text-white @[650px]:min-h-72 @[650px]:py-6 @[650px]:justify-center @[650px]:px-10">
        <h2 className="font-serif text-[2.4rem] font-medium leading-tight tracking-tight @[650px]:text-5xl">
          Tu biblioteca
        </h2>
        <p className="mt-1 mb-5 max-w-78 text-[0.95rem] leading-relaxed text-teal-50 @[650px]:mb-7 @[650px]:text-base">
          Encuentra tus apuntes y materiales de estudio en un solo lugar.
        </p>
        <Button asChild variant="inverse">
          <Link to={library.path}>Abrir biblioteca <ArrowRight aria-hidden="true" /></Link>
        </Button>
      </section>
      <section className="mt-8 @[650px]:mt-10">
        <h2 className="mb-4 text-xl font-semibold tracking-tight">Accesos rápidos</h2>
        <div className="grid gap-3 @[540px]:grid-cols-2 @[850px]:grid-cols-4 @[850px]:gap-4">
          {availablePractice.map(section => (
            <Link key={section.path} to={section.path} className="group rounded-lg">
              <Card className="flex h-full items-center gap-4 p-4 transition-colors group-hover:border-primary @[540px]:grid @[540px]:grid-cols-[1fr_auto] @[540px]:p-5">
                <SectionIcon section={section} />
                <div className="min-w-0 flex-1 @[540px]:col-span-2 @[540px]:row-start-2">
                  <h3 className="text-[1.0625rem] font-semibold tracking-tight">{section.label}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{section.summary}</p>
                </div>
                <ArrowUpRight aria-hidden="true" className="size-5 text-muted-foreground group-hover:text-primary @[540px]:self-start" />
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
