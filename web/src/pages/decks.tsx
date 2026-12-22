import { indexDto } from "@attainment/contracts/exams";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { deckDto } from "@attainment/contracts/cards";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { request } from "@/lib/study";
import { unitPath } from "@/navigation";

export default function Decks() {
  const quizzes = useLocation({ select: location => location.pathname.replace(/\/$/, "") === "/examenes" });
  const resource = quizzes ? "exams" : "cards";
  const query = useQuery({
    queryKey: ["practice", resource], refetchInterval: 60000,
    queryFn: async ({ signal }) => {
      const rows = await request("/api/" + resource, "GET", undefined, signal);
      return quizzes ? indexDto.array().parse(rows) : deckDto.array().parse(rows);
    },
  });
  return <div className="space-y-4">
    <h2 className="text-xl font-semibold">{quizzes ? "Exámenes por unidad" : "Mazos por unidad"}</h2>
    {query.isPending && <p role="status">Cargando…</p>}
    {query.isError && <Button onClick={() => query.refetch()}>Reintentar carga</Button>}
    {query.data?.length === 0 && <p>Abre una unidad de la <Link className="underline" to="/biblioteca">biblioteca</Link> para crear tu primer {quizzes ? "examen" : "mazo"}.</p>}
    {query.data?.map(deck => <Card key={deck.unitId} className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm text-muted-foreground">{deck.category}</p>
        <h3 className="font-semibold">{deck.title}</h3>
        <p>{"due" in deck && typeof deck.due === "number" && deck.due + (deck.due === 1 ? " pendiente · " : " pendientes · ")}{deck.total} {quizzes ?
          (deck.total === 1 ? "examen" : "exámenes") : (deck.total === 1 ? "tarjeta" : "tarjetas")}</p>
      </div>
      <Button asChild><Link to={unitPath} params={{ categoryId: deck.categoryId, unitId: deck.unitId }} hash={quizzes ? "examenes" : "tarjetas"}>{quizzes ? "Ver exámenes" : "Abrir mazo"}</Link></Button>
    </Card>)}
  </div>;
}
