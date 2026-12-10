// A10 · Cálculo puro del montaje por capas (Comunicación, T-006 §3). Lo usa Recipiente.tsx; probado en montaje.test.ts.
//
// Capas de abajo arriba: crumble · crema · toppings (vaso, lata y abierta) o crema · toppings · líquido (shake).
// Cada capa ocupa la fracción de la zona de relleno que le toca según cuántos toppings lleve, y su imagen va
// de su borde superior (con el borde ondulado) al fondo del recipiente.

import type { FormatoId } from "@/lib/catalogo";
import { BORDE_CAPA, RECIPIENTES } from "@/lib/recipientes-datos";

export type CapaMontaje =
  | { tipo: "crumble"; clave: string; fraccion: number; y: number; alto: number }
  | { tipo: "ingrediente"; clave: string; id: number; fraccion: number; y: number; alto: number }
  | { tipo: "liquido"; clave: string; liquido: string; fraccion: number; y: number; alto: number };

export function montaje(
  formato: FormatoId,
  sel: {
    cremaId: number | null;
    toppingIds: number[];
    liquido: string | null;
    conCrumble: boolean;
  },
) {
  const d = RECIPIENTES[formato];
  const zona = d.base - d.tope;
  type Sin =
    | { tipo: "crumble"; clave: string; fraccion: number }
    | { tipo: "ingrediente"; clave: string; id: number; fraccion: number }
    | { tipo: "liquido"; clave: string; liquido: string; fraccion: number };
  const capas: Sin[] = [];
  if (formato === "shake") {
    const [fc, f1, f2, fl] = d.huecos[2];
    if (sel.cremaId)
      capas.push({ tipo: "ingrediente", clave: `c${sel.cremaId}`, id: sel.cremaId, fraccion: fc! });
    sel.toppingIds
      .slice(0, 2)
      .forEach((t, i) =>
        capas.push({
          tipo: "ingrediente",
          clave: `t${i}${t}`,
          id: t,
          fraccion: (i === 0 ? f1 : f2)!,
        }),
      );
    if (sel.liquido)
      capas.push({
        tipo: "liquido",
        clave: `l${sel.liquido}`,
        liquido: sel.liquido,
        fraccion: fl!,
      });
  } else if (sel.conCrumble) {
    const n = (sel.cremaId ? Math.min(sel.toppingIds.length, formato === "vaso" ? 1 : 2) : 0) as
      0 | 1 | 2;
    const h = d.huecos[n];
    capas.push({ tipo: "crumble", clave: "crumble", fraccion: h[0]! });
    if (sel.cremaId) {
      capas.push({
        tipo: "ingrediente",
        clave: `c${sel.cremaId}`,
        id: sel.cremaId,
        fraccion: h[1]!,
      });
      sel.toppingIds
        .slice(0, n)
        .forEach((t, i) =>
          capas.push({ tipo: "ingrediente", clave: `t${i}${t}`, id: t, fraccion: h[2 + i]! }),
        );
    }
  }
  const ancho = d.caja.x1 - d.caja.x0;
  const borde = (BORDE_CAPA * ancho) / 1024;
  let abajo = d.base;
  const pos = capas.map((c) => {
    const arriba = abajo - c.fraccion * zona;
    abajo = arriba;
    return { ...c, y: arriba - borde, alto: d.caja.y1 - (arriba - borde) } as CapaMontaje;
  });
  return { datos: d, capas: pos, ancho, borde };
}
