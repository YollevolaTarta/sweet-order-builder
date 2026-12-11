// A4 · /kit: ciclo, recuperación T-024 con el origen «kit», información alimentaria y contenido pendiente.
import { describe, expect, test } from "bun:test";
import kitRaw from "./motor/__fixtures__/catalogo_kit.json";
import { leerCatalogo } from "@/lib/catalogo";
import { reglasDe } from "@/lib/motor/reglas";
import { estadoKit, leerCiclo } from "@/lib/ciclo";
import {
  CLAVE_LOCAL,
  borrarPorPedido,
  guardarConfigura,
  guardarKit,
  leerLocal,
  olvidarPedido,
  olvidarPorPedido,
  prepararPago,
} from "@/lib/checkout-local";
import { tartasDeKits, tartasDeRecetas } from "@/lib/kit-alergenos";
import { pendientesKit } from "@/lib/kit-contenido";

const cat = leerCatalogo(kitRaw, "kit")!;
const reglas = reglasDe("kit", cat);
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
const CICLO = {
  ok: true,
  codigo: "enero-2027",
  nombre: "Kit enero",
  fecha_envio: "2027-01-22",
  venta_desde: null,
  venta_hasta: "2027-01-20T15:00:00+00:00",
  plazo_cancelacion: "2027-01-21T15:00:00+00:00",
  cupo: 30,
  disponibles: 12,
  envio: 0,
  abierto: true,
  se_puede_comprar: true,
};

describe("Ciclo y estado de /kit", () => {
  test("lee ciclo_kit_actual y descarta respuestas no válidas", () => {
    expect(leerCiclo(CICLO)?.codigo).toBe("enero-2027");
    expect(leerCiclo({ ok: false, error: "sin_ciclo" })).toBeNull();
    expect(leerCiclo({ ...CICLO, fecha_envio: "22/01/2027" })).toBeNull();
    expect(leerCiclo({ ...CICLO, cupo: "x" })).toBeNull();
    expect(leerCiclo({ ...CICLO, disponibles: -3 })?.disponibles).toBe(0);
  });
  test("abierto, agotado, próximo y no disponible", () => {
    const c = leerCiclo(CICLO)!;
    expect(estadoKit(c, reglas)).toBe("abierto");
    expect(estadoKit({ ...c, disponibles: 0, se_puede_comprar: false }, reglas)).toBe("agotado");
    expect(estadoKit({ ...c, abierto: false, se_puede_comprar: false }, reglas)).toBe("proximo");
    expect(estadoKit(null, reglas)).toBe("no_disponible");
    expect(estadoKit(c, reglasDe("kit", { ...cat, formatos: [] }))).toBe("no_disponible"); // kit sin oferta
    expect(estadoKit(c, null)).toBe("no_disponible");
  });
});

describe("T-024 con el origen kit", () => {
  test("guarda solo el número del pedido y convive con las demás secciones", () => {
    const s = new Mem();
    guardarConfigura(s, { cesta: [], pedido: { id: 5, huella: null } }, T0);
    guardarKit(s, { pedido: { id: 9, huella: "x".repeat(64) } }, T0);
    const raw = s.getItem(CLAVE_LOCAL)!;
    expect(JSON.parse(raw).kit).toEqual({ creado: T0, pedido: { id: 9 } });
    expect(leerLocal(s, T0).configura?.pedido?.id).toBe(5);
    expect(borrarPorPedido(s, 9, T0)).toBe("kit");
    expect(leerLocal(s, T0).kit).toBeNull();
    expect(leerLocal(s, T0).configura?.pedido?.id).toBe(5);
  });
  test("olvidar el pedido del kit; caducidad a las 24 h", () => {
    const s = new Mem();
    guardarKit(s, { pedido: { id: 9, huella: null } }, T0);
    olvidarPedido(s, "kit", T0);
    expect(leerLocal(s, T0).kit).toBeNull();
    guardarKit(s, { pedido: { id: 10, huella: null } }, T0);
    olvidarPorPedido(s, 10, T0);
    expect(leerLocal(s, T0).kit).toBeNull();
    guardarKit(s, { pedido: { id: 11, huella: null } }, T0);
    expect(leerLocal(s, T0 + 24 * 3600 * 1000).kit).toBeNull();
  });
  test("estado guardado antes de A4 (sin sección kit) se lee igual", () => {
    const s = new Mem();
    s.setItem(
      CLAVE_LOCAL,
      JSON.stringify({
        v: 1,
        configura: null,
        diciembre: { creado: T0, cantidad: 1, selecciones: [[17]], pedido: null },
      }),
    );
    const e = leerLocal(s, T0);
    expect(e.kit).toBeNull();
    expect(e.diciembre?.cantidad).toBe(1);
    expect(JSON.parse(s.getItem(CLAVE_LOCAL)!)).not.toHaveProperty("kit");
  });
  test("«Pagar ahora»: crea, guarda en la sección kit y reutiliza con los mismos datos", async () => {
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
      crear: async () => ({ ok: true, pago: "pendiente", pedido_id: 100 + ++creados }),
    };
    const r1 = await prepararPago("kit", "firma-1", "a@b.es", deps);
    expect(r1).toEqual({ tipo: "pagar", pedidoId: 101 });
    expect(leerLocal(local, T0).kit?.pedido?.id).toBe(101);
    expect(await prepararPago("kit", "firma-1", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 101,
    });
    expect(creados).toBe(1);
    expect(await prepararPago("kit", "firma-2", "a@b.es", deps)).toEqual({
      tipo: "pagar",
      pedidoId: 102,
    });
    expect(leerLocal(local, T0).configura).toBeNull();
  });
});

describe("Información alimentaria del kit", () => {
  test("recetas de la oferta con el crumble del vaso", () => {
    const t = tartasDeRecetas(cat);
    expect(t.length).toBe(cat.recetas.length);
    expect(t.every((x) => x.receta_id > 0)).toBe(true);
  });
  test("kits de la cesta: recetas del prediseñado y tartas creadas, sin repetir", () => {
    const pred = cat.packs.find((p) => p.tipo_producto === "kit_casa" && p.recetas.length === 4)!;
    const crema = cat.ingredientes.find((i) => i.categoria === "crema")!;
    const top = cat.ingredientes.find((i) => i.categoria === "mermelada")!;
    const t = { cremaId: crema.id, toppingId: top.id };
    const tartas = tartasDeKits(
      [
        { uid: "a", tipo: "prediseñado", packId: pred.id },
        { uid: "b", tipo: "personalizado", tartas: [t, t, t, t] },
      ],
      cat,
    );
    expect(tartas.filter((x) => x.receta_id > 0).length).toBe(4);
    const creada = tartas.filter((x) => x.receta_id < 0);
    expect(creada).toHaveLength(1);
    expect(creada[0]!.nombre).toBe(`${crema.nombre} · ${top.nombre}`);
    const codigos = new Set(creada[0]!.alergenos.map((a) => a.codigo));
    crema.alergenos.forEach((a) => expect(codigos.has(a.codigo)).toBe(true));
  });
});

describe("Contenido de /kit", () => {
  test("lo que solo valía para diciembre queda pendiente y bloquea la publicación", () => {
    const p = pendientesKit();
    for (const x of ["Condiciones del kit", "Pregunta 2", "Pregunta 5"]) expect(p).toContain(x);
    // A10.2: el título y el subtítulo de «Elige» ya son los de Comunicación; «Entrega prevista» ya no se muestra.
    for (const x of ["Título de «Elige»", "Subtítulo de «Elige»", "Entrega prevista"])
      expect(p).not.toContain(x);
  });
});
