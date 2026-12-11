// A3 · Textos provisionales del motor (sin decisiones creativas: los definitivos los da Comunicación).

import type { FormatoId } from "@/lib/catalogo";
import type { ModoItem } from "@/lib/motor/reglas";

export const FORMATO_NOMBRE: Record<FormatoId, string> = {
  abierta: "Tarta abierta",
  lata: "Tarta en lata",
  shake: "Cake Shake",
  vaso: "Kit en vaso",
};

/** A10.2 · Nombre de cada formato en su tarjeta de «Elige el formato» (textos-configurador §3.2). */
export const FORMATO_TARJETA: Record<FormatoId, string> = { ...FORMATO_NOMBRE, lata: "En lata" };

export const MODO_NOMBRE: Record<ModoItem, string> = {
  personalizada: "Crea tu tarta",
  receta: "Nuestras recetas",
  pack: "Packs",
};

export const CATEGORIA_NOMBRE: Record<string, string> = {
  crema: "Cremas",
  mermelada: "Mermeladas",
  frutos_secos: "Cremas de frutos de cáscara",
  mousse: "Mousses",
};
