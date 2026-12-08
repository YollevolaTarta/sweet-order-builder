// A3 · Textos provisionales del motor (sin decisiones creativas: los definitivos los da Comunicación).

import type { FormatoId } from "@/lib/catalogo";
import type { ModoItem } from "@/lib/motor/reglas";

export const FORMATO_NOMBRE: Record<FormatoId, string> = {
  abierta: "Tarta abierta",
  lata: "Tarta en lata",
  shake: "Cake shake",
  vaso: "Kit en vaso",
};

export const MODO_NOMBRE: Record<ModoItem, string> = {
  personalizada: "Crea tu tarta",
  receta: "Nuestras recetas",
  pack: "Packs",
};

export const CATEGORIA_NOMBRE: Record<string, string> = {
  crema: "Cremas",
  mermelada: "Mermeladas",
  frutos_secos: "Cremas de frutos secos",
  mousse: "Mousses",
};
