// A10 · Montaje por capas: mismo orden y altos que los ejemplos de Comunicación (T-006, recipientes/ejemplos).
import { describe, expect, test } from "bun:test";
import { montaje } from "@/lib/montaje";
import { RECIPIENTES } from "@/lib/recipientes-datos";
import { textoFaltan } from "@/lib/pendientes";

const altos = (f: "vaso" | "lata" | "abierta" | "shake", n: number[]) =>
  n.map((x) => Math.round(x * (RECIPIENTES[f].base - RECIPIENTES[f].tope)));

describe("montaje por capas", () => {
  test("vaso vacío (formato sin crumble): sin capas", () => {
    expect(
      montaje("vaso", { cremaId: null, toppingIds: [], liquido: null, conCrumble: false }).capas,
    ).toEqual([]);
  });
  test("vaso con crumble y crema: dos capas en orden, fracciones 0,2 y 0,4", () => {
    const m = montaje("vaso", { cremaId: 5, toppingIds: [], liquido: null, conCrumble: true });
    expect(m.capas.map((c) => c.clave)).toEqual(["crumble", "c5"]);
    expect(m.capas.map((c) => c.fraccion)).toEqual([0.2, 0.4]);
  });
  test("vaso terminado: crumble · crema · topping (0,2 · 0,4 · 0,26)", () => {
    const m = montaje("vaso", { cremaId: 5, toppingIds: [43], liquido: null, conCrumble: true });
    expect(m.capas.map((c) => c.clave)).toEqual(["crumble", "c5", "t043"]);
    expect(m.capas.map((c) => c.fraccion)).toEqual([0.2, 0.4, 0.26]);
  });
  test("vaso: nunca más de un topping", () => {
    expect(
      montaje("vaso", { cremaId: 1, toppingIds: [6, 7], liquido: null, conCrumble: true }).capas,
    ).toHaveLength(3);
  });
  test("lata con 0, 1 y 2 toppings: las tres variantes de Comunicación", () => {
    const f = (t: number[]) =>
      montaje("lata", { cremaId: 1, toppingIds: t, liquido: null, conCrumble: true }).capas.map(
        (c) => c.fraccion,
      );
    expect(f([])).toEqual([0.18, 0.45]);
    expect(f([6])).toEqual([0.17, 0.38, 0.27]);
    expect(f([6, 19])).toEqual([0.16, 0.34, 0.16, 0.16]);
  });
  test("abierta con 2 toppings", () => {
    const m = montaje("abierta", {
      cremaId: 2,
      toppingIds: [10, 22],
      liquido: null,
      conCrumble: true,
    });
    expect(m.capas.map((c) => c.fraccion)).toEqual([0.18, 0.36, 0.16, 0.16]);
  });
  test("shake: crema · 2 toppings · líquido, sin crumble", () => {
    const m = montaje("shake", {
      cremaId: 4,
      toppingIds: [40, 7],
      liquido: "matcha-vegetal",
      conCrumble: true,
    });
    expect(m.capas.map((c) => c.clave)).toEqual(["c4", "t040", "t17", "lmatcha-vegetal"]);
    expect(m.capas.map((c) => c.fraccion)).toEqual([0.3, 0.14, 0.14, 0.32]);
  });
  test("las capas se apilan de abajo arriba y llegan hasta el fondo del recipiente", () => {
    const m = montaje("lata", { cremaId: 1, toppingIds: [6, 19], liquido: null, conCrumble: true });
    const d = RECIPIENTES.lata;
    const tops = m.capas.map((c) => Math.round(c.y + m.borde));
    const esperado: number[] = [];
    let y = d.base;
    for (const a of altos("lata", [0.16, 0.34, 0.16, 0.16])) esperado.push((y -= a));
    tops.forEach((t, i) => expect(Math.abs(t - esperado[i]!)).toBeLessThanOrEqual(1));
    m.capas.forEach((c) => expect(Math.round(c.y + c.alto)).toBe(d.caja.y1));
    expect(Math.round(d.base - tops[3]!)).toBe(Math.round(0.82 * (d.base - d.tope)));
  });
  test("sin crema todavía, no se pintan toppings", () => {
    expect(
      montaje("lata", {
        cremaId: null,
        toppingIds: [6],
        liquido: null,
        conCrumble: true,
      }).capas.map((c) => c.clave),
    ).toEqual(["crumble"]);
  });
});

describe("botón de pago con datos pendientes", () => {
  test("texto en singular y plural", () => {
    expect(textoFaltan(1)).toBe("Falta 1 dato");
    expect(textoFaltan(2)).toBe("Faltan 2 datos");
    expect(textoFaltan(1, "Email")).toBe("Falta: Email");
    expect(textoFaltan(3, "Email")).toBe("Faltan 3 datos");
  });
});
