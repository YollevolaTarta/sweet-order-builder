// A3 · Pruebas del motor de configuración común (bun test). Sin red ni base: catálogos reales de la réplica
// (M60 + M61, con la oferta del kit activa y un kit prediseñado de prueba) guardados en __fixtures__.
import { describe, expect, test } from "bun:test";
import kitRaw from "./__fixtures__/catalogo_kit.json";
import recogidaRaw from "./__fixtures__/catalogo_recogida.json";
import qrRaw from "./__fixtures__/catalogo_qr.json";
import kioskoRaw from "./__fixtures__/catalogo_kiosko.json";
import { aPack, aReceta, alergenosDe, leerCatalogo, type Catalogo, type Via } from "@/lib/catalogo";
import {
  CATEGORIAS_TOPPING_KIT,
  esKitPrediseñado,
  precioKit,
  precioPersonalizada,
  reglasDe,
  validarKit,
  validarPersonalizada,
  type ReglasVia,
} from "@/lib/motor/reglas";
import {
  estadoInicial,
  pasosDe,
  reducir,
  type Accion,
  type Contexto,
  type EstadoMotor,
} from "@/lib/motor/estado";
import { datosPedido, itemServidor, resumenCesta, resumenItem } from "@/lib/motor/pedido";
import {
  CLAVE_MOTOR,
  TTL_MOTOR_MS,
  borrarCesta,
  guardarCesta,
  leerCesta,
} from "@/lib/motor/persistencia";

const RAW: Record<Via, unknown> = {
  kit: kitRaw,
  recogida: recogidaRaw,
  qr: qrRaw,
  kiosko: kioskoRaw,
};
const cat = (v: Via) => leerCatalogo(RAW[v], v)!;
let n = 0;
const ctx = (v: Via, c: Catalogo = cat(v)): Contexto => ({
  reglas: reglasDe(v, c),
  cat: c,
  uid: () => `u${++n}`,
});
const correr = (c: Contexto, acciones: Accion[], e: EstadoMotor = estadoInicial(c)) =>
  acciones.reduce((s, a) => reducir(s, a, c), e);

const crema = (c: Catalogo) => c.ingredientes.find((i) => i.categoria === "crema")!.id;
const deCat = (c: Catalogo, cats: string[]) =>
  c.ingredientes.filter((i) => cats.includes(i.categoria)).map((i) => i.id);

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

// ---------------------------------------------------------------------------------------------
describe("Catálogo", () => {
  test("lee los cuatro catálogos reales", () => {
    for (const v of ["kit", "recogida", "qr", "kiosko"] as Via[]) {
      const c = cat(v);
      expect(c.via).toBe(v);
      expect(c.tienda).toBe("Bilbao_CascoViejo");
      expect(c.ingredientes.length).toBeGreaterThan(0);
    }
    expect(cat("kit").formatos.map((f) => f.formato)).toEqual(["vaso"]);
    expect(cat("recogida").formatos.map((f) => f.formato)).toEqual(["lata", "shake"]);
    expect(cat("qr").formatos.map((f) => f.formato)).toEqual(["abierta", "lata", "shake"]);
    expect(cat("kit").formatos[0]!.precio_base).toBe(39.9);
    expect(cat("qr").formatos[0]!.precio_base).toBe(4.9);
  });
  test("rechaza respuestas de otra vía, con error o mal formadas", () => {
    expect(leerCatalogo(qrRaw, "recogida")).toBeNull();
    expect(leerCatalogo({ ok: false, error: "canal_no_valido" }, "qr")).toBeNull();
    expect(leerCatalogo(null, "qr")).toBeNull();
    expect(leerCatalogo("x", "qr")).toBeNull();
  });
  test("descarta elementos inválidos sin romper el resto", () => {
    const raw = JSON.parse(JSON.stringify(qrRaw));
    raw.formatos.push({ formato: "vaso", precio_base: -1 }, { formato: "pizza", precio_base: 3 });
    raw.ingredientes.push(
      { id: "9", nombre: "X", categoria: "crema" },
      { id: 999, nombre: "Y", categoria: "visual" },
    );
    raw.recetas.push({ id: 500, nombre: "Sin precio" });
    raw.packs.push({
      id: 14,
      nombre: "Kit personalizado",
      tamano: 4,
      tipo_producto: "kit_casa",
      precio_lata: 0,
      precio_abierta: 0,
      precio_shake: 0,
      recetas: [],
    });
    const c = leerCatalogo(raw, "qr")!;
    expect(c.formatos.length).toBe(3);
    expect(c.ingredientes.length).toBe(cat("qr").ingredientes.length);
    expect(c.recetas.length).toBe(cat("qr").recetas.length);
    expect(c.packs.some((p) => p.id === 14)).toBe(false); // el pack técnico (sin recetas) nunca se ofrece
  });
  test("adaptadores a los tipos actuales de pantalla", () => {
    const c = cat("qr");
    const r = aReceta(c.recetas[0]!, c.tienda);
    expect(r.receta_id).toBe(c.recetas[0]!.id);
    expect(r.crema_id).toBe(c.recetas[0]!.crema!.id);
    const p = aPack(c.packs[0]!, c);
    expect(p.pack_recetas.length).toBe(c.packs[0]!.recetas.length);
    expect(Object.keys(alergenosDe(c)).length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------------------------
describe("Reglas por vía", () => {
  test("formatos, modos, confirmación, entrega y navegador", () => {
    const k = reglasDe("kit", cat("kit"));
    expect(k.formatos).toEqual(["vaso"]);
    expect(k.modos).toEqual([]);
    expect(k.kit).toEqual({ prediseñado: true, personalizado: true });
    expect(k.entrega).toBe("envio");
    const r = reglasDe("recogida", cat("recogida"));
    expect(r.formatos).toEqual(["lata", "shake"]);
    // A5 (Dirección): en recogida, primero los packs; después recetas y «Crea tu tarta», y antes que el formato.
    expect(r.modos).toEqual(["pack", "receta", "personalizada"]);
    expect(r.modoPrimero).toBe(true);
    expect(r.entrega).toBe("recoger");
    const q = reglasDe("qr", cat("qr"));
    expect(q.formatos).toEqual(["abierta", "lata", "shake"]);
    expect(q.modos).toEqual(["personalizada", "receta", "pack"]); // QR y kiosko como en A3 (A6, A7)
    expect(q.modoPrimero).toBe(false);
    const ki = reglasDe("kiosko", cat("kiosko"));
    expect(ki.confirmacion).toBe("linea_c");
    expect(ki.guardaEnNavegador).toBe(false);
    expect(reglasDe("qr", cat("qr")).confirmacion).toBe("servidor");
  });
  test("la matriz manda aunque el catálogo traiga un formato de más", () => {
    const raw = JSON.parse(JSON.stringify(recogidaRaw));
    raw.formatos.push(
      { formato: "abierta", orden: 9, precio_base: 4.9 },
      { formato: "vaso", orden: 10, precio_base: 39.9 },
    );
    expect(reglasDe("recogida", leerCatalogo(raw, "recogida")!).formatos).toEqual([
      "lata",
      "shake",
    ]);
  });
  test("sin catálogo, nada que ofrecer", () => {
    const r = reglasDe("qr", null);
    expect(r.formatos).toEqual([]);
    expect(r.modos).toEqual([]);
  });
  test("personalizada: crema, 0–2 toppings, shake con 2 y líquido", () => {
    const c = cat("recogida");
    const R = reglasDe("recogida", c);
    const t = deCat(c, ["mermelada", "frutos_secos", "mousse"]);
    const ok = {
      formato: "lata" as const,
      cremaId: crema(c),
      toppingIds: [t[0]!],
      liquido: null,
      extraMatcha: false,
    };
    expect(validarPersonalizada(ok, R, c)).toBeNull();
    expect(validarPersonalizada({ ...ok, toppingIds: [] }, R, c)).toBeNull();
    expect(validarPersonalizada({ ...ok, toppingIds: t.slice(0, 3) }, R, c)).toBe(
      "composicion_no_valida",
    );
    expect(validarPersonalizada({ ...ok, toppingIds: [t[0]!, t[0]!] }, R, c)).toBe(
      "composicion_no_valida",
    );
    expect(validarPersonalizada({ ...ok, cremaId: t[0]! }, R, c)).toBe("producto_no_disponible");
    expect(validarPersonalizada({ ...ok, formato: "abierta" }, R, c)).toBe("formato_no_valido");
    expect(validarPersonalizada({ ...ok, formato: "shake" }, R, c)).toBe("composicion_no_valida");
    expect(
      validarPersonalizada(
        { ...ok, formato: "shake", toppingIds: t.slice(0, 2), liquido: "leche" },
        R,
        c,
      ),
    ).toBeNull();
    expect(validarPersonalizada({ ...ok, liquido: "leche" }, R, c)).toBe("composicion_no_valida");
  });
  test("kit: 4 tartas de crema + 1 topping (mermelada o fruto de cáscara), nunca mousse", () => {
    const c = cat("kit");
    const R = reglasDe("kit", c);
    expect(c.ingredientes.some((i) => i.categoria === "mousse")).toBe(false);
    const top = deCat(c, CATEGORIAS_TOPPING_KIT)[0]!;
    const t = { cremaId: crema(c), toppingId: top };
    expect(validarKit({ tipo: "personalizado", tartas: [t, t, t, t] }, R, c)).toBeNull();
    expect(validarKit({ tipo: "personalizado", tartas: [t, t, t] }, R, c)).toBe(
      "seleccion_no_valida",
    );
    expect(
      validarKit(
        { tipo: "personalizado", tartas: [t, t, t, { cremaId: top, toppingId: top }] },
        R,
        c,
      ),
    ).toBe("producto_no_disponible");
    expect(
      validarKit(
        { tipo: "personalizado", tartas: [t, t, t, { cremaId: crema(c), toppingId: 19 }] },
        R,
        c,
      ),
    ).toBe("producto_no_disponible"); // mousse
    const pred = c.packs.find(esKitPrediseñado)!;
    expect(validarKit({ tipo: "prediseñado", packId: pred.id }, R, c)).toBeNull();
    expect(validarKit({ tipo: "prediseñado", packId: 13 }, R, c)).toBe("producto_no_disponible"); // pack de 6 recetas (diciembre)
    expect(validarKit({ tipo: "prediseñado", packId: 14 }, R, c)).toBe("producto_no_disponible"); // pack técnico
    expect(precioKit({ tipo: "personalizado", tartas: [t, t, t, t] }, c)).toBe(39.9);
    expect(precioKit({ tipo: "prediseñado", packId: pred.id }, c)).toBe(39.9); // M62: precio único aunque el pack de la réplica tenga otro
  });
  test("precio orientativo = fórmula del servidor", () => {
    const c = cat("qr");
    const [a, b] = deCat(c, ["mermelada", "frutos_secos"]);
    const pa = c.ingredientes.find((i) => i.id === a)!.precio;
    const pb = c.ingredientes.find((i) => i.id === b)!.precio;
    expect(
      precioPersonalizada(
        {
          formato: "abierta",
          cremaId: crema(c),
          toppingIds: [a!, b!],
          liquido: null,
          extraMatcha: false,
        },
        c,
      ),
    ).toBe(Math.round((4.9 + pa + pb) * 100) / 100);
    expect(
      precioPersonalizada(
        {
          formato: "shake",
          cremaId: crema(c),
          toppingIds: [a!, b!],
          liquido: "leche",
          extraMatcha: true,
        },
        c,
      ),
    ).toBe(7.5);
  });
});

// ---------------------------------------------------------------------------------------------
describe("Estado del motor", () => {
  test("recogida (A5): primero qué pedir, packs delante; pack → formato → resumen", () => {
    const c = ctx("recogida");
    let e = estadoInicial(c);
    expect(e.paso).toBe("modo");
    expect(reducir(e, { t: "siguiente" }, c).paso).toBe("modo"); // sin elegir no avanza
    const p = c.cat.packs.find((x) => x.tipo_producto === "pack_tienda")!.id;
    e = correr(c, [{ t: "modo", modo: "pack" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("catalogo");
    e = correr(c, [{ t: "pack", id: p }, { t: "siguiente" }], e);
    expect(e.paso).toBe("formato");
    expect(pasosDe(e, c)).toEqual(["modo", "catalogo", "formato", "resumen", "cesta"]);
    e = correr(c, [{ t: "formato", formato: "lata" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("resumen");
    expect(correr(c, [{ t: "atras" }, { t: "atras" }], e).paso).toBe("catalogo");
    e = correr(c, [{ t: "añadir" }], e);
    expect(e.cesta[0]).toMatchObject({ tipo: "pack", formato: "lata", packId: p });
    expect(correr(c, [{ t: "nuevo" }], e).paso).toBe("modo");
  });
  test("recogida: «Crea tu tarta» en shake; atrás; añadir", () => {
    const c = ctx("recogida");
    let e = correr(c, [{ t: "modo", modo: "personalizada" }, { t: "siguiente" }]);
    expect(e.paso).toBe("formato");
    expect(reducir(e, { t: "siguiente" }, c).paso).toBe("formato"); // sin formato no avanza
    e = correr(c, [{ t: "formato", formato: "shake" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("liquido");
    e = correr(c, [{ t: "liquido", id: "matcha-vegetal" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("crema");
    expect(pasosDe(e, c)).toEqual([
      "modo",
      "formato",
      "liquido",
      "crema",
      "toppings",
      "resumen",
      "cesta",
    ]);
    const tops = deCat(c.cat, ["mermelada", "frutos_secos", "mousse"]);
    e = correr(
      c,
      [
        { t: "crema", id: crema(c.cat) },
        { t: "siguiente" },
        { t: "topping", id: tops[0]! },
        { t: "siguiente" },
      ],
      e,
    );
    expect(e.paso).toBe("toppings"); // shake: exactamente 2
    e = correr(
      c,
      [
        { t: "topping", id: tops[1]! },
        { t: "topping", id: tops[2]! },
      ],
      e,
    );
    expect(e.borrador.toppingIds.length).toBe(2); // el tercero no entra
    e = correr(c, [{ t: "siguiente" }], e);
    expect(e.paso).toBe("resumen");
    expect(correr(c, [{ t: "atras" }], e).paso).toBe("toppings");
    e = correr(c, [{ t: "añadir" }], e);
    expect(e.paso).toBe("cesta");
    expect(e.cesta).toHaveLength(1);
    expect(e.cesta[0]).toMatchObject({
      tipo: "personalizada",
      formato: "shake",
      liquido: "vegetal",
      extraMatcha: true,
    });
  });
  test("QR: formato primero, como en A3", () => {
    const c = ctx("qr");
    let e = estadoInicial(c);
    expect(e.paso).toBe("formato");
    e = correr(c, [{ t: "formato", formato: "abierta" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("modo");
    e = correr(c, [{ t: "modo", modo: "personalizada" }], e);
    // A6: la tarta abierta pregunta por la foto antes del resumen
    expect(pasosDe(e, c)).toEqual([
      "formato",
      "modo",
      "crema",
      "toppings",
      "foto",
      "resumen",
      "cesta",
    ]);
    e = correr(c, [{ t: "formato", formato: "lata" }], e);
    expect(pasosDe(e, c)).toEqual(["formato", "modo", "crema", "toppings", "resumen", "cesta"]);
  });
  test("A6 · foto: solo en la tarta abierta; obligatoria para añadir; viaja al pedido; no cambia el precio", () => {
    const c = ctx("qr");
    const r = c.cat.recetas[0]!.id;
    let e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: r },
      { t: "añadir" },
    ]);
    expect(e.cesta).toHaveLength(0); // sin contestar a la foto no se añade
    e = correr(c, [{ t: "siguiente" }, { t: "siguiente" }, { t: "siguiente" }], e);
    expect(e.paso).toBe("foto");
    expect(reducir(e, { t: "siguiente" }, c).paso).toBe("foto");
    e = correr(c, [{ t: "foto", valor: true }, { t: "siguiente" }, { t: "añadir" }], e);
    expect(e.cesta[0]).toMatchObject({ tipo: "receta", formato: "abierta", foto: true });
    expect(itemServidor(e.cesta[0]!)).toEqual({
      tipo: "receta",
      formato: "abierta",
      receta_id: r,
      foto: true,
    });
    expect(resumenItem(e.cesta[0]!, c.cat).detalle).toContain("Decoración: Sí");
    // En lata la foto no existe: ni se puede marcar ni viaja
    let l = correr(c, [
      { t: "formato", formato: "lata" },
      { t: "foto", valor: true },
    ]);
    expect(l.borrador.foto).toBeNull();
    l = correr(c, [{ t: "modo", modo: "receta" }, { t: "receta", id: r }, { t: "añadir" }], l);
    expect(itemServidor(l.cesta[0]!)).toEqual({ tipo: "receta", formato: "lata", receta_id: r });
    // Pasar de abierta a lata borra la respuesta; editar una abierta la conserva
    const m = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "foto", valor: true },
      { t: "formato", formato: "lata" },
      { t: "formato", formato: "abierta" },
    ]);
    expect(m.borrador.foto).toBeNull();
    const ed = correr(c, [{ t: "editar", uid: e.cesta[0]!.uid }], e);
    expect(ed.borrador.foto).toBe(true);
    const sinFoto = correr(
      c,
      [{ t: "editar", uid: e.cesta[0]!.uid }, { t: "foto", valor: false }, { t: "añadir" }],
      e,
    );
    expect(resumenCesta(sinFoto, c.reglas, c.cat).subtotal).toBe(
      resumenCesta(e, c.reglas, c.cat).subtotal,
    );
  });
  test("cambiar de shake a lata quita el líquido", () => {
    const c = ctx("recogida");
    const e = correr(c, [
      { t: "formato", formato: "shake" },
      { t: "liquido", id: "leche" },
      { t: "formato", formato: "lata" },
    ]);
    expect(e.borrador.liquido).toBeNull();
  });
  test("receta y pack; editar y quitar de la cesta", () => {
    const c = ctx("qr");
    const r = c.cat.recetas[0]!.id;
    const p = c.cat.packs[0]!.id;
    let e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: r },
      { t: "foto", valor: true },
      { t: "añadir" },
    ]);
    e = correr(
      c,
      [
        { t: "nuevo" },
        { t: "formato", formato: "lata" },
        { t: "modo", modo: "pack" },
        { t: "pack", id: p },
        { t: "añadir" },
      ],
      e,
    );
    expect(e.cesta.map((i) => i.tipo)).toEqual(["receta", "pack"]);
    const uid = e.cesta[0]!.uid;
    e = correr(c, [{ t: "editar", uid }, { t: "formato", formato: "lata" }, { t: "añadir" }], e);
    expect(e.cesta).toHaveLength(2);
    expect(e.cesta[0]).toMatchObject({ uid, formato: "lata" });
    e = correr(c, [{ t: "quitar", uid }], e);
    expect(e.cesta).toHaveLength(1);
  });
  test("no se puede elegir lo que la vía no tiene", () => {
    const c = ctx("recogida");
    const e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "crema", id: 6 },
    ]);
    expect(e.borrador.formato).toBeNull();
    expect(e.borrador.cremaId).toBeNull();
    const k = ctx("kit");
    expect(correr(k, [{ t: "modo", modo: "receta" }]).borrador.modo).toBeNull();
  });
  test("kit: prediseñado y personalizado, mezclados, máximo 30", () => {
    const c = ctx("kit");
    let e = estadoInicial(c);
    expect(e.paso).toBe("kit_tipo");
    const pred = c.cat.packs.find(esKitPrediseñado)!.id;
    e = correr(
      c,
      [
        { t: "kit_tipo", tipo: "prediseñado" },
        { t: "kit_pack", packId: pred },
      ],
      e,
    );
    expect(e.kits).toHaveLength(1);
    const top = deCat(c.cat, CATEGORIAS_TOPPING_KIT)[0]!;
    e = correr(c, [{ t: "nuevo" }, { t: "kit_tipo", tipo: "personalizado" }], e);
    expect(e.paso).toBe("kit_tartas");
    for (let i = 0; i < 3; i++)
      e = reducir(e, { t: "kit_tarta", i, cremaId: crema(c.cat), toppingId: top }, c);
    expect(reducir(e, { t: "kit_añadir" }, c).kits).toHaveLength(1); // 3 de 4: no entra
    e = correr(
      c,
      [{ t: "kit_tarta", i: 3, cremaId: crema(c.cat), toppingId: top }, { t: "kit_añadir" }],
      e,
    );
    expect(e.kits.map((k) => k.tipo)).toEqual(["prediseñado", "personalizado"]);
    for (let i = 0; i < 40; i++) e = reducir(e, { t: "kit_pack", packId: pred }, c);
    expect(e.kits).toHaveLength(30);
  });
  test("catálogo nuevo: se retira lo que ya no se puede pedir y se avisa", () => {
    const c = ctx("qr");
    const r = c.cat.recetas[0]!.id;
    const e = correr(c, [
      { t: "formato", formato: "lata" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: r },
      { t: "añadir" },
    ]);
    const raw = JSON.parse(JSON.stringify(qrRaw));
    raw.recetas = raw.recetas.filter((x: { id: number }) => x.id !== r);
    const c2 = ctx("qr", leerCatalogo(raw, "qr")!);
    const e2 = reducir(e, { t: "catalogo" }, c2);
    expect(e2.cesta).toHaveLength(0);
    expect(e2.retirados).toBe(1);
    expect(reducir(e2, { t: "aviso_visto" }, c2).retirados).toBe(0);
  });
  test("kiosko: «reiniciar» deja la cesta limpia (cliente nuevo)", () => {
    const c = ctx("kiosko");
    const r = c.cat.recetas[0]!.id;
    const e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: r },
      { t: "añadir" },
      { t: "reiniciar" },
    ]);
    expect(e.cesta).toHaveLength(0);
    expect(e.borrador).toEqual(estadoInicial(c).borrador);
    expect(e.paso).toBe("formato");
  });
});

// ---------------------------------------------------------------------------------------------
describe("Petición al servidor", () => {
  const conf = { tienda: "Bilbao_CascoViejo" };
  test("recogida y QR envían la vía e identificadores, nunca precios", () => {
    const c = ctx("recogida");
    const tops = deCat(c.cat, ["mermelada", "frutos_secos"]);
    const e = correr(c, [
      { t: "formato", formato: "shake" },
      { t: "liquido", id: "matcha-leche" },
      { t: "modo", modo: "personalizada" },
      { t: "crema", id: crema(c.cat) },
      { t: "topping", id: tops[0]! },
      { t: "topping", id: tops[1]! },
      { t: "añadir" },
    ]);
    const d = datosPedido(e, c.reglas, { ...conf, franja: "2027-02-10T17:00:00+01:00" })!;
    expect(d).toEqual({
      store_id: "Bilbao_CascoViejo",
      via: "recogida",
      franja: "2027-02-10T17:00:00+01:00",
      items: [
        {
          tipo: "personalizada",
          formato: "shake",
          crema_id: crema(c.cat),
          topping_ids: [tops[0], tops[1]],
          liquido: "leche",
          extra_matcha: true,
        },
      ],
    });
    expect(JSON.stringify(d)).not.toContain("precio");
  });
  test("kit: un artículo con el ciclo y los kits", () => {
    const c = ctx("kit");
    const pred = c.cat.packs.find(esKitPrediseñado)!.id;
    const e = correr(c, [
      { t: "kit_tipo", tipo: "prediseñado" },
      { t: "kit_pack", packId: pred },
    ]);
    expect(datosPedido(e, c.reglas, conf)).toBeNull(); // sin ciclo no hay pedido
    expect(
      datosPedido(e, c.reglas, { ...conf, ciclo: "enero-2027", fechaEnvioEsperada: "2027-01-22" }),
    ).toEqual({
      store_id: "Bilbao_CascoViejo",
      via: "kit",
      fecha_envio_esperada: "2027-01-22",
      items: [{ tipo: "kit", ciclo: "enero-2027", kits: [{ pack_id: pred }] }],
    });
  });
  test("kiosko: nunca llama a crear_pedido_web (línea C)", () => {
    const c = ctx("kiosko");
    const e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: c.cat.recetas[0]!.id },
      { t: "foto", valor: false },
      { t: "añadir" },
    ]);
    expect(e.cesta).toHaveLength(1);
    expect(datosPedido(e, c.reglas, conf)).toBeNull();
  });
  test("resumen de la cesta con precios del catálogo", () => {
    const c = ctx("qr");
    const r = c.cat.recetas[0]!;
    const p = c.cat.packs[0]!;
    const e = correr(c, [
      { t: "formato", formato: "abierta" },
      { t: "modo", modo: "receta" },
      { t: "receta", id: r.id },
      { t: "foto", valor: false },
      { t: "añadir" },
      { t: "nuevo" },
      { t: "formato", formato: "lata" },
      { t: "modo", modo: "pack" },
      { t: "pack", id: p.id },
      { t: "añadir" },
    ]);
    const res = resumenCesta(e, c.reglas, c.cat);
    expect(res.subtotal).toBe(Math.round((r.precio_abierta + p.precio_lata) * 100) / 100);
    expect(res.unidades).toBe(1 + p.tamano);
  });
});

// ---------------------------------------------------------------------------------------------
describe("Cesta guardada por vía", () => {
  const ahora = 1_800_000_000_000;
  const item = {
    uid: "a",
    tipo: "receta" as const,
    formato: "lata" as const,
    recetaId: 1,
    liquido: null,
    extraMatcha: false,
  };
  test("una sección por vía, sin mezclar", () => {
    const s = new Mem();
    guardarCesta(s, "recogida", [item], [], ahora);
    guardarCesta(s, "kit", [], [{ uid: "k", tipo: "prediseñado", packId: 9 }], ahora);
    expect(leerCesta(s, "recogida", ahora)!.cesta).toEqual([item]);
    expect(leerCesta(s, "kit", ahora)!.kits).toHaveLength(1);
    expect(leerCesta(s, "qr", ahora)).toBeNull();
    borrarCesta(s, "recogida", ahora);
    expect(leerCesta(s, "recogida", ahora)).toBeNull();
    expect(leerCesta(s, "kit", ahora)).not.toBeNull();
  });
  test("kiosko: nunca guarda ni lee nada (tablets compartidas)", () => {
    const s = new Mem();
    guardarCesta(s, "kiosko", [item], [], ahora);
    expect(s.m.size).toBe(0);
    s.setItem(
      CLAVE_MOTOR,
      JSON.stringify({ v: 1, kiosko: { creado: ahora, cesta: [item], kits: [] } }),
    );
    expect(leerCesta(s, "kiosko", ahora)).toBeNull();
  });
  test("sin datos personales ni precios; caduca a las 24 h; descarta lo corrupto", () => {
    const s = new Mem();
    guardarCesta(s, "qr", [item], [], ahora);
    const raw = s.getItem(CLAVE_MOTOR)!;
    expect(raw).not.toMatch(/precio|email|nombre|telefono/);
    expect(leerCesta(s, "qr", ahora + TTL_MOTOR_MS)).toBeNull();
    s.setItem(CLAVE_MOTOR, "{no es json");
    expect(leerCesta(s, "qr", ahora)).toBeNull();
    s.setItem(
      CLAVE_MOTOR,
      JSON.stringify({
        v: 1,
        qr: {
          creado: ahora,
          cesta: [
            { ...item, formato: "vaso" },
            { uid: "b", tipo: "personalizada", formato: "lata", cremaId: 1, toppingIds: [1, 2, 3] },
            item,
          ],
          kits: [],
        },
      }),
    );
    expect(leerCesta(s, "qr", ahora)!.cesta).toEqual([item]);
  });
  test("no toca la recuperación del pago de T-024", () => {
    const s = new Mem();
    s.setItem("yllt_checkout_v1", '{"v":1}');
    guardarCesta(s, "recogida", [item], [], ahora);
    borrarCesta(s, "recogida", ahora);
    expect(s.getItem("yllt_checkout_v1")).toBe('{"v":1}');
  });
  test("almacenamiento bloqueado: el motor sigue sin recuperar", () => {
    const roto = {
      getItem: () => {
        throw new Error("x");
      },
      setItem: () => {
        throw new Error("x");
      },
      removeItem: () => {
        throw new Error("x");
      },
    };
    expect(() => guardarCesta(roto, "qr", [item], [], ahora)).not.toThrow();
    expect(leerCesta(roto, "qr", ahora)).toBeNull();
    expect(leerCesta(null, "qr", ahora)).toBeNull();
  });
});

// Reglas usadas por TS (evita imports sin uso en algunos entornos)
export type _R = ReglasVia;

describe("Resumen del kit", () => {
  test("agrupa las tartas repetidas", async () => {
    const { agruparTartas } = await import("@/lib/motor/pedido");
    expect(agruparTartas(["A", "B", "A", "A"])).toEqual(["3 × A", "B"]);
  });
});
