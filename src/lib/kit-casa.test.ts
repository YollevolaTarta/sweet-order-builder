// Tests de kit-casa.ts (M54, Yo Llevo la Tarta en Casa). `bun test src/lib/kit-casa.test.ts`
import { describe, expect, test } from "bun:test";
import { MAX_KITS, completo, contar, itemCampana, quitar, restaurarKits, sumar, todosCompletos } from "./kit-casa";

const ORDEN = [17, 18, 19, 20, 21, 22]; // recetas de la campaña, en su orden
const T = 4;

describe("elegir tartas", () => {
  test("sumar respeta el orden de la campaña y permite repetir", () => {
    let k: number[] = [];
    k = sumar(k, 20, T, ORDEN);
    k = sumar(k, 17, T, ORDEN);
    k = sumar(k, 20, T, ORDEN);
    expect(k).toEqual([17, 20, 20]);
    expect(contar(k, 20)).toBe(2);
  });
  test("no pasa de 4 tartas", () => {
    let k = [17, 17, 17, 17];
    k = sumar(k, 18, T, ORDEN);
    expect(k).toEqual([17, 17, 17, 17]);
    expect(completo(k, T)).toBe(true);
  });
  test("una receta que no es del kit no se añade", () => {
    expect(sumar([17], 1, T, ORDEN)).toEqual([17]);
  });
  test("sin tartas por kit válidas (base anterior a la M54) no se añade nada", () => {
    expect(sumar([], 17, 0, ORDEN)).toEqual([]);
    expect(sumar([], 17, Number.NaN, ORDEN)).toEqual([]);
    expect(completo([], 0)).toBe(false);
  });
  test("quitar quita una sola tarta de esa receta", () => {
    expect(quitar([17, 20, 20], 20)).toEqual([17, 20]);
    expect(quitar([17], 22)).toEqual([17]);
  });
  test("todos los kits completos", () => {
    expect(todosCompletos([[17, 18, 19, 20]], T)).toBe(true);
    expect(todosCompletos([[17, 18, 19, 20], [17]], T)).toBe(false);
    expect(todosCompletos([], T)).toBe(false);
  });
});

describe("item para el servidor", () => {
  test("cantidad = número de kits y una lista por kit", () => {
    const kits = [[17, 18, 19, 20], [21, 22, 17, 17]];
    const it = itemCampana("diciembre-2026", kits);
    expect(it).toEqual({ tipo: "campana", campana: "diciembre-2026", cantidad: 2, selecciones: [[17, 18, 19, 20], [21, 22, 17, 17]] });
    (it["selecciones"] as number[][])[0]!.push(99); // es una copia
    expect(kits[0]).toEqual([17, 18, 19, 20]);
  });
  test("nunca lleva precio, envío ni total", () => {
    const it = itemCampana("diciembre-2026", [[17, 18, 19, 20]]);
    expect(Object.keys(it).sort()).toEqual(["campana", "cantidad", "selecciones", "tipo"]);
  });
});

describe("recuperar la elección guardada (T-024)", () => {
  test("vuelve igual", () => {
    expect(restaurarKits([[17, 18, 19, 20], [22, 22]], 2, ORDEN, T, 30)).toEqual([[17, 18, 19, 20], [22, 22]]);
  });
  test("quita recetas que ya no están y lo que sobra de cada kit", () => {
    expect(restaurarKits([[1, 17, 18, 19, 20, 21]], 1, ORDEN, T, 30)).toEqual([[17, 18, 19, 20]]);
  });
  test("no pasa de los kits disponibles", () => {
    expect(restaurarKits([[17], [18], [19]], 3, ORDEN, T, 2)).toEqual([[17], [18]]);
  });
  test("datos de antes de la M54 (solo cantidad): kits vacíos", () => {
    expect(restaurarKits(null, 2, ORDEN, T, 30)).toEqual([[], []]);
  });
  test("datos raros: al menos un kit vacío", () => {
    expect(restaurarKits("x", null, ORDEN, T, 30)).toEqual([[]]);
    expect(restaurarKits([["17", null]], 1, ORDEN, T, 30)).toEqual([[]]);
    expect(restaurarKits([], 0, ORDEN, T, 0)).toEqual([[]]);
  });
  test("tope técnico de kits", () => {
    expect(restaurarKits(null, 500, ORDEN, T, 500)).toHaveLength(MAX_KITS);
  });
});
