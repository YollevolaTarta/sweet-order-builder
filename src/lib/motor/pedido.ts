// A3 · Del estado del motor a la petición del servidor, y resumen de la cesta para la pantalla.
//
// El navegador nunca envía precios: solo identificadores y la vía. crear_pedido_web (A2) recalcula todo.
// El kiosko NO pasa por aquí para confirmar: su confirmación y cobro son los de la línea C
// (crear_pedido_tienda, TPV o efectivo). crear_pedido_web rechaza la vía kiosko.

import type { Catalogo, Via } from "@/lib/catalogo";
import { FORMATO_NOMBRE } from "@/lib/motor/textos";
import {
  precioKit,
  precioPack,
  precioPersonalizada,
  precioReceta,
  type ReglasVia,
} from "@/lib/motor/reglas";
import type { EstadoMotor, ItemMotor, KitCesta } from "@/lib/motor/estado";

export type ViaServidor = Exclude<Via, "kiosko">;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

export function itemServidor(i: ItemMotor): Record<string, unknown> {
  const base: Raw =
    i.tipo === "personalizada"
      ? {
          tipo: "personalizada",
          formato: i.formato,
          crema_id: i.cremaId,
          topping_ids: [...i.toppingIds],
        }
      : i.tipo === "receta"
        ? { tipo: "receta", formato: i.formato, receta_id: i.recetaId }
        : { tipo: "pack", formato: i.formato, pack_id: i.packId };
  if (i.formato === "shake") {
    base.liquido = i.liquido;
    base.extra_matcha = i.extraMatcha;
  }
  // A6 (M63): solo la tarta abierta lleva la foto; el resto de peticiones no cambian.
  if (i.formato === "abierta") base.foto = i.foto === true;
  return base;
}

export const kitServidor = (k: KitCesta) =>
  k.tipo === "prediseñado"
    ? { pack_id: k.packId }
    : { tartas: k.tartas.map((t) => ({ crema_id: t.cremaId, topping_id: t.toppingId })) };

export type DatosConfirmacion = {
  tienda: string;
  /** Kit: código del ciclo (ciclo_kit_actual) y fecha de envío que ha visto el cliente. */
  ciclo?: string;
  fechaEnvioEsperada?: string;
  /** Recogida: franja elegida. */
  franja?: string;
  cliente?: Record<string, string>;
  aceptaCondiciones?: boolean;
  condicionesVersion?: string;
  aceptaComercial?: boolean;
  totalEsperado?: number;
};

/** p_datos para crear_pedido_web. Null en el kiosko (línea C) o si la cesta está vacía. */
export function datosPedido(
  e: EstadoMotor,
  reglas: ReglasVia,
  d: DatosConfirmacion,
): Record<string, unknown> | null {
  if (reglas.confirmacion !== "servidor") return null;
  const via = reglas.via as ViaServidor;
  let items: Record<string, unknown>[];
  if (via === "kit") {
    if (!e.kits.length || !d.ciclo) return null;
    items = [{ tipo: "kit", ciclo: d.ciclo, kits: e.kits.map(kitServidor) }];
  } else {
    if (!e.cesta.length) return null;
    items = e.cesta.map(itemServidor);
  }
  const p: Raw = { store_id: d.tienda, via, items };
  if (via === "kit" && d.fechaEnvioEsperada) p.fecha_envio_esperada = d.fechaEnvioEsperada;
  if (via === "recogida" && d.franja) p.franja = d.franja;
  if (d.cliente) p.cliente = d.cliente;
  if (d.aceptaCondiciones !== undefined) p.acepta_condiciones = d.aceptaCondiciones;
  if (d.condicionesVersion) p.condiciones_version = d.condicionesVersion;
  if (d.aceptaComercial !== undefined) p.acepta_comercial = d.aceptaComercial;
  if (d.totalEsperado !== undefined) p.total_esperado = d.totalEsperado;
  return p;
}

// ---------- Resumen de la cesta (solo para mostrar) ----------

export type LineaResumen = {
  uid: string;
  titulo: string;
  detalle: string[];
  precio: number | null;
  unidades: number;
};

const nombreIng = (cat: Catalogo, id: number | null) =>
  cat.ingredientes.find((i) => i.id === id)?.nombre ?? "—";
/** Texto de la tablet: «Decoración: Sí / No» (solo tarta abierta). */
const fotoTexto = (i: ItemMotor) =>
  i.formato === "abierta" ? [`Decoración: ${i.foto ? "Sí" : "No"}`] : [];
const liquidoTexto = (i: ItemMotor) =>
  i.formato === "shake" && i.liquido
    ? `${i.extraMatcha ? "Matcha con " : "Con "}${i.liquido === "leche" ? "leche" : "bebida vegetal"}`
    : null;

export function resumenItem(i: ItemMotor, cat: Catalogo): LineaResumen {
  const formato = FORMATO_NOMBRE[i.formato];
  const liq = liquidoTexto(i);
  if (i.tipo === "personalizada")
    return {
      uid: i.uid,
      titulo: `${formato} · Crea tu tarta`,
      detalle: [
        nombreIng(cat, i.cremaId),
        ...i.toppingIds.map((t) => nombreIng(cat, t)),
        ...(liq ? [liq] : []),
        ...fotoTexto(i),
      ],
      precio: precioPersonalizada(i, cat),
      unidades: 1,
    };
  if (i.tipo === "receta")
    return {
      uid: i.uid,
      titulo: `${formato} · ${cat.recetas.find((r) => r.id === i.recetaId)?.nombre ?? "—"}`,
      detalle: [...(liq ? [liq] : []), ...fotoTexto(i)],
      precio: precioReceta(i.recetaId, i.formato, cat),
      unidades: 1,
    };
  const p = cat.packs.find((x) => x.id === i.packId);
  return {
    uid: i.uid,
    titulo: `${formato} · ${p?.nombre ?? "—"} · ${p?.tamano ?? "?"} uds`,
    detalle: [...(p?.recetas.map((r) => r.nombre) ?? []), ...(liq ? [liq] : []), ...fotoTexto(i)],
    precio: precioPack(i.packId, i.formato, cat),
    unidades: p?.tamano ?? 1,
  };
}

/** Tartas repetidas agrupadas: «2 × Basque + Calabaza» (como el email del kit, DEC-014). */
export function agruparTartas(nombres: string[]): string[] {
  const n = new Map<string, number>();
  nombres.forEach((x) => n.set(x, (n.get(x) ?? 0) + 1));
  return [...n].map(([x, k]) => (k > 1 ? `${k} × ${x}` : x));
}

export function resumenKit(k: KitCesta, cat: Catalogo, n: number): LineaResumen {
  if (k.tipo === "prediseñado") {
    const p = cat.packs.find((x) => x.id === k.packId);
    return {
      uid: k.uid,
      titulo: `Kit ${n} · ${p?.nombre ?? "—"}`,
      detalle: p?.recetas.map((r) => r.nombre) ?? [],
      precio: precioKit(k, cat),
      unidades: 4,
    };
  }
  return {
    uid: k.uid,
    titulo: `Kit ${n} · Personalizado`,
    detalle: agruparTartas(
      k.tartas.map((t) => `${nombreIng(cat, t.cremaId)} + ${nombreIng(cat, t.toppingId)}`),
    ),
    precio: precioKit(k, cat),
    unidades: 4,
  };
}

export function resumenCesta(e: EstadoMotor, reglas: ReglasVia, cat: Catalogo) {
  const lineas =
    reglas.via === "kit"
      ? e.kits.map((k, i) => resumenKit(k, cat, i + 1))
      : e.cesta.map((i) => resumenItem(i, cat));
  const sinPrecio = lineas.some((l) => l.precio === null);
  const suma = lineas.reduce((s, l) => s + (l.precio ?? 0), 0);
  const subtotal = sinPrecio ? null : Math.round(suma * 100) / 100;
  return { lineas, subtotal, unidades: lineas.reduce((s, l) => s + l.unidades, 0) };
}
