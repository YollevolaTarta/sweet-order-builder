// A3 · Reglas de cada vía (DEC-021, matriz comercial). Funciones puras, sin pantalla ni red.
//
// El motor las usa para enseñar solo lo que se puede pedir. El servidor (crear_pedido_web, A2) las vuelve
// a comprobar siempre: estas reglas NUNCA autorizan nada, solo evitan ofrecer lo que se rechazaría.
// El precio que calculan es orientativo; el que vale es el del presupuesto del servidor.

import type { Catalogo, CategoriaIngrediente, FormatoId, PackCat, Via } from "@/lib/catalogo";

export type ModoItem = "personalizada" | "receta" | "pack";
export type FormatoTarta = Exclude<FormatoId, "vaso">;

/** Matriz comercial (A1/A2): formatos que puede ofrecer cada vía, si además están en su oferta. */
const MATRIZ: Record<Via, FormatoId[]> = {
  kit: ["vaso"],
  recogida: ["lata", "shake"],
  qr: ["abierta", "lata", "shake"],
  kiosko: ["abierta", "lata", "shake"],
};

export const TARTAS_POR_KIT = 4;
export const MAX_KITS_PEDIDO = 30;
export const CATEGORIAS_TOPPING_KIT: CategoriaIngrediente[] = ["mermelada", "frutos_secos"];
const CATEGORIAS_TOPPING: CategoriaIngrediente[] = ["mermelada", "frutos_secos", "mousse"];

/** Orden de los tipos de artículo. Recogida (Dirección, A5): primero los packs de 2, 4 y 6, después las
 *  recetas y «Crea tu tarta». QR y kiosko, como en A3 (se deciden en A6 y A7). */
const ORDEN_MODOS: Record<Exclude<Via, "kit">, ModoItem[]> = {
  recogida: ["pack", "receta", "personalizada"],
  qr: ["personalizada", "receta", "pack"],
  kiosko: ["personalizada", "receta", "pack"],
};

export type ReglasVia = {
  via: Via;
  /** Formatos de la vía que están hoy en su oferta, en el orden del catálogo. */
  formatos: FormatoId[];
  /** Tipos de artículo de la cesta (el kit va aparte), en el orden en que se ofrecen. */
  modos: ModoItem[];
  /** A5 (recogida): primero qué pedir (packs delante) y después el formato. Resto de vías: formato primero. */
  modoPrimero: boolean;
  /** Kit: prediseñado y/o personalizado según la oferta. */
  kit: { prediseñado: boolean; personalizado: boolean } | null;
  /** Dónde se confirma y cobra: el servidor web (Redsys) o la línea C (kiosko: TPV o efectivo). */
  confirmacion: "servidor" | "linea_c";
  /** Entrega que fija la vía. */
  entrega: "envio" | "recoger" | "tienda";
  /** Kiosko: nada se guarda en el navegador (tablets compartidas). */
  guardaEnNavegador: boolean;
};

export function reglasDe(via: Via, cat: Catalogo | null): ReglasVia {
  const enOferta = new Set(cat?.formatos.map((f) => f.formato) ?? []);
  const formatos = MATRIZ[via].filter((f) => enOferta.has(f));
  const hayCremas = !!cat?.ingredientes.some((i) => i.categoria === "crema");
  const esKit = via === "kit";
  return {
    via,
    formatos,
    modos: esKit
      ? []
      : ORDEN_MODOS[via].filter((m) =>
          m === "personalizada"
            ? hayCremas
            : m === "receta"
              ? !!cat?.recetas.length
              : !!cat?.packs.some((p) => p.tipo_producto === "pack_tienda"),
        ),
    kit: esKit
      ? {
          prediseñado: formatos.includes("vaso") && !!cat?.packs.some(esKitPrediseñado),
          personalizado:
            formatos.includes("vaso") &&
            hayCremas &&
            !!cat?.ingredientes.some((i) => CATEGORIAS_TOPPING_KIT.includes(i.categoria)),
        }
      : null,
    modoPrimero: via === "recogida",
    confirmacion: via === "kiosko" ? "linea_c" : "servidor",
    entrega: via === "kit" ? "envio" : via === "recogida" ? "recoger" : "tienda",
    guardaEnNavegador: via !== "kiosko",
  };
}

export const esKitPrediseñado = (p: PackCat) =>
  p.tipo_producto === "kit_casa" && p.recetas.length === TARTAS_POR_KIT;

// ---------- Toppings ----------

export const maxToppings = (formato: FormatoTarta) => (formato === "shake" ? 2 : 2);
export const minToppings = (formato: FormatoTarta) => (formato === "shake" ? 2 : 0);
export const requiereLiquido = (formato: FormatoTarta) => formato === "shake";
export const categoriasTopping = (): CategoriaIngrediente[] => CATEGORIAS_TOPPING;

// ---------- Validación (mismos códigos que el servidor) ----------

export type Personalizada = {
  formato: FormatoTarta;
  cremaId: number | null;
  toppingIds: number[];
  liquido: "leche" | "vegetal" | null;
  extraMatcha: boolean;
};

export type ErrorMotor =
  "formato_no_valido" | "producto_no_disponible" | "composicion_no_valida" | "seleccion_no_valida";

export function validarPersonalizada(
  p: Personalizada,
  reglas: ReglasVia,
  cat: Catalogo,
): ErrorMotor | null {
  if (!reglas.formatos.includes(p.formato)) return "formato_no_valido";
  const crema = cat.ingredientes.find((i) => i.id === p.cremaId && i.categoria === "crema");
  if (!crema) return "producto_no_disponible";
  const ids = p.toppingIds;
  if (
    new Set(ids).size !== ids.length ||
    ids.length > maxToppings(p.formato) ||
    ids.length < minToppings(p.formato)
  )
    return "composicion_no_valida";
  if (
    !ids.every((id) =>
      cat.ingredientes.some((i) => i.id === id && CATEGORIAS_TOPPING.includes(i.categoria)),
    )
  )
    return "producto_no_disponible";
  if (requiereLiquido(p.formato) ? !p.liquido : p.liquido || p.extraMatcha)
    return "composicion_no_valida";
  return null;
}

export function validarReceta(
  recetaId: number,
  formato: FormatoTarta,
  reglas: ReglasVia,
  cat: Catalogo,
): ErrorMotor | null {
  if (!reglas.formatos.includes(formato)) return "formato_no_valido";
  return cat.recetas.some((r) => r.id === recetaId) ? null : "producto_no_disponible";
}

export function validarPack(
  packId: number,
  formato: FormatoTarta,
  reglas: ReglasVia,
  cat: Catalogo,
): ErrorMotor | null {
  if (!reglas.formatos.includes(formato)) return "formato_no_valido";
  return cat.packs.some((p) => p.id === packId && p.tipo_producto === "pack_tienda")
    ? null
    : "producto_no_disponible";
}

export type TartaKit = { cremaId: number | null; toppingId: number | null };
export type KitMotor =
  { tipo: "prediseñado"; packId: number } | { tipo: "personalizado"; tartas: TartaKit[] };

export function validarKit(k: KitMotor, reglas: ReglasVia, cat: Catalogo): ErrorMotor | null {
  if (reglas.via !== "kit" || !reglas.formatos.includes("vaso")) return "formato_no_valido";
  if (k.tipo === "prediseñado")
    return cat.packs.some((p) => p.id === k.packId && esKitPrediseñado(p))
      ? null
      : "producto_no_disponible";
  if (k.tartas.length !== TARTAS_POR_KIT) return "seleccion_no_valida";
  for (const t of k.tartas) {
    if (!cat.ingredientes.some((i) => i.id === t.cremaId && i.categoria === "crema"))
      return "producto_no_disponible";
    if (
      !cat.ingredientes.some(
        (i) => i.id === t.toppingId && CATEGORIAS_TOPPING_KIT.includes(i.categoria),
      )
    )
      return "producto_no_disponible";
  }
  return null;
}

// ---------- Precio orientativo (misma fórmula que crear_pedido_web) ----------

const r2 = (n: number) => Math.round(n * 100) / 100;
export const precioBase = (cat: Catalogo, f: FormatoId) =>
  cat.formatos.find((x) => x.formato === f)?.precio_base ?? null;

export function precioPersonalizada(p: Personalizada, cat: Catalogo): number | null {
  const base = precioBase(cat, p.formato);
  if (base === null) return null;
  if (p.formato === "shake") return r2(base); // 2 toppings incluidos
  const extra = p.toppingIds.reduce(
    (s, id) => s + (cat.ingredientes.find((i) => i.id === id)?.precio ?? 0),
    0,
  );
  return r2(base + extra);
}

const precioFormato = (
  x: { precio_lata: number; precio_abierta: number; precio_shake: number },
  f: FormatoTarta,
) => (f === "abierta" ? x.precio_abierta : f === "lata" ? x.precio_lata : x.precio_shake);

export const precioReceta = (recetaId: number, f: FormatoTarta, cat: Catalogo) => {
  const r = cat.recetas.find((x) => x.id === recetaId);
  return r ? r2(precioFormato(r, f)) : null;
};

export const precioPack = (packId: number, f: FormatoTarta, cat: Catalogo) => {
  const p = cat.packs.find((x) => x.id === packId);
  return p ? r2(precioFormato(p, f)) : null;
};

/** M62: todos los kits (prediseñados o personalizados) al mismo precio, el del formato vaso (config_web). */
export function precioKit(k: KitMotor, cat: Catalogo): number | null {
  if (k.tipo === "prediseñado" && !cat.packs.some((p) => p.id === k.packId)) return null;
  return precioBase(cat, "vaso");
}
