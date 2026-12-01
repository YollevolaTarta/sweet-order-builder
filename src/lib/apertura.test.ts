// Tests de apertura.ts (T-030, B4). `bun test src/lib/apertura.test.ts`
import { beforeEach, describe, expect, test } from "bun:test";
import { _vaciarCacheApertura, abiertaSegunRespuesta, consultarTiendaAbierta, fechaMadrid, tiendaAbierta } from "./apertura";

describe("fechaMadrid", () => {
  test("usa la hora de Madrid, no la UTC", () => {
    expect(fechaMadrid(new Date("2027-02-14T23:30:00Z"))).toBe("2027-02-15"); // 00:30 en Madrid (invierno)
    expect(fechaMadrid(new Date("2027-02-14T22:59:00Z"))).toBe("2027-02-14");
    expect(fechaMadrid(new Date("2027-07-14T22:30:00Z"))).toBe("2027-07-15"); // verano, UTC+2
  });
});

describe("tiendaAbierta", () => {
  const ap = "2027-02-15";
  test("sin fecha o con fecha no válida: cerrada", () => {
    for (const v of [null, undefined, "", "15/02/2027", "2027-2-15", 20270215, {}]) {
      expect(tiendaAbierta(v, new Date("2030-01-01T12:00:00Z"))).toBe(false);
    }
  });
  test("antes del día de apertura (Madrid): cerrada", () => {
    expect(tiendaAbierta(ap, new Date("2026-12-01T10:00:00Z"))).toBe(false);
    expect(tiendaAbierta(ap, new Date("2027-02-14T22:59:00Z"))).toBe(false); // 23:59 del 14 en Madrid
  });
  test("desde las 00:00 del día de apertura en Madrid: abierta", () => {
    expect(tiendaAbierta(ap, new Date("2027-02-14T23:00:00Z"))).toBe(true); // 00:00 del 15 en Madrid
    expect(tiendaAbierta(ap, new Date("2027-03-01T10:00:00Z"))).toBe(true);
  });
});

describe("abiertaSegunRespuesta", () => {
  const ahora = new Date("2027-03-01T10:00:00Z");
  test("error, sin fila, varias filas o forma rara: cerrada", () => {
    expect(abiertaSegunRespuesta({ data: null, error: { message: "x" } }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: [{ fecha_apertura: "2027-02-15" }], error: { message: "x" } }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: [], error: null }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: [{ fecha_apertura: "2027-02-15" }, { fecha_apertura: "2027-02-15" }], error: null }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: { fecha_apertura: "2027-02-15" }, error: null }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: [null], error: null }, ahora)).toBe(false);
    expect(abiertaSegunRespuesta({ data: [{}], error: null }, ahora)).toBe(false);
  });
  test("una fila con fecha ya pasada: abierta; sin fecha: cerrada", () => {
    expect(abiertaSegunRespuesta({ data: [{ fecha_apertura: "2027-02-15" }], error: null }, ahora)).toBe(true);
    expect(abiertaSegunRespuesta({ data: [{ fecha_apertura: null }], error: null }, ahora)).toBe(false);
  });
});

describe("consultarTiendaAbierta", () => {
  beforeEach(() => _vaciarCacheApertura());
  test("lee una sola vez por tienda", async () => {
    let n = 0;
    const lector = async () => (n++, { data: [{ fecha_apertura: "2000-01-01" }], error: null });
    expect(await consultarTiendaAbierta("A", lector)).toBe(true);
    expect(await consultarTiendaAbierta("A", lector)).toBe(true);
    expect(n).toBe(1);
  });
  test("si la lectura falla o lanza: cerrada y se vuelve a intentar", async () => {
    let n = 0;
    const falla = async () => (n++, { data: null, error: { message: "red" } });
    expect(await consultarTiendaAbierta("B", falla)).toBe(false);
    const lanza = async () => {
      n++;
      throw new Error("red");
    };
    expect(await consultarTiendaAbierta("B", lanza)).toBe(false);
    const bien = async () => (n++, { data: [{ fecha_apertura: "2000-01-01" }], error: null });
    expect(await consultarTiendaAbierta("B", bien)).toBe(true);
    expect(n).toBe(3);
  });
});
