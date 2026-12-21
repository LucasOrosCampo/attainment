import { useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { SectionIcon } from "@/components/section-icon";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sections } from "@/navigation";
import { usePreferences } from "@/preferences";

const palette = [
  ["Principal", "primary"],
  ["Acento", "accent"],
  ["Texto", "foreground"],
  ["Secundario", "muted-foreground"],
  ["Borde", "border"],
  ["Fondo", "background"],
  ["Superficie", "card"],
  ["Error", "destructive"],
] as const;

export default function DesignSystem() {
  const { dark } = usePreferences();
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [attempted, setAttempted] = useState(false);
  const invalid = attempted && !name.trim();

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="md:col-span-2">
        <h2 className="mb-4 text-lg font-semibold">Color · {dark ? "Oscuro" : "Claro"}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {palette.map(([label, variable]) => (
            <div key={variable}>
              <div className="mb-2 h-16 rounded-md border" style={{ backgroundColor: "var(--" + variable + ")" }} />
              <p className="text-sm font-medium">{label}</p>
              <code className="mt-1 block text-xs tracking-tighter text-muted-foreground [overflow-wrap:anywhere]">--{variable}</code>
            </div>
          ))}
        </div>
      </Card>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Tipografía</h2>
        <div>
          <p className="font-serif text-[2.5rem] font-medium leading-tight tracking-tight">Tu biblioteca</p>
          <p className="text-sm text-muted-foreground">Newsreader · Destacados</p>
        </div>
        <div>
          <p className="text-3xl font-semibold tracking-tight">Plan de estudio</p>
          <p className="mt-1 text-sm text-muted-foreground">DM Sans · Títulos</p>
        </div>
        <p>Organiza tus sesiones y repasa conceptos.</p>
      </Card>
      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">Botones</h2>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setSelected("Principal")}><Plus /> Crear</Button>
          <Button variant="outline" onClick={() => setSelected("Contorno")}>Cancelar</Button>
          <Button variant="ghost" onClick={() => setSelected("Discreto")}>Omitir</Button>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variant="danger" onClick={() => setSelected("Destructivo")}><Trash2 /> Eliminar</Button>
          <Button disabled>Desactivado</Button>
          <Button size="icon" aria-label="Buscar" variant="outline" onClick={() => setSelected("Icono")}><Search /></Button>
        </div>
        <div className="flex items-center gap-3 rounded-md bg-teal-950 p-3 text-sm text-white">
          <Button variant="inverse" onClick={() => setSelected("Inverso")}>Abrir</Button>
          <span role="status">{selected ? "Variante · " + selected : "Sobre fondo oscuro"}</span>
        </div>
      </Card>
      <Card>
        <h2 className="mb-4 text-lg font-semibold">Campos de texto</h2>
        <label className="block text-sm font-medium">
          Nombre
          <Input className="mt-2" placeholder="Ej. Anatomía" value={name}
            onChange={event => setName(event.target.value)} onBlur={() => setAttempted(true)}
            aria-invalid={invalid} aria-describedby="hint" />
        </label>
        <p id="hint" className={invalid ? "mt-2 text-sm text-destructive" : "mt-2 text-sm text-muted-foreground"}>
          {invalid ? "Escribe un nombre." : "Campo obligatorio"}
        </p>
        <Input disabled className="mt-4" aria-label="Campo desactivado" placeholder="Desactivado" />
      </Card>
      <Card>
        <h2 className="mb-4 text-lg font-semibold">Iconos de sección</h2>
        <div className="flex flex-wrap gap-3">
          {sections.map(section => (
            <div key={section.path} title={section.label}>
              <SectionIcon section={section} />
              <span className="sr-only">{section.label}</span>
            </div>
          ))}
        </div>
        <h2 className="mt-5 mb-3 text-lg font-semibold">Selección</h2>
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3 text-sm font-medium has-checked:border-primary has-checked:bg-accent has-checked:text-primary">
          <input type="checkbox" className="size-5 accent-primary" defaultChecked />
          Marcar como completado
        </label>
      </Card>
    </div>
  );
}
