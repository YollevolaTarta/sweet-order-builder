// Kit «Yo Llevo la Tarta en Casa» (M54): el cliente elige las tartas de cada kit.
//
// Solo ayuda a la interfaz a montar la elección y a enviarla. NUNCA decide nada: el servidor
// (crear_pedido_web) comprueba que cada kit tiene exactamente tartas_por_kit recetas del kit de la
// campaña, rechaza cualquier receta con mousse y fija el precio, el envío, la fecha y el cupo.
//
// Un kit es la lista de receta_id de sus tartas, con repetición, ordenada como las tartas de la campaña.

export type Kit = number[];

/** Máximo técnico de kits en la página (el real lo pone el cupo que devuelve el servidor). */
export const MAX_KITS = 30;

export function contar(kit: Kit, recetaId: number): number {
  return kit.filter((id) => id === recetaId).length;
}

/** Ordena las tartas del kit como la lista de la campaña (las que no están en la lista, al final). */
function ordenar(kit: Kit, orden: number[]): Kit {
  const pos = (id: number) => {
    const i = orden.indexOf(id);
    return i < 0 ? orden.length : i;
  };
  return [...kit].sort((a, b) => pos(a) - pos(b));
}

/** Añade una tarta de esa receta. Si el kit ya está completo o la receta no es del kit, no cambia. */
export function sumar(kit: Kit, recetaId: number, tartasPorKit: number, orden: number[]): Kit {
  if (!(kit.length < tartasPorKit) || !orden.includes(recetaId)) return kit;
  return ordenar([...kit, recetaId], orden);
}

/** Quita una tarta de esa receta (si la hay). */
export function quitar(kit: Kit, recetaId: number): Kit {
  const i = kit.lastIndexOf(recetaId);
  return i < 0 ? kit : [...kit.slice(0, i), ...kit.slice(i + 1)];
}

export function completo(kit: Kit, tartasPorKit: number): boolean {
  return tartasPorKit > 0 && kit.length === tartasPorKit;
}

export function todosCompletos(kits: Kit[], tartasPorKit: number): boolean {
  return kits.length >= 1 && kits.every((k) => completo(k, tartasPorKit));
}

/**
 * Reconstruye los kits guardados en el navegador (T-024). Lo guardado no es fiable:
 * se quitan las recetas que ya no están en la campaña, lo que sobre de cada kit y los kits de más.
 * Sin elección guardada (datos de antes de la M54, solo con cantidad): tantos kits vacíos como cantidad.
 * Siempre queda al menos un kit.
 */
export function restaurarKits(
  guardadas: unknown,
  cantidad: number | null,
  orden: number[],
  tartasPorKit: number,
  maxKits: number,
): Kit[] {
  const max = Math.max(1, Math.min(maxKits, MAX_KITS));
  if (Array.isArray(guardadas) && guardadas.length > 0) {
    const kits = guardadas
      .slice(0, max)
      .map((k) =>
        Array.isArray(k)
          ? ordenar(k.filter((id): id is number => typeof id === "number" && orden.includes(id)), orden).slice(0, tartasPorKit)
          : [],
      );
    return kits.length ? kits : [[]];
  }
  const n = cantidad && cantidad > 0 ? Math.min(cantidad, max) : 1;
  return Array.from({ length: n }, () => []);
}

/** Item de campaña para crear_pedido_web: cantidad de kits y la elección de cada uno. */
export function itemCampana(codigo: string, kits: Kit[]): Record<string, unknown> {
  return { tipo: "campana", campana: codigo, cantidad: kits.length, selecciones: kits.map((k) => [...k]) };
}
