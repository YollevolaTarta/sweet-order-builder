// A6 · QR de tienda: recuperación T-024 con el origen «qr», vuelta a la tienda del QR, petición y contenido pendiente.
import { describe, expect, test } from "bun:test";
import qrRaw from "./motor/__fixtures__/catalogo_qr.json";
import { leerCatalogo } from "@/lib/catalogo";
import { reglasDe } from "@/lib/motor/reglas";
import {
  estadoInicial,
  reducir,
  type Accion,
  type Contexto,
  type EstadoMotor,
} from "@/lib/motor/estado";
import { itemServidor, resumenItem } from "@/lib/motor/pedido";
import { guardarCesta, leerCesta } from "@/lib/motor/persistencia";
import {
  CLAVE_LOCAL,
  borrarPorPedido,
  guardarKit,
  guardarQr,
  guardarDatos,
  leerDatos,
  leerLocal,
  olvidarPedido,
  prepararPago,
} from "@/lib/checkout-local";
import { guardarPago, leerPago, mensajeError, mensajePago } from "@/lib/checkout-web";
import { pendientesQr } from "@/lib/qr-contenido";

const cat = leerCatalogo(qrRaw, "qr")!;
const reglas = reglasDe("qr", cat);
let n = 0;
const ctx: Contexto = { reglas, cat, uid: () => `q${++n}` };
const T0 = 1_800_000_000_000;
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

describe("T-024 con el origen qr", () => {
  test("guarda solo el número del pedido y convive con las demás secciones", () => {
    const s = new Mem();
    guardarKit(s, { pedido: { id: 9, huella: null } }, T0);
    guardarQr(s, { pedido: { id: 30, huella: "x".repeat(64) } }, T0);
    expect(JSON.parse(s.getItem(CLAVE_LOCAL)!).qr).toEqual({ creado: T0, pedido: { id: 30 } });
    expect(borrarPorPedido(s, 30, T0)).toBe("qr");
    expect(leerLocal(s, T0).qr).toBeNull();
    expect(leerLocal(s, T0).kit?.pedido?.id).toBe(9);
    guardarQr(s, { pedido: { id: 31, huella: null } }, T0);
    olvidarPedido(s, "qr", T0);
    expect(leerLocal(s, T0).qr).toBeNull();
  });
  test("datos del QR (nombre y email) solo en la pestaña", () => {
    const sesion = new Mem();
    guardarDatos(sesion, "qr", { nombre: "Ane", email: "ane@correo.com" }, T0);
    expect(leerDatos(sesion, "qr", T0)).toEqual({ nombre: "Ane", email: "ane@correo.com" });
    expect(leerDatos(sesion, "recogida", T0)).toBeNull();
  });
  test("«Pagar ahora»: crea, guarda en la sección qr y reutiliza con los mismos datos", async () => {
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
      crear: async () => ({ ok: true, pago: "pendiente", pedido_id: 300 + ++creados }),
    };
    expect(await prepararPago("qr", "f1", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 301,
    });
    expect(await prepararPago("qr", "f1", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 301,
    });
    expect(creados).toBe(1);
    expect(leerLocal(local, T0).qr?.pedido?.id).toBe(301);
  });
  test("la cesta guardada del QR conserva la foto de la tarta abierta y descarta una foto en lata", () => {
    const s = new Mem();
    const e = correr([
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: cat.recetas[0]!.id },
      { t: "foto", valor: true },
      { t: "añadir" },
    ]);
    guardarCesta(s, "qr", e.cesta, [], T0);
    expect(leerCesta(s, "qr", T0)?.cesta[0]).toMatchObject({ formato: "abierta", foto: true });
    const raw = JSON.parse(s.getItem("yllt_motor_v1")!);
    raw.qr.cesta[0].formato = "lata";
    s.setItem("yllt_motor_v1", JSON.stringify(raw));
    expect(leerCesta(s, "qr", T0)?.cesta ?? []).toHaveLength(0);
  });
});

describe("Vuelta de /web/pago al QR de su tienda", () => {
  test("guarda la tienda del QR y descarta una tienda manipulada", () => {
    const ses = new Mem();
    (globalThis as unknown as { window: unknown }).window = { sessionStorage: ses };
    guardarPago({ pedido_id: 7, email: "a@b.es", origen: "qr", tienda: "Bilbao_CascoViejo" });
    expect(leerPago(7)).toEqual({
      pedido_id: 7,
      email: "a@b.es",
      origen: "qr",
      tienda: "Bilbao_CascoViejo",
    });
    ses.setItem(
      "yllt_pago",
      JSON.stringify({ pedido_id: 7, email: "a@b.es", origen: "qr", tienda: "../../x" }),
    );
    expect(leerPago(7)).toEqual({ pedido_id: 7, email: "a@b.es", origen: "qr" });
    delete (globalThis as unknown as { window?: unknown }).window;
  });
});

describe("Petición y textos del QR", () => {
  test("artículos con la foto solo en la abierta; resumen «Decoración»", () => {
    const e = correr([
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "personalizada" },
      { t: "crema", id: cat.ingredientes.find((i) => i.categoria === "crema")!.id },
      { t: "foto", valor: false },
      { t: "añadir" },
    ]);
    const it = itemServidor(e.cesta[0]!);
    expect(it).toMatchObject({ tipo: "personalizada", formato: "abierta", foto: false });
    expect(resumenItem(e.cesta[0]!, cat).detalle).toContain("Decoración: No");
    expect(JSON.stringify(it)).not.toMatch(/precio/);
  });
  test("QR no disponible: mensajes al confirmar y al pagar", () => {
    expect(mensajeError({ ok: false, error: "qr_no_disponible" })).toMatch(/QR/);
    expect(mensajePago({ ok: false, error: "qr_no_disponible" })).toMatch(/QR/);
  });
  test("contenido pendiente del QR (bloquea la publicación, no el desarrollo)", () => {
    expect(pendientesQr()).toEqual(["Aviso «QR no disponible»", "Condiciones de compra del QR"]);
  });
});
