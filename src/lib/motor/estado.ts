// A3 · Estado del motor de configuración: una máquina de pasos pura, común a las cuatro vías.
//
// Kit:            tipo de kit → (pack prediseñado | 4 tartas) → cesta de kits
// QR y kiosko:    formato → (líquido, si es shake) → qué pedir → (crema → toppings | receta o pack) → resumen → cesta
// Recogida (A5):  qué pedir (packs primero) → (receta o pack) → formato → (líquido) → (crema → toppings) → resumen → cesta
// Tarta abierta (A6, QR y kiosko): antes del resumen, «¿Vas a querer sacar foto?» (M63; solo en la abierta)
//
// La cesta guarda solo identificadores: nombres y precios se leen siempre del catálogo de la vía, y al
// recibir un catálogo nuevo se retira de la cesta lo que ya no se puede pedir (y se avisa).

import type { Catalogo } from "@/lib/catalogo";
import { opcionLiquido } from "@/lib/cart";
import {
  MAX_KITS_PEDIDO,
  TARTAS_POR_KIT,
  maxToppings,
  requiereLiquido,
  validarKit,
  validarPack,
  validarPersonalizada,
  validarReceta,
  type FormatoTarta,
  type KitMotor,
  type ModoItem,
  type Personalizada,
  type ReglasVia,
} from "@/lib/motor/reglas";

export type Paso =
  | "formato"
  | "liquido"
  | "modo"
  | "crema"
  | "toppings"
  | "catalogo"
  | "foto"
  | "resumen"
  | "cesta"
  | "kit_tipo"
  | "kit_pack"
  | "kit_tartas";

export type Borrador = {
  formato: FormatoTarta | null;
  modo: ModoItem | null;
  cremaId: number | null;
  toppingIds: number[];
  /** Opción de líquido del shake (id de OPCIONES_LIQUIDO: leche, vegetal, matcha-…). */
  liquido: string | null;
  recetaId: number | null;
  packId: number | null;
  /** A6: «¿Vas a querer sacar foto?» (solo tarta abierta). null = sin contestar. */
  foto: boolean | null;
};

/** A6 (M63): decoración para la foto. Solo en la tarta abierta; sin el campo, «no». */
type ConFoto = { foto?: boolean };

export type ItemMotor =
  | ({ uid: string; tipo: "personalizada" } & Personalizada & ConFoto)
  | ({
      uid: string;
      tipo: "receta";
      formato: FormatoTarta;
      recetaId: number;
      liquido: "leche" | "vegetal" | null;
      extraMatcha: boolean;
    } & ConFoto)
  | ({
      uid: string;
      tipo: "pack";
      formato: FormatoTarta;
      packId: number;
      liquido: "leche" | "vegetal" | null;
      extraMatcha: boolean;
    } & ConFoto);

export type KitCesta = KitMotor & { uid: string };

export type EstadoMotor = {
  paso: Paso;
  borrador: Borrador;
  cesta: ItemMotor[];
  kits: KitCesta[];
  kitBorrador: Extract<KitMotor, { tipo: "personalizado" }> | null;
  /** uid del artículo que se está editando (se sustituye al añadir). */
  editando: string | null;
  /** Cuántos artículos se han retirado de la cesta porque ya no están disponibles (aviso para la pantalla). */
  retirados: number;
};

export type Contexto = { reglas: ReglasVia; cat: Catalogo; uid?: () => string };

export type Accion =
  | { t: "formato"; formato: FormatoTarta }
  | { t: "liquido"; id: string }
  | { t: "modo"; modo: ModoItem }
  | { t: "crema"; id: number }
  | { t: "topping"; id: number }
  | { t: "receta"; id: number | null }
  | { t: "pack"; id: number | null }
  | { t: "foto"; valor: boolean }
  | { t: "siguiente" }
  | { t: "atras" }
  | { t: "añadir" }
  | { t: "editar"; uid: string }
  | { t: "quitar"; uid: string }
  | { t: "nuevo" }
  | { t: "ir_cesta" }
  | { t: "reiniciar" }
  | { t: "catalogo" }
  | { t: "aviso_visto" }
  | { t: "kit_tipo"; tipo: KitMotor["tipo"] }
  | { t: "kit_pack"; packId: number }
  | { t: "kit_tarta"; i: number; cremaId?: number; toppingId?: number }
  | { t: "kit_añadir" };

const BORRADOR_VACIO: Borrador = {
  formato: null,
  modo: null,
  cremaId: null,
  toppingIds: [],
  liquido: null,
  recetaId: null,
  packId: null,
  foto: null,
};

const nuevoUid = (ctx: Contexto) => (ctx.uid ? ctx.uid() : crypto.randomUUID());

/** Borrador inicial: si la vía solo tiene un formato o un modo, ya van elegidos. */
function borradorInicial(ctx: Contexto): Borrador {
  const b = { ...BORRADOR_VACIO };
  const formatos = ctx.reglas.formatos.filter((f): f is FormatoTarta => f !== "vaso");
  if (formatos.length === 1) b.formato = formatos[0]!;
  if (ctx.reglas.modos.length === 1) b.modo = ctx.reglas.modos[0]!;
  return b;
}

export function estadoInicial(ctx: Contexto): EstadoMotor {
  const b = borradorInicial(ctx);
  const e: EstadoMotor = {
    paso: "formato",
    borrador: b,
    cesta: [],
    kits: [],
    kitBorrador: null,
    editando: null,
    retirados: 0,
  };
  return { ...e, paso: pasosDe(e, ctx)[0]! };
}

/** Pasos de la vía para el borrador actual (los que solo tienen una opción se saltan). */
export function pasosDe(e: EstadoMotor, ctx: Contexto): Paso[] {
  const { reglas } = ctx;
  if (reglas.via === "kit") {
    const tipos = [
      reglas.kit?.prediseñado && "prediseñado",
      reglas.kit?.personalizado && "personalizado",
    ].filter(Boolean);
    const p: Paso[] = tipos.length > 1 ? ["kit_tipo"] : [];
    if (e.kitBorrador || (tipos.length === 1 && tipos[0] === "personalizado")) p.push("kit_tartas");
    else p.push("kit_pack");
    return [...p, "cesta"];
  }
  const b = e.borrador;
  const formatos = reglas.formatos.filter((f) => f !== "vaso");
  const p: Paso[] = [];
  const formato = () => {
    if (formatos.length > 1) p.push("formato");
    if (b.formato && requiereLiquido(b.formato)) p.push("liquido");
  };
  if (reglas.modoPrimero) {
    if (reglas.modos.length > 1) p.push("modo");
    if (b.modo === "receta" || b.modo === "pack") p.push("catalogo");
    formato();
    if (b.modo === "personalizada") p.push("crema", "toppings");
  } else {
    formato();
    if (reglas.modos.length > 1) p.push("modo");
    if (b.modo === "personalizada") p.push("crema", "toppings");
    else if (b.modo === "receta" || b.modo === "pack") p.push("catalogo");
  }
  if (b.formato === "abierta" && b.modo) p.push("foto");
  return [...p, "resumen", "cesta"];
}

/** ¿Se puede pasar del paso actual al siguiente? */
export function pasoCompleto(e: EstadoMotor, ctx: Contexto): boolean {
  const b = e.borrador;
  switch (e.paso) {
    case "formato":
      return !!b.formato;
    case "liquido":
      return !!opcionLiquido(b.liquido);
    case "modo":
      return !!b.modo;
    case "crema":
      return b.cremaId !== null;
    case "toppings":
      return !!b.formato && b.toppingIds.length >= (b.formato === "shake" ? 2 : 0);
    case "catalogo":
      return b.modo === "receta" ? b.recetaId !== null : b.packId !== null;
    case "foto":
      return b.foto !== null;
    case "resumen":
      return !!itemDeBorrador(e, ctx, "x");
    case "kit_tartas":
      return !!e.kitBorrador && validarKit(e.kitBorrador, ctx.reglas, ctx.cat) === null;
    default:
      return true;
  }
}

/** Artículo de cesta a partir del borrador, o null si no es válido para la vía. */
export function itemDeBorrador(e: EstadoMotor, ctx: Contexto, uid: string): ItemMotor | null {
  const b = e.borrador;
  if (!b.formato || !b.modo) return null;
  const op = b.formato === "shake" ? opcionLiquido(b.liquido) : null;
  if (b.formato === "shake" && !op) return null;
  const liquido = op?.liquido ?? null;
  const extraMatcha = op?.extra_matcha ?? false;
  if (b.formato === "abierta" && b.foto === null) return null;
  const foto: ConFoto = b.formato === "abierta" ? { foto: b.foto === true } : {};
  if (b.modo === "personalizada") {
    const p: Personalizada = {
      formato: b.formato,
      cremaId: b.cremaId,
      toppingIds: b.toppingIds,
      liquido,
      extraMatcha,
    };
    return validarPersonalizada(p, ctx.reglas, ctx.cat)
      ? null
      : { uid, tipo: "personalizada", ...p, ...foto };
  }
  if (b.modo === "receta")
    return b.recetaId !== null && !validarReceta(b.recetaId, b.formato, ctx.reglas, ctx.cat)
      ? {
          uid,
          tipo: "receta",
          formato: b.formato,
          recetaId: b.recetaId,
          liquido,
          extraMatcha,
          ...foto,
        }
      : null;
  return b.packId !== null && !validarPack(b.packId, b.formato, ctx.reglas, ctx.cat)
    ? { uid, tipo: "pack", formato: b.formato, packId: b.packId, liquido, extraMatcha, ...foto }
    : null;
}

export function itemValido(i: ItemMotor, ctx: Contexto): boolean {
  if (i.formato === "shake" ? !i.liquido : i.liquido || i.extraMatcha) return false;
  if (i.foto && i.formato !== "abierta") return false;
  if (i.tipo === "personalizada") return !validarPersonalizada(i, ctx.reglas, ctx.cat);
  if (i.tipo === "receta") return !validarReceta(i.recetaId, i.formato, ctx.reglas, ctx.cat);
  return !validarPack(i.packId, i.formato, ctx.reglas, ctx.cat);
}

const borradorDeItem = (i: ItemMotor): Borrador => ({
  formato: i.formato,
  modo: i.tipo,
  cremaId: i.tipo === "personalizada" ? i.cremaId : null,
  toppingIds: i.tipo === "personalizada" ? [...i.toppingIds] : [],
  liquido:
    i.formato === "shake" && i.liquido ? (i.extraMatcha ? `matcha-${i.liquido}` : i.liquido) : null,
  recetaId: i.tipo === "receta" ? i.recetaId : null,
  packId: i.tipo === "pack" ? i.packId : null,
  foto: i.formato === "abierta" ? i.foto === true : null,
});

function mover(e: EstadoMotor, ctx: Contexto, delta: 1 | -1): EstadoMotor {
  const pasos = pasosDe(e, ctx);
  const i = pasos.indexOf(e.paso);
  const j = Math.min(Math.max((i < 0 ? 0 : i) + delta, 0), pasos.length - 1);
  return { ...e, paso: pasos[j]! };
}

const vacioKit = (): Extract<KitMotor, { tipo: "personalizado" }> => ({
  tipo: "personalizado",
  tartas: Array.from({ length: TARTAS_POR_KIT }, () => ({ cremaId: null, toppingId: null })),
});

export function reducir(e: EstadoMotor, a: Accion, ctx: Contexto): EstadoMotor {
  const b = e.borrador;
  switch (a.t) {
    case "formato": {
      if (!ctx.reglas.formatos.includes(a.formato)) return e;
      const toppingIds = b.toppingIds.slice(0, maxToppings(a.formato));
      return {
        ...e,
        borrador: {
          ...b,
          formato: a.formato,
          toppingIds,
          liquido: a.formato === "shake" ? b.liquido : null,
          foto: a.formato === "abierta" ? b.foto : null,
        },
      };
    }
    case "liquido":
      return opcionLiquido(a.id) ? { ...e, borrador: { ...b, liquido: a.id } } : e;
    case "modo":
      return ctx.reglas.modos.includes(a.modo) ? { ...e, borrador: { ...b, modo: a.modo } } : e;
    case "crema":
      return ctx.cat.ingredientes.some((i) => i.id === a.id && i.categoria === "crema")
        ? { ...e, borrador: { ...b, cremaId: a.id } }
        : e;
    case "topping": {
      if (!b.formato) return e;
      const ya = b.toppingIds.includes(a.id);
      if (!ya && b.toppingIds.length >= maxToppings(b.formato)) return e;
      return {
        ...e,
        borrador: {
          ...b,
          toppingIds: ya ? b.toppingIds.filter((x) => x !== a.id) : [...b.toppingIds, a.id],
        },
      };
    }
    case "receta":
      return { ...e, borrador: { ...b, recetaId: a.id, packId: a.id === null ? b.packId : null } };
    case "pack":
      return {
        ...e,
        borrador: { ...b, packId: a.id, recetaId: a.id === null ? b.recetaId : null },
      };
    case "foto":
      return b.formato === "abierta" ? { ...e, borrador: { ...b, foto: a.valor } } : e;
    case "siguiente":
      return pasoCompleto(e, ctx) ? mover(e, ctx, 1) : e;
    case "atras":
      return mover(e, ctx, -1);
    case "añadir": {
      const item = itemDeBorrador(e, ctx, e.editando ?? nuevoUid(ctx));
      if (!item) return e;
      const cesta = e.editando
        ? e.cesta.map((x) => (x.uid === e.editando ? item : x))
        : [...e.cesta, item];
      return { ...e, cesta, borrador: borradorInicial(ctx), editando: null, paso: "cesta" };
    }
    case "editar": {
      const item = e.cesta.find((x) => x.uid === a.uid);
      return item
        ? { ...e, borrador: borradorDeItem(item), editando: item.uid, paso: "resumen" }
        : e;
    }
    case "quitar":
      return {
        ...e,
        cesta: e.cesta.filter((x) => x.uid !== a.uid),
        kits: e.kits.filter((x) => x.uid !== a.uid),
      };
    case "nuevo": {
      const n: EstadoMotor = {
        ...e,
        borrador: borradorInicial(ctx),
        kitBorrador: null,
        editando: null,
        paso: "formato",
      };
      return { ...n, paso: pasosDe(n, ctx)[0]! };
    }
    case "ir_cesta":
      return { ...e, paso: "cesta", editando: null };
    case "reiniciar":
      // Kiosko (tablet compartida): cliente nuevo, nada del anterior.
      return estadoInicial(ctx);
    case "catalogo": {
      // Catálogo nuevo: fuera de la cesta lo que ya no se puede pedir.
      const cesta = e.cesta.filter((i) => itemValido(i, ctx));
      const kits = e.kits.filter((k) => validarKit(k, ctx.reglas, ctx.cat) === null);
      const retirados =
        e.retirados + (e.cesta.length - cesta.length) + (e.kits.length - kits.length);
      return { ...e, cesta, kits, retirados };
    }
    case "aviso_visto":
      return { ...e, retirados: 0 };
    case "kit_tipo": {
      if (ctx.reglas.via !== "kit") return e;
      if (a.tipo === "personalizado")
        return ctx.reglas.kit?.personalizado
          ? { ...e, kitBorrador: vacioKit(), paso: "kit_tartas" }
          : e;
      return ctx.reglas.kit?.prediseñado ? { ...e, kitBorrador: null, paso: "kit_pack" } : e;
    }
    case "kit_pack": {
      if (e.kits.length >= MAX_KITS_PEDIDO) return e;
      const k: KitMotor = { tipo: "prediseñado", packId: a.packId };
      if (validarKit(k, ctx.reglas, ctx.cat)) return e;
      return { ...e, kits: [...e.kits, { ...k, uid: nuevoUid(ctx) }], paso: "cesta" };
    }
    case "kit_tarta": {
      const kb = e.kitBorrador ?? vacioKit();
      if (a.i < 0 || a.i >= TARTAS_POR_KIT) return e;
      const tartas = kb.tartas.map((t, i) =>
        i === a.i ? { cremaId: a.cremaId ?? t.cremaId, toppingId: a.toppingId ?? t.toppingId } : t,
      );
      return { ...e, kitBorrador: { ...kb, tartas }, paso: "kit_tartas" };
    }
    case "kit_añadir": {
      if (!e.kitBorrador || e.kits.length >= MAX_KITS_PEDIDO) return e;
      if (validarKit(e.kitBorrador, ctx.reglas, ctx.cat)) return e;
      return {
        ...e,
        kits: [...e.kits, { ...e.kitBorrador, uid: nuevoUid(ctx) }],
        kitBorrador: null,
        paso: "cesta",
      };
    }
  }
}
