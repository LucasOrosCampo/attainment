import { useQuery } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { unitPath } from "@/navigation";

export default function Decks() {
  const client = useRouter().options.context.cards;
  const query = useQuery({
    queryKey: ["practice", "cards"], refetchInterval: 60000,
    queryFn: ({ signal }) => client.decks(signal),
  });
  return <div className="space-y-4">
    <h2 className="text-xl font-semibold">Mazos por unidad</h2>
    {query.isPending && <p role="status">Cargando mazos…</p>}
    {query.isError && <Button onClick={() => query.refetch()}>Reintentar carga de mazos</Button>}
    {query.data?.length === 0 && <p>Abre una unidad de la <Link className="underline" to="/biblioteca">biblioteca</Link> para crear tu primer mazo.</p>}
    {query.data?.map(deck => <Card key={deck.unitId} className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm text-muted-foreground">{deck.category}</p>
        <h3 className="font-semibold">{deck.title}</h3>
        <p>{deck.due} pendientes · {deck.total} {deck.total === 1 ? "tarjeta" : "tarjetas"}</p>
      </div>
      <Button asChild><Link to={unitPath} params={{ categoryId: deck.categoryId, unitId: deck.unitId }} hash="tarjetas">Abrir mazo</Link></Button>
    </Card>)}
  </div>;
}
