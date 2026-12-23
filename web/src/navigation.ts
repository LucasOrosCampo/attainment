import {
  BookOpen, CalendarDays, ChartNoAxesColumn, ClipboardCheck, House, Layers,
  Palette, Settings2,
} from "lucide-react";

export const home = { path: "/", label: "Inicio", icon: House } as const;

export const library = {
  path: "/biblioteca", label: "Biblioteca", icon: BookOpen, tone: "teal",
} as const;

export const categoryPath = "/biblioteca/categorias/$categoryId";
export const unitPath = "/biblioteca/categorias/$categoryId/unidades/$unitId";

export const planner = {
  path: "/plan", label: "Plan de estudio", icon: CalendarDays, tone: "blue",
  summary: "Organiza tus sesiones",
  heading: "Prepara tu calendario",
  description: "Aquí podrás consultar las sesiones de estudio y las fechas de tus exámenes.",
} as const;

export const practice = [
  {
    path: "/tarjetas", label: "Tarjetas", icon: Layers, tone: "violet",
    summary: "Repasa conceptos",
    heading: "Repasa con tarjetas",
    description: "Las tarjetas de tus materiales aparecerán aquí para que puedas repasarlas.",
  },
  {
    path: "/examenes", label: "Exámenes", icon: ClipboardCheck, tone: "amber",
    summary: "Ponte a prueba",
    heading: "Evalúa lo que has aprendido",
    description: "Aquí encontrarás los exámenes de tus unidades de estudio.",
  },
  {
    path: "/progreso", label: "Progreso", icon: ChartNoAxesColumn, tone: "teal",
    summary: "Consulta tus resultados",
    heading: "Sigue tu evolución",
    description: "Cuando completes una sesión o un examen, podrás consultar aquí tu progreso.",
  },
] as const;

export const availablePractice = practice.filter(section => section.path !== "/progreso");

export const settings = { path: "/ajustes", label: "Ajustes", icon: Settings2 } as const;
export const design = { path: "/design-system", label: "Sistema de diseño", icon: Palette } as const;

export const upcoming = [planner, ...practice] as const;
export const sections = [library, ...upcoming] as const;
export type Section = typeof sections[number];

export const navigation = [
  { title: "Espacio", items: [home, library] },
  { title: "Aprendizaje", showTitle: true, items: availablePractice },
  { title: "Preferencias", footer: true, items: [...(import.meta.env.DEV ? [design] : []), settings] },
];

export const destinations = navigation.flatMap(group => [...group.items]);
