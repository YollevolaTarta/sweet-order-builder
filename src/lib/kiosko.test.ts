// A7 · Kiosko y portada provisional.
import { describe, expect, test } from "bun:test";
import kioskoRaw from "./motor/__fixtures__/catalogo_kiosko.json";
import { leerCatalogo } from "@/lib/catalogo";
import { reglasDe } from "@/lib/motor/reglas";
import { estadoInicial, pasosDe, reducir, type Accion, type Contexto } from "@/lib/motor/estado";
import { datosPedido } from "@/lib/motor/pedido";
import { guardarCesta, leerCesta } from "@/lib/motor/persistencia";
import { destinoPortada } from "@/lib/portada";

const cat = leerCatalogo(kioskoRaw, "kiosko")!;
const ctx: Contexto = { reglas: reglasDe("kiosko", cat), cat, uid: () => "k" };
const correr = (as: Accion[]) => as.reduce((s, a) => reducir(s, a, ctx), estadoInicial(ctx));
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

describe("Kiosko", () => {
  test("mismo orden que el QR: formato primero; foto solo en la tarta abierta", () => {
    let e = estadoInicial(ctx);
    expect(e.paso).toBe("formato");
    e = correr([
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "personalizada" },
    ]);
    expect(pasosDe(e, ctx)).toEqual([
      "formato",
      "modo",
      "crema",
      "toppings",
      "foto",
      "resumen",
      "cesta",
    ]);
    e = correr([
      { t: "formato", formato: "lata" },
      { t: "modo", modo: "personalizada" },
    ]);
    expect(pasosDe(e, ctx)).not.toContain("foto");
  });
  test("tablet compartida: nada se guarda en el navegador; reiniciar deja la cesta vacía", () => {
    const e = correr([
      { t: "formato", formato: "lata" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: cat.recetas[0]!.id },
      { t: "añadir" },
    ]);
    expect(e.cesta).toHaveLength(1);
    const s = new Mem();
    guardarCesta(s, "kiosko", e.cesta, [], 1);
    expect(s.m.size).toBe(0);
    expect(leerCesta(s, "kiosko", 1)).toBeNull();
    expect(reducir(e, { t: "reiniciar" }, ctx).cesta).toHaveLength(0);
    expect(datosPedido(e, ctx.reglas, { tienda: "Bilbao_CascoViejo" })).toBeNull(); // nunca crear_pedido_web
  });
});

describe("Portada «/» provisional (A7)", () => {
  test("QR antiguo → /qr; inaugurada → /recoger; sin inaugurar → /kit; mientras comprueba, nada", () => {
    expect(destinoPortada("?canal=qr", null)).toBe("/qr");
    expect(destinoPortada("?canal=qr", false)).toBe("/qr");
    expect(destinoPortada("", null)).toBeNull();
    expect(destinoPortada("", true)).toBe("/recoger");
    expect(destinoPortada("?canal=tablet", false)).toBe("/kit");
  });
});
