import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePreferences } from "@/preferences";

const key = ["ai", "local-settings"];

export function useLocalAiSettings() {
  const client = useRouter().options.context.ai;
  return useQuery({ queryKey: key, queryFn: ({ signal }) => client.settings(signal), retry: false });
}

export function OpenAiSetupPrompt() {
  const { data } = useLocalAiSettings();
  if (!data || data.configured) return null;
  return <Card className="mb-6 flex flex-wrap items-center justify-between gap-4">
    <div>
      <h2 className="font-semibold">Configura OpenAI para generar material</h2>
      <p className="text-sm text-muted-foreground">Usa tu clave de la API para crear tarjetas y exámenes a partir de tus PDF.</p>
    </div>
    <Button asChild><Link to="/ajustes" hash="openai">Configurar OpenAI</Link></Button>
  </Card>;
}

export function OpenAiSettings() {
  const client = useRouter().options.context.ai;
  const cache = useQueryClient();
  const status = useLocalAiSettings();
  const { setPreferredModel } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  if (status.isPending || status.data === null) return null;
  if (status.isError || !status.data) {
    return <Button variant="outline" type="button" onClick={() => void status.refetch()}>Reintentar configuración de OpenAI</Button>;
  }
  const { configured, persistent, managed, storageError } = status.data;

  async function change(secret: string | null) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const updated = await client.changeKey(secret);
      cache.setQueryData(key, updated);
      await cache.invalidateQueries({ queryKey: ["ai", "models"] });
      const models = cache.getQueryData<Awaited<ReturnType<typeof client.list>>>(["ai", "models"]);
      const available = models?.find(model => model.provider === "openai");
      if (secret && available) setPreferredModel("openai/" + available.model);
      setMessage(secret ? "Clave guardada. Ya puedes generar material con OpenAI." : "Clave eliminada.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo cambiar la clave.");
    } finally {
      setBusy(false);
    }
  }

  return <section id="openai" className="space-y-3 scroll-mt-4 border-t pt-6">
    <h2 className="text-lg font-semibold">OpenAI</h2>
    <p className="text-sm text-muted-foreground">
      Necesitas una clave y saldo en la API de OpenAI.{" "}
      <a className="text-primary underline" href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer">Crear clave</a>
      {" · "}
      <a className="text-primary underline" href="https://platform.openai.com/settings/organization/billing/overview"
        target="_blank" rel="noreferrer">Facturación de la API</a>
    </p>
    {storageError && <p role="alert">Windows no pudo abrir la clave guardada. Pega una nueva para continuar.</p>}
    {managed ? <p>La clave se administra desde la configuración del servidor.</p> :
      <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        const value = new FormData(form).get("key");
        if (typeof value !== "string") return;
        form.reset();
        void change(value.trim());
      }}>
        <label className="block text-sm font-medium">
          Clave de la API
          <Input name="key" type="password" placeholder={configured ? "Pega una clave para sustituir la actual" : "sk-…"}
            autoComplete="off" spellCheck={false} required maxLength={520} disabled={busy} className="mt-1" />
        </label>
        <p className="text-sm text-muted-foreground">{persistent
          ? "Windows protege la clave para tu cuenta. Attainment no vuelve a mostrarla."
          : "La clave se conserva hasta que cierres Attainment."}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar y usar OpenAI"}</Button>
          {(configured || storageError) && <Button type="button" variant="outline" disabled={busy}
            onClick={() => void change(null)}>Quitar clave</Button>}
        </div>
      </form>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </section>;
}
