// A3 · Catálogo por vía (M60 `catalogo(canal, tienda)`).
//
// Única fuente de lo que se puede vender en cada vía: formatos (con su precio base), ingredientes,
// recetas y packs ya filtrados por oferta, producción y agotados de la tienda. Lo que no viene aquí no
// se ofrece. El precio definitivo lo da siempre el presupuesto del servidor (crear_pedido_web).
//
// Todo lo que llega se trata como no fiable: se valida y lo que no cuadra se descarta.

import { supabaseYLLT, type Pack, type Receta } from "@/lib/supabase-yllt";
import {
  colorFor,
  type AlergenosByCode,
  type Ingrediente,
  type ToppingCategory,
} from "@/lib/ingredientes";

export type Via = "kit" | "recogida" | "qr" | "kiosko";
export const VIAS: Via[] = ["kit", "recogida", "qr", "kiosko"];
export type FormatoId = "abierta" | "lata" | "shake" | "vaso";

export type AlergenoCat = { codigo: string; sigla: string; nombre: string };
export type FormatoCat = {
  formato: FormatoId;
  orden: number;
  precio_base: number;
  gramaje: { crema_g: number; crumble_g: number; topping_g: number } | null;
  crumble: { nombre: string; alergenos: AlergenoCat[]; alergenos_declarados: boolean } | null;
  destacado: boolean;
};
export type CategoriaIngrediente = "crema" | ToppingCategory;
export type IngredienteCat = {
  id: number;
  nombre: string;
  categoria: CategoriaIngrediente;
  precio: number;
  orden: number;
  descripcion: string | null;
  media_url: string | null;
  alergenos: AlergenoCat[];
  alergenos_declarados: boolean;
  destacado: boolean;
};
export type RecetaCat = {
  id: number;
  nombre: string;
  orden: number;
  crema: { id: number; nombre: string } | null;
  toppings: { id: number; nombre: string }[];
  precio_lata: number;
  precio_abierta: number;
  precio_shake: number;
  alergenos: AlergenoCat[];
  media_url: string | null;
  /** A10 (M65): línea de sabor de Comunicación; null si no hay. */
  descripcion: string | null;
  destacado: boolean;
};
export type PackCat = {
  id: number;
  nombre: string;
  tamano: number;
  orden: number;
  temporada: string | null;
  tipo_producto: "pack_tienda" | "kit_casa";
  precio_lata: number;
  precio_abierta: number;
  precio_shake: number;
  recetas: { id: number; orden: number; nombre: string; media_url: string | null }[];
  alergenos: AlergenoCat[];
  media_url: string | null;
  /** A10 (M65): descripción del pack de Comunicación; null si no hay. */
  descripcion: string | null;
  destacado: boolean;
};
export type Catalogo = {
  via: Via;
  tienda: string;
  generado_at: string;
  formatos: FormatoCat[];
  ingredientes: IngredienteCat[];
  recetas: RecetaCat[];
  packs: PackCat[];
};

// ---------- Validación ----------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const FORMATOS: FormatoId[] = ["abierta", "lata", "shake", "vaso"];
const CATEGORIAS: CategoriaIngrediente[] = ["crema", "mermelada", "frutos_secos", "mousse"];
const esObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const entero = (v: unknown): number | null =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null;
const dinero = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
};
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function alergenos(v: unknown): AlergenoCat[] {
  return lista(v)
    .filter(esObj)
    .map((a) => ({ codigo: texto(a.codigo), sigla: texto(a.sigla), nombre: texto(a.nombre) }))
    .filter((a): a is AlergenoCat => !!a.codigo && !!a.sigla && !!a.nombre);
}

function formato(v: unknown): FormatoCat | null {
  if (!esObj(v) || !FORMATOS.includes(v.formato) || dinero(v.precio_base) === null) return null;
  const g = esObj(v.gramaje) ? v.gramaje : null;
  return {
    formato: v.formato,
    orden: Number(v.orden ?? 0),
    precio_base: dinero(v.precio_base)!,
    gramaje: g
      ? {
          crema_g: Number(g.crema_g ?? 0),
          crumble_g: Number(g.crumble_g ?? 0),
          topping_g: Number(g.topping_g ?? 0),
        }
      : null,
    crumble: esObj(v.crumble)
      ? {
          nombre: String(v.crumble.nombre ?? ""),
          alergenos: alergenos(v.crumble.alergenos),
          alergenos_declarados: !!v.crumble.alergenos_declarados,
        }
      : null,
    destacado: !!v.destacado,
  };
}

function ingrediente(v: unknown): IngredienteCat | null {
  if (!esObj(v) || !entero(v.id) || !texto(v.nombre) || !CATEGORIAS.includes(v.categoria))
    return null;
  return {
    id: v.id,
    nombre: texto(v.nombre)!,
    categoria: v.categoria,
    precio: dinero(v.precio) ?? 0,
    orden: Number(v.orden ?? 0),
    descripcion: texto(v.descripcion),
    media_url: texto(v.media_url),
    alergenos: alergenos(v.alergenos),
    alergenos_declarados: !!v.alergenos_declarados,
    destacado: !!v.destacado,
  };
}

const ref = (v: unknown) =>
  esObj(v) && entero(v.id) && texto(v.nombre)
    ? { id: v.id as number, nombre: texto(v.nombre)! }
    : null;

function receta(v: unknown): RecetaCat | null {
  if (!esObj(v) || !entero(v.id) || !texto(v.nombre)) return null;
  const precios = [dinero(v.precio_lata), dinero(v.precio_abierta), dinero(v.precio_shake)];
  if (precios.some((p) => p === null)) return null;
  return {
    id: v.id,
    nombre: texto(v.nombre)!,
    orden: Number(v.orden ?? 0),
    crema: ref(v.crema),
    toppings: lista(v.toppings)
      .map(ref)
      .filter((t): t is { id: number; nombre: string } => !!t),
    precio_lata: precios[0]!,
    precio_abierta: precios[1]!,
    precio_shake: precios[2]!,
    alergenos: alergenos(v.alergenos),
    media_url: texto(v.media_url),
    descripcion: texto(v.descripcion),
    destacado: !!v.destacado,
  };
}

function pack(v: unknown): PackCat | null {
  if (!esObj(v) || !entero(v.id) || !texto(v.nombre) || !entero(v.tamano)) return null;
  if (v.tipo_producto !== "pack_tienda" && v.tipo_producto !== "kit_casa") return null;
  const precios = [dinero(v.precio_lata), dinero(v.precio_abierta), dinero(v.precio_shake)];
  if (precios.some((p) => p === null)) return null;
  const recetas = lista(v.recetas)
    .filter(esObj)
    .filter((r) => entero(r.id) && texto(r.nombre))
    .map((r) => ({
      id: r.id as number,
      orden: Number(r.orden ?? 0),
      nombre: texto(r.nombre)!,
      media_url: texto(r.media_url),
    }));
  if (recetas.length === 0) return null; // un pack sin recetas (p. ej. el técnico) nunca se ofrece
  return {
    id: v.id,
    nombre: texto(v.nombre)!,
    tamano: v.tamano,
    orden: Number(v.orden ?? 0),
    temporada: texto(v.temporada),
    tipo_producto: v.tipo_producto,
    precio_lata: precios[0]!,
    precio_abierta: precios[1]!,
    precio_shake: precios[2]!,
    recetas: recetas.sort((a, b) => a.orden - b.orden),
    alergenos: alergenos(v.alergenos),
    media_url: texto(v.media_url),
    descripcion: texto(v.descripcion),
    destacado: !!v.destacado,
  };
}

const porOrden = <T extends { orden: number; id?: number }>(a: T, b: T) =>
  a.orden - b.orden || (a.id ?? 0) - (b.id ?? 0);
const limpio = <T>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null);

/** Respuesta de `catalogo()` validada; null si no es un catálogo de esa vía. */
export function leerCatalogo(raw: unknown, via: Via): Catalogo | null {
  if (!esObj(raw) || raw.ok !== true || raw.canal !== via || !texto(raw.tienda)) return null;
  return {
    via,
    tienda: texto(raw.tienda)!,
    generado_at: String(raw.generado_at ?? ""),
    formatos: limpio(lista(raw.formatos).map(formato)).sort((a, b) => a.orden - b.orden),
    ingredientes: limpio(lista(raw.ingredientes).map(ingrediente)).sort(porOrden),
    recetas: limpio(lista(raw.recetas).map(receta)).sort(porOrden),
    packs: limpio(lista(raw.packs).map(pack)).sort(porOrden),
  };
}

// ---------- Carga (una caché por vía y tienda) ----------

const cache = new Map<string, Catalogo>();

export async function cargarCatalogo(
  via: Via,
  tienda: string,
  refrescar = false,
): Promise<Catalogo> {
  const clave = `${via}:${tienda}`;
  if (!refrescar && cache.has(clave)) return cache.get(clave)!;
  const { data, error } = await supabaseYLLT.rpc("catalogo", { p_canal: via, p_tienda: tienda });
  const cat = error ? null : leerCatalogo(data, via);
  if (!cat) throw error ?? new Error("catalogo_no_valido");
  cache.set(clave, cat);
  return cat;
}

export const olvidarCatalogos = () => cache.clear();

// ---------- Adaptadores a los tipos que ya usan las pantallas ----------

export function alergenosDe(cat: Catalogo): AlergenosByCode {
  const todos = [
    ...cat.ingredientes.flatMap((i) => i.alergenos),
    ...cat.formatos.flatMap((f) => f.crumble?.alergenos ?? []),
  ];
  return Object.fromEntries(
    todos.map((a) => [a.codigo, { code: a.codigo, abbreviation: a.sigla, name: a.nombre }]),
  );
}

export const aIngrediente = (i: IngredienteCat): Ingrediente => ({
  id: String(i.id),
  name: i.nombre,
  desc: i.descripcion,
  price: i.precio,
  category: i.categoria,
  color: colorFor(String(i.id)),
  mediaUrl: i.media_url,
  allergens: i.alergenos.map((a) => a.codigo),
});

export const aReceta = (r: RecetaCat, tienda: string): Receta => ({
  receta_id: r.id,
  numero: r.orden,
  nombre: r.nombre,
  crema: r.crema?.nombre ?? "",
  crema_id: r.crema?.id ?? null,
  topping_1: r.toppings[0]?.nombre ?? null,
  topping_1_id: r.toppings[0]?.id ?? null,
  topping_2: r.toppings[1]?.nombre ?? null,
  topping_2_id: r.toppings[1]?.id ?? null,
  store_id: tienda,
  orden: r.orden,
  precio_lata: r.precio_lata,
  precio_abierta: r.precio_abierta,
  precio_shake: r.precio_shake,
});

/** Las recetas de un pack se venden con el pack aunque no estén sueltas en la oferta de la vía (A1). */
export function aPack(p: PackCat, cat: Catalogo): Pack {
  const sueltas = new Map(cat.recetas.map((r) => [r.id, r]));
  return {
    pack_id: p.id,
    nombre: p.nombre,
    tamano: p.tamano,
    temporada: p.temporada,
    store_id: cat.tienda,
    orden: p.orden,
    precio_lata: p.precio_lata,
    precio_abierta: p.precio_abierta,
    precio_shake: p.precio_shake,
    destacado: p.destacado,
    pack_recetas: p.recetas.map((r) => {
      const s = sueltas.get(r.id);
      return {
        orden: r.orden,
        recetas: s
          ? aReceta(s, cat.tienda)
          : {
              receta_id: r.id,
              numero: r.orden,
              nombre: r.nombre,
              crema: "",
              crema_id: null,
              topping_1: null,
              topping_1_id: null,
              topping_2: null,
              topping_2_id: null,
              store_id: cat.tienda,
              orden: r.orden,
              precio_lata: 0,
              precio_abierta: 0,
              precio_shake: 0,
            },
      };
    }),
  };
}
