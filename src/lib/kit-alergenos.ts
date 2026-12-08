// A4 · Información alimentaria de /kit a partir del catálogo del kit (M60/M61): cada tarta lleva los
// alérgenos de su crema, su topping y el crumble del vaso. Si los del crumble no están declarados, la
// tarta sale con la información pendiente, como en la campaña de diciembre (T-007b).

import type { AlergenoCat, Catalogo } from "@/lib/catalogo";
import type { CampanaTarta } from "@/lib/checkout-web";
import type { KitCesta } from "@/lib/motor/estado";

const union = (...listas: AlergenoCat[][]) => {
  const m = new Map<string, AlergenoCat>();
  listas.flat().forEach((a) => m.set(a.codigo, a));
  return [...m.values()];
};

export const crumbleDeKit = (cat: Catalogo) =>
  cat.formatos.find((f) => f.formato === "vaso")?.crumble ?? null;

/** Tartas de las recetas de la oferta del kit (portada y kits prediseñados). */
export function tartasDeRecetas(cat: Catalogo): CampanaTarta[] {
  const c = crumbleDeKit(cat);
  return cat.recetas.map((r, i) => ({
    orden: i + 1,
    receta_id: r.id,
    nombre: r.nombre,
    crema: r.crema?.nombre ?? "",
    topping: r.toppings[0]?.nombre ?? "",
    descripcion: "",
    alergenos: union(r.alergenos, c?.alergenos ?? []),
    alergenos_completos: !!c?.alergenos_declarados,
  }));
}

/** Tartas de los kits de la cesta, sin repetir. Las personalizadas llevan un id negativo (no son recetas). */
export function tartasDeKits(kits: KitCesta[], cat: Catalogo): CampanaTarta[] {
  const c = crumbleDeKit(cat);
  const recetas = tartasDeRecetas(cat);
  const out = new Map<string, CampanaTarta>();
  for (const k of kits) {
    if (k.tipo === "prediseñado") {
      const p = cat.packs.find((x) => x.id === k.packId);
      for (const r of p?.recetas ?? []) {
        const t = recetas.find((x) => x.receta_id === r.id);
        if (t && !out.has(`r${r.id}`)) out.set(`r${r.id}`, t);
      }
      continue;
    }
    for (const t of k.tartas) {
      const crema = cat.ingredientes.find((i) => i.id === t.cremaId);
      const top = cat.ingredientes.find((i) => i.id === t.toppingId);
      const clave = `p${t.cremaId}-${t.toppingId}`;
      if (!crema || !top || out.has(clave)) continue;
      out.set(clave, {
        orden: out.size + 1,
        receta_id: -(out.size + 1),
        nombre: `${crema.nombre} · ${top.nombre}`,
        crema: crema.nombre,
        topping: top.nombre,
        descripcion: "",
        alergenos: union(crema.alergenos, top.alergenos, c?.alergenos ?? []),
        alergenos_completos:
          !!c?.alergenos_declarados && crema.alergenos_declarados && top.alergenos_declarados,
      });
    }
  }
  return [...out.values()].map((t, i) => ({ ...t, orden: i + 1 }));
}
