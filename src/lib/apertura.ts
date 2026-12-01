// T-030 (B4): mientras la tienda no ha abierto, la carta y el configurador de tienda no se muestran y
// la web lleva a /web/diciembre (kit con envío). La fecha la fija Dirección en tiendas.fecha_apertura
// (M59). Sin fecha, o si no se puede leer, la tienda se trata como cerrada (lo seguro).
// Esto es solo la interfaz: el servidor ya no ofrece ni acepta recogidas antes de esa fecha (M59).
import { supabaseYLLT } from "@/lib/supabase-yllt";

/** Fecha de hoy en Madrid, «AAAA-MM-DD». */
export function fechaMadrid(ahora: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

/** Abierta si hay fecha de apertura válida y hoy (Madrid) es ese día o posterior. */
export function tiendaAbierta(fechaApertura: unknown, ahora: Date = new Date()): boolean {
  if (typeof fechaApertura !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(fechaApertura)) return false;
  return fechaMadrid(ahora) >= fechaApertura;
}

type Lector = (storeId: string) => Promise<{ data: unknown; error: unknown }>;

const leerFechaApertura: Lector = async (storeId) => {
  const { data, error } = await supabaseYLLT.from("tiendas").select("fecha_apertura").eq("id", storeId).limit(1);
  return { data, error };
};

/** Interpreta la respuesta de la lectura: cualquier error o forma inesperada = cerrada. */
export function abiertaSegunRespuesta(r: { data: unknown; error: unknown }, ahora: Date = new Date()): boolean {
  if (r.error || !Array.isArray(r.data) || r.data.length !== 1) return false;
  const fila = r.data[0] as { fecha_apertura?: unknown } | null;
  return tiendaAbierta(fila?.fecha_apertura, ahora);
}

const cache = new Map<string, Promise<boolean>>();

/** Una lectura por tienda y carga de página; si falla, no se guarda y se reintenta la próxima vez. */
export function consultarTiendaAbierta(storeId: string, lector: Lector = leerFechaApertura): Promise<boolean> {
  const previa = cache.get(storeId);
  if (previa) return previa;
  const p = lector(storeId)
    .then((r) => {
      if (r.error) cache.delete(storeId);
      return abiertaSegunRespuesta(r);
    })
    .catch(() => {
      cache.delete(storeId);
      return false;
    });
  cache.set(storeId, p);
  return p;
}

/** Solo para pruebas. */
export function _vaciarCacheApertura() {
  cache.clear();
}
