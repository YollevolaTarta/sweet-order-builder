// A4 · Ciclo de venta del kit que se vende ahora (M61 `ciclo_kit_actual()`) y estado de la página /kit.
// El servidor decide: abierto, lleno, próximo o ninguno. La página solo lo enseña.

import { supabaseYLLT } from "@/lib/supabase-yllt";
import type { ReglasVia } from "@/lib/motor/reglas";

export type Ciclo = {
  codigo: string;
  nombre: string;
  fecha_envio: string; // YYYY-MM-DD
  venta_desde: string | null;
  venta_hasta: string;
  plazo_cancelacion: string;
  cupo: number;
  disponibles: number;
  envio: number;
  abierto: boolean;
  se_puede_comprar: boolean;
};

export type EstadoKit = "abierto" | "agotado" | "proximo" | "no_disponible";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const texto = (v: unknown) => (typeof v === "string" && v ? v : null);
const numero = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** Respuesta de ciclo_kit_actual validada; null si no hay ciclo o no es válida. */
export function leerCiclo(raw: unknown): Ciclo | null {
  const d = raw as Raw;
  if (!d || typeof d !== "object" || d.ok !== true) return null;
  const codigo = texto(d.codigo);
  const fecha = texto(d.fecha_envio);
  const hasta = texto(d.venta_hasta);
  const plazo = texto(d.plazo_cancelacion);
  const cupo = numero(d.cupo);
  const disp = numero(d.disponibles);
  const envio = numero(d.envio);
  if (
    !codigo ||
    !fecha ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    !hasta ||
    !plazo ||
    cupo === null ||
    disp === null ||
    envio === null
  )
    return null;
  return {
    codigo,
    nombre: texto(d.nombre) ?? codigo,
    fecha_envio: fecha,
    venta_desde: texto(d.venta_desde),
    venta_hasta: hasta,
    plazo_cancelacion: plazo,
    cupo,
    disponibles: Math.max(0, disp),
    envio,
    abierto: d.abierto === true,
    se_puede_comprar: d.se_puede_comprar === true,
  };
}

export async function cargarCiclo(): Promise<{ ok: true; ciclo: Ciclo | null } | { ok: false }> {
  try {
    const { data, error } = await supabaseYLLT.rpc("ciclo_kit_actual");
    if (error || !data) return { ok: false };
    if ((data as Raw).ok === false) return { ok: true, ciclo: null }; // sin_ciclo
    const ciclo = leerCiclo(data);
    return ciclo ? { ok: true, ciclo } : { ok: false };
  } catch {
    return { ok: false };
  }
}

/** Estado de la página: lo que dice el servidor del ciclo y si la oferta del kit tiene algo que vender. */
export function estadoKit(ciclo: Ciclo | null, reglas: ReglasVia | null): EstadoKit {
  const hayOferta = !!reglas?.kit && (reglas.kit.prediseñado || reglas.kit.personalizado);
  if (!ciclo || !hayOferta) return "no_disponible";
  if (!ciclo.abierto) return "proximo";
  return ciclo.se_puede_comprar && ciclo.disponibles > 0 ? "abierto" : "agotado";
}
