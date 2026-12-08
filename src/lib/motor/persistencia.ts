// A3 · Cesta del motor guardada en el navegador, una sección por vía.
//
// localStorage «yllt_motor_v1»: solo identificadores de la cesta (formato, crema, toppings, receta,
// pack, líquido y tartas de cada kit). Sin datos personales, sin pedido, sin precios. Caduca a las 24 h.
// Al leerla se valida todo y, con el catálogo de la vía, el motor retira lo que ya no se pueda pedir.
//
// Kiosko: NUNCA se guarda nada (tablets compartidas: cada cliente empieza con la cesta limpia).
// La recuperación del pago (pedido creado, datos del formulario, vuelta de Redsys) sigue en
// checkout-local.ts (T-024), sin cambios.

import type { Via } from "@/lib/catalogo";
import type { ItemMotor, KitCesta } from "@/lib/motor/estado";
import { MAX_KITS_PEDIDO, TARTAS_POR_KIT } from "@/lib/motor/reglas";

export const CLAVE_MOTOR = "yllt_motor_v1";
export const TTL_MOTOR_MS = 24 * 60 * 60 * 1000;
const MARGEN_RELOJ_MS = 5 * 60 * 1000;
const MAX_ITEMS = 50;

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type ViaGuardada = Exclude<Via, "kiosko">;
export type SeccionMotor = { creado: number; cesta: ItemMotor[]; kits: KitCesta[] };
type EstadoGuardado = { v: 1 } & Partial<Record<ViaGuardada, SeccionMotor>>;

const VIAS_GUARDADAS: ViaGuardada[] = ["kit", "recogida", "qr"];
const guardable = (via: Via): via is ViaGuardada => (VIAS_GUARDADAS as Via[]).includes(via);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const esObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const id = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const uid = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
const FORMATOS = ["abierta", "lata", "shake"];

function item(v: unknown): ItemMotor | null {
  if (!esObj(v) || !uid(v.uid) || !FORMATOS.includes(v.formato as string)) return null;
  const formato = v.formato as ItemMotor["formato"];
  const liquido = v.liquido === "leche" || v.liquido === "vegetal" ? v.liquido : null;
  const extraMatcha = v.extraMatcha === true;
  if (formato === "shake" ? !liquido : liquido || extraMatcha) return null;
  // A6 (M63): la foto solo existe en la tarta abierta.
  if (v.foto !== undefined && typeof v.foto !== "boolean") return null;
  if (v.foto === true && formato !== "abierta") return null;
  const foto = formato === "abierta" ? { foto: v.foto === true } : {};
  if (v.tipo === "personalizada") {
    const tops = Array.isArray(v.toppingIds) ? v.toppingIds : null;
    if (!id(v.cremaId) || !tops || tops.length > 2 || !tops.every(id)) return null;
    return {
      uid: v.uid,
      tipo: "personalizada",
      formato,
      cremaId: v.cremaId,
      toppingIds: [...tops],
      liquido,
      extraMatcha,
      ...foto,
    };
  }
  if (v.tipo === "receta" && id(v.recetaId))
    return {
      uid: v.uid,
      tipo: "receta",
      formato,
      recetaId: v.recetaId,
      liquido,
      extraMatcha,
      ...foto,
    };
  if (v.tipo === "pack" && id(v.packId))
    return { uid: v.uid, tipo: "pack", formato, packId: v.packId, liquido, extraMatcha, ...foto };
  return null;
}

function kit(v: unknown): KitCesta | null {
  if (!esObj(v) || !uid(v.uid)) return null;
  if (v.tipo === "prediseñado" && id(v.packId))
    return { uid: v.uid, tipo: "prediseñado", packId: v.packId };
  if (v.tipo !== "personalizado" || !Array.isArray(v.tartas) || v.tartas.length !== TARTAS_POR_KIT)
    return null;
  const tartas: { cremaId: number; toppingId: number }[] = [];
  for (const t of v.tartas) {
    if (!esObj(t) || !id(t.cremaId) || !id(t.toppingId)) return null;
    tartas.push({ cremaId: t.cremaId, toppingId: t.toppingId });
  }
  return { uid: v.uid, tipo: "personalizado", tartas };
}

function seccion(v: unknown, ahora: number): SeccionMotor | null {
  if (!esObj(v)) return null;
  const creado = v.creado;
  if (
    typeof creado !== "number" ||
    !Number.isFinite(creado) ||
    creado > ahora + MARGEN_RELOJ_MS ||
    ahora - creado >= TTL_MOTOR_MS
  )
    return null;
  const cesta = (Array.isArray(v.cesta) ? v.cesta : [])
    .map(item)
    .filter((x: ItemMotor | null): x is ItemMotor => !!x)
    .slice(0, MAX_ITEMS);
  const kits = (Array.isArray(v.kits) ? v.kits : [])
    .map(kit)
    .filter((x: KitCesta | null): x is KitCesta => !!x)
    .slice(0, MAX_KITS_PEDIDO);
  return cesta.length || kits.length ? { creado, cesta, kits } : null;
}

function leerTodo(s: Almacen | null, ahora: number): EstadoGuardado {
  if (!s) return { v: 1 };
  let raw: unknown = null;
  try {
    const t = s.getItem(CLAVE_MOTOR);
    raw = t ? JSON.parse(t) : null;
  } catch {
    raw = null;
  }
  if (!esObj(raw) || raw.v !== 1) return { v: 1 };
  const e: EstadoGuardado = { v: 1 };
  for (const via of VIAS_GUARDADAS) {
    const sec = seccion(raw[via], ahora);
    if (sec) e[via] = sec;
  }
  return e;
}

function escribirTodo(s: Almacen | null, e: EstadoGuardado): void {
  if (!s) return;
  try {
    if (VIAS_GUARDADAS.some((v) => e[v])) s.setItem(CLAVE_MOTOR, JSON.stringify(e));
    else s.removeItem(CLAVE_MOTOR);
  } catch {
    // sin espacio o bloqueado: el motor funciona igual, sin recuperación
  }
}

/** Cesta guardada de una vía (validada). El kiosko nunca tiene nada. */
export function leerCesta(s: Almacen | null, via: Via, ahora: number): SeccionMotor | null {
  if (!guardable(via)) return null;
  const e = leerTodo(s, ahora);
  escribirTodo(s, e); // reescribe sin lo caducado o corrupto
  return e[via] ?? null;
}

/** Guarda la cesta de una vía. En el kiosko no hace nada. Una cesta vacía borra la sección. */
export function guardarCesta(
  s: Almacen | null,
  via: Via,
  cesta: ItemMotor[],
  kits: KitCesta[],
  ahora: number,
): void {
  if (!guardable(via)) return;
  const e = leerTodo(s, ahora);
  if (!cesta.length && !kits.length) delete e[via];
  else
    e[via] = {
      creado: e[via]?.creado ?? ahora,
      cesta: cesta.slice(0, MAX_ITEMS),
      kits: kits.slice(0, MAX_KITS_PEDIDO),
    };
  escribirTodo(s, e);
}

/** Borra la cesta de una vía (pedido pagado o «Empezar de nuevo»). */
export const borrarCesta = (s: Almacen | null, via: Via, ahora: number) =>
  guardarCesta(s, via, [], [], ahora);
