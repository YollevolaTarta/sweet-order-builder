// A3 · Genera cestas al azar con el motor (por vía) y su precio orientativo, para compararlas con el
// presupuesto real de crear_pedido_web en la réplica. Uso: bun src/lib/motor/corpus_precios.ts > corpus.json
import kitRaw from "./__fixtures__/catalogo_kit.json";
import recogidaRaw from "./__fixtures__/catalogo_recogida.json";
import qrRaw from "./__fixtures__/catalogo_qr.json";
import { leerCatalogo, type Via } from "@/lib/catalogo";
import { CATEGORIAS_TOPPING_KIT, esKitPrediseñado, reglasDe } from "@/lib/motor/reglas";
import { estadoInicial, reducir, type Accion, type Contexto } from "@/lib/motor/estado";
import { datosPedido, resumenCesta } from "@/lib/motor/pedido";
import { OPCIONES_LIQUIDO } from "@/lib/cart";

let semilla = 20261208;
const rnd = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
const uno = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]!;
const RAW = { kit: kitRaw, recogida: recogidaRaw, qr: qrRaw } as Record<string, unknown>;
const salida: unknown[] = [];
let u = 0;

for (const via of ["recogida", "qr", "kit"] as Via[]) {
  const cat = leerCatalogo(RAW[via], via)!;
  const ctx: Contexto = { reglas: reglasDe(via, cat), cat, uid: () => `c${++u}` };
  const cremas = cat.ingredientes.filter((i) => i.categoria === "crema").map((i) => i.id);
  for (let caso = 0; caso < 60; caso++) {
    let e = estadoInicial(ctx);
    const n = 1 + Math.floor(rnd() * 4);
    const run = (as: Accion[]) => {
      for (const a of as) e = reducir(e, a, ctx);
    };
    for (let k = 0; k < n; k++) {
      if (via === "kit") {
        if (rnd() < 0.4)
          run([
            { t: "kit_tipo", tipo: "prediseñado" },
            { t: "kit_pack", packId: uno(cat.packs.filter(esKitPrediseñado)).id },
          ]);
        else {
          run([{ t: "kit_tipo", tipo: "personalizado" }]);
          const tops = cat.ingredientes
            .filter((i) => CATEGORIAS_TOPPING_KIT.includes(i.categoria))
            .map((i) => i.id);
          for (let i = 0; i < 4; i++)
            run([{ t: "kit_tarta", i, cremaId: uno(cremas), toppingId: uno(tops) }]);
          run([{ t: "kit_añadir" }]);
        }
        continue;
      }
      const formato = uno(ctx.reglas.formatos) as "abierta" | "lata" | "shake";
      const modo = uno(ctx.reglas.modos);
      run([{ t: "nuevo" }, { t: "formato", formato }]);
      if (formato === "shake") run([{ t: "liquido", id: uno(OPCIONES_LIQUIDO).id }]);
      run([{ t: "modo", modo }]);
      if (modo === "personalizada") {
        run([{ t: "crema", id: uno(cremas) }]);
        const tops = cat.ingredientes.filter((i) => i.categoria !== "crema").map((i) => i.id);
        const nt = formato === "shake" ? 2 : Math.floor(rnd() * 3);
        for (let i = 0; i < 6 && e.borrador.toppingIds.length < nt; i++)
          run([{ t: "topping", id: uno(tops) }]);
      } else if (modo === "receta") run([{ t: "receta", id: uno(cat.recetas).id }]);
      else
        run([
          { t: "pack", id: uno(cat.packs.filter((p) => p.tipo_producto === "pack_tienda")).id },
        ]);
      // A6: la tarta abierta pregunta por la foto (M63)
      if (formato === "abierta") run([{ t: "foto", valor: rnd() < 0.5 }]);
      run([{ t: "añadir" }]);
    }
    const datos = datosPedido(e, ctx.reglas, { tienda: cat.tienda, ciclo: "diciembre-2026" });
    const res = resumenCesta(e, ctx.reglas, cat);
    salida.push({
      via,
      caso,
      datos,
      subtotal: res.subtotal,
      unidades: res.unidades,
      lineas: res.lineas.length,
    });
  }
}
console.log(JSON.stringify(salida));
