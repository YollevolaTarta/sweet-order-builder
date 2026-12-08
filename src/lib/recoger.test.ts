// A5 · /recoger: recuperación T-024 con el origen «recogida», descarte de la cesta antigua y petición al servidor.
import { describe, expect, test } from "bun:test";
import recogidaRaw from "./motor/__fixtures__/catalogo_recogida.json";
import { leerCatalogo } from "@/lib/catalogo";
import { reglasDe } from "@/lib/motor/reglas";
import {
  estadoInicial,
  reducir,
  type Accion,
  type Contexto,
  type EstadoMotor,
} from "@/lib/motor/estado";
import { datosPedido } from "@/lib/motor/pedido";
import {
  CLAVE_DATOS,
  CLAVE_LOCAL,
  borrarDatos,
  borrarPorPedido,
  borrarSeccion,
  guardarConfigura,
  guardarDatos,
  guardarKit,
  guardarRecogida,
  leerDatos,
  leerLocal,
  olvidarPedido,
  olvidarPorPedido,
  prepararPago,
} from "@/lib/checkout-local";
import type { CartItem } from "@/lib/cart";

const cat = leerCatalogo(recogidaRaw, "recogida")!;
const reglas = reglasDe("recogida", cat);
let n = 0;
const ctx: Contexto = { reglas, cat, uid: () => `u${++n}` };
const T0 = 1_800_000_000_000;
const H = 3600 * 1000;
const FRANJA = "2027-02-10T17:00:00+01:00";
class Mem {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}
const correr = (acciones: Accion[], e: EstadoMotor = estadoInicial(ctx)) =>
  acciones.reduce((s, a) => reducir(s, a, ctx), e);
const viejo: CartItem = {
  uid: "v1",
  tipo: "personalizada",
  formato: "lata",
  formatName: "Tarta en lata",
  nombre: "Tu tarta",
  detalle: [],
  precio: 4.9,
  foto: false,
};

describe("T-024 con el origen recogida", () => {
  test("guarda franja, paso y número del pedido (nunca datos personales) y convive con las demás", () => {
    const s = new Mem();
    guardarKit(s, { pedido: { id: 9, huella: null } }, T0);
    guardarRecogida(
      s,
      { franja: FRANJA, paso: "checkout", pedido: { id: 12, huella: "x".repeat(64) } },
      T0,
    );
    const raw = JSON.parse(s.getItem(CLAVE_LOCAL)!);
    expect(raw.recogida).toEqual({
      creado: T0,
      franja: FRANJA,
      paso: "checkout",
      pedido: { id: 12 },
    });
    expect(raw.kit.pedido.id).toBe(9);
    expect(borrarPorPedido(s, 12, T0)).toBe("recogida");
    expect(leerLocal(s, T0).recogida).toBeNull();
    expect(leerLocal(s, T0).kit?.pedido?.id).toBe(9);
  });
  test("sin franja, paso ni pedido no queda nada; olvidar conserva la franja; caduca a las 24 h", () => {
    const s = new Mem();
    guardarRecogida(s, { franja: null, paso: null }, T0);
    expect(s.getItem(CLAVE_LOCAL)).toBeNull();
    guardarRecogida(s, { franja: FRANJA, pedido: { id: 3, huella: null } }, T0);
    olvidarPedido(s, "recogida", T0);
    expect(leerLocal(s, T0).recogida).toMatchObject({ franja: FRANJA, pedido: null });
    guardarRecogida(s, { pedido: { id: 4, huella: null } }, T0);
    olvidarPorPedido(s, 4, T0);
    expect(leerLocal(s, T0).recogida?.pedido).toBeNull();
    expect(leerLocal(s, T0 + 24 * H).recogida).toBeNull();
  });
  test("valores manipulados se descartan sin error", () => {
    const s = new Mem();
    s.setItem(
      CLAVE_LOCAL,
      JSON.stringify({
        v: 1,
        recogida: { creado: T0, franja: "no es fecha", paso: "pagar", pedido: { id: -1 } },
      }),
    );
    expect(leerLocal(s, T0).recogida).toBeNull();
    s.setItem(
      CLAVE_LOCAL,
      JSON.stringify({ v: 1, recogida: { creado: T0 + 2 * H, franja: FRANJA } }),
    );
    expect(leerLocal(s, T0).recogida).toBeNull(); // fecha del futuro
  });
  test("estado guardado antes de A5 (sin sección recogida) se lee igual y no gana la clave", () => {
    const s = new Mem();
    guardarKit(s, { pedido: { id: 9, huella: null } }, T0);
    expect(leerLocal(s, T0).recogida).toBeNull();
    expect(JSON.parse(s.getItem(CLAVE_LOCAL)!)).not.toHaveProperty("recogida");
  });
  test("datos personales solo en la pestaña, separados por origen", () => {
    const sesion = new Mem();
    guardarDatos(sesion, "recogida", { nombre: "Ane", email: "ane@correo.com" }, T0);
    guardarDatos(sesion, "kit", { nombre: "Otra" }, T0);
    expect(leerDatos(sesion, "recogida", T0)).toEqual({ nombre: "Ane", email: "ane@correo.com" });
    borrarDatos(sesion, "recogida", T0);
    expect(leerDatos(sesion, "recogida", T0)).toBeNull();
    expect(leerDatos(sesion, "kit", T0)?.nombre).toBe("Otra");
    expect(sesion.getItem(CLAVE_DATOS)).not.toBeNull();
  });
  test("«Pagar ahora»: crea, guarda en la sección recogida y reutiliza con los mismos datos", async () => {
    const local = new Mem(),
      sesion = new Mem();
    let creados = 0;
    const deps = {
      local,
      sesion,
      ahora: () => T0,
      consultar: async () => ({
        ok: true,
        pago: "pendiente",
        ultimo_intento: "abandonado",
        puede_reintentar: true,
        devolucion: null,
      }),
      crear: async () => ({ ok: true, pago: "pendiente", pedido_id: 200 + ++creados }),
    };
    guardarRecogida(local, { franja: FRANJA, paso: "checkout" }, T0);
    expect(await prepararPago("recogida", "firma-1", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 201,
    });
    expect(leerLocal(local, T0).recogida).toMatchObject({ franja: FRANJA, pedido: { id: 201 } });
    expect(await prepararPago("recogida", "firma-1", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 201,
    });
    expect(creados).toBe(1);
    expect(await prepararPago("recogida", "firma-2", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 202,
    });
    expect(leerLocal(local, T0).kit).toBeNull();
  });
});

describe("Cesta antigua de /web/configura (A5: se descarta, sin conversión)", () => {
  test("la sección antigua y sus datos se borran; lo demás se conserva", () => {
    const local = new Mem(),
      sesion = new Mem();
    guardarConfigura(
      local,
      { cesta: [viejo], entrega: "recoger", franja: FRANJA, pedido: { id: 7, huella: null } },
      T0,
    );
    guardarKit(local, { pedido: { id: 9, huella: null } }, T0);
    guardarDatos(sesion, "configura", { email: "a@b.es" }, T0);
    expect(leerLocal(local, T0).configura?.cesta).toHaveLength(1);
    // Lo que hace /recoger al cargar:
    borrarSeccion(local, "configura", T0);
    borrarDatos(sesion, "configura", T0);
    expect(leerLocal(local, T0).configura).toBeNull();
    expect(leerDatos(sesion, "configura", T0)).toBeNull();
    expect(leerLocal(local, T0).kit?.pedido?.id).toBe(9);
  });
});

describe("Petición de /recoger al servidor", () => {
  test("vía recogida, franja e identificadores, nunca precios", () => {
    const p = cat.packs.find((x) => x.tipo_producto === "pack_tienda")!;
    const r = cat.recetas[0]!;
    let e = correr([
      { t: "modo", modo: "pack" },
      { t: "pack", id: p.id },
      { t: "formato", formato: "lata" },
      { t: "añadir" },
    ]);
    e = correr(
      [
        { t: "nuevo" },
        { t: "modo", modo: "receta" },
        { t: "receta", id: r.id },
        { t: "formato", formato: "shake" },
        { t: "liquido", id: "leche" },
        { t: "añadir" },
      ],
      e,
    );
    const d = datosPedido(e, reglas, { tienda: "Bilbao_CascoViejo", franja: FRANJA })!;
    expect(d).toEqual({
      store_id: "Bilbao_CascoViejo",
      via: "recogida",
      franja: FRANJA,
      items: [
        { tipo: "pack", formato: "lata", pack_id: p.id },
        {
          tipo: "receta",
          formato: "shake",
          receta_id: r.id,
          liquido: "leche",
          extra_matcha: false,
        },
      ],
    });
    expect(JSON.stringify(d)).not.toMatch(/precio/);
  });
});
