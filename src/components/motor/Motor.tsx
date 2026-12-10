// A3 · Motor de configuración común. Una pieza para las cuatro vías: formato → crema → toppings → cesta
// (o kits en la vía kit), con lo que permite el catálogo de la vía. Las pantallas de cada recorrido
// (A4–A7) lo montan y deciden qué pasa al continuar desde la cesta (franja, datos, pago…).
//
// Kiosko (tablets compartidas): nada se guarda en el navegador; «Empezar de nuevo» y un tiempo sin uso
// dejan la cesta limpia para el cliente siguiente. Su confirmación y cobro son los de la línea C.
//
// A10: presentación con el diseño de Comunicación (T-006): montaje por capas, animaciones de ingredientes,
// fotos y descripciones. La lógica (pasos, reglas, cesta, persistencia y acciones) es la de A3–A8.

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { euro } from "@/lib/menu";
import { almacenLocal } from "@/lib/checkout-local";
import { Recipiente } from "@/components/motor/Recipiente";
import {
  Cremas,
  Foto,
  Liquidos,
  Productos,
  Toppings,
  claseTarjeta,
  type ProductoVista,
} from "@/components/motor/piezas";
import { Boton } from "@/components/diciembre/piezas";
import { FOTO_KIT_REFERENCIA, medios } from "@/lib/medios";
import {
  aIngrediente,
  alergenosDe,
  cargarCatalogo,
  type Catalogo,
  type FormatoId,
  type Via,
} from "@/lib/catalogo";
import {
  CATEGORIAS_TOPPING_KIT,
  TARTAS_POR_KIT,
  esKitPrediseñado,
  precioBase,
  precioPack,
  precioReceta,
  reglasDe,
  type ReglasVia,
} from "@/lib/motor/reglas";
import {
  estadoInicial,
  pasoCompleto,
  pasosDe,
  reducir,
  type Accion,
  type Contexto,
  type EstadoMotor,
  type Paso,
} from "@/lib/motor/estado";
import { resumenCesta } from "@/lib/motor/pedido";
import { guardarCesta, leerCesta } from "@/lib/motor/persistencia";
import { KIOSKO_INACTIVIDAD_S, useCatalogo } from "@/lib/motor/hooks";
import { CATEGORIA_NOMBRE, FORMATO_NOMBRE, MODO_NOMBRE } from "@/lib/motor/textos";

const TITULO_PASO: Record<Paso, string> = {
  formato: "Elige el formato",
  liquido: "Elige el líquido",
  modo: "¿Qué te apetece?",
  crema: "Elige la crema",
  toppings: "Elige los toppings",
  catalogo: "Elige",
  foto: "¿Vas a querer sacar foto?",
  resumen: "Tu elección",
  cesta: "Tu cesta",
  kit_tipo: "¿Qué kit quieres?",
  kit_pack: "Elige un kit",
  kit_tartas: "Crea tus 4 tartas",
};

export type PropsMotor = {
  via: Via;
  tienda: string;
  /** Qué hacer al continuar desde la cesta (lo pone cada recorrido). Sin él, el botón no aparece. */
  onContinuar?: ((e: EstadoMotor, ctx: Contexto) => void) | undefined;
  /** Texto del botón de continuar. */
  textoContinuar?: string | undefined;
  /** Contenido extra bajo la cesta (p. ej. el aviso del kiosko). */
  pieCesta?: ReactNode | undefined;
  /** Nivel del título de cada paso: h1 si el motor es la página (QR, kiosko); h2 si va dentro de otra (/kit). */
  nivelTitulo?: "h1" | "h2" | undefined;
  /** Solo pruebas: segundos de inactividad del kiosko. */
  inactividadS?: number | undefined;
};

export function Motor({ via, tienda, ...props }: PropsMotor) {
  const { cat, error, cargando, reintentar } = useCatalogo(via, tienda);
  if (!cat)
    return (
      <div className="dic rounded-[24px] bg-white p-6 text-center" role="status">
        {error ? (
          <>
            <p className="mb-3 font-bold">No hemos podido cargar la carta.</p>
            <Boton variante="secundario" onClick={reintentar} className="h-11 px-6 text-lg">
              Reintentar
            </Boton>
          </>
        ) : (
          <p className="anim-esqueleto font-bold">{cargando ? "Cargando…" : ""}</p>
        )}
      </div>
    );
  return (
    <MotorConCatalogo key={`${via}:${tienda}`} via={via} tienda={tienda} cat={cat} {...props} />
  );
}

function MotorConCatalogo({
  via,
  cat,
  onContinuar,
  textoContinuar,
  pieCesta,
  inactividadS,
  nivelTitulo = "h1",
}: PropsMotor & { cat: Catalogo }) {
  const reglas = useMemo(() => reglasDe(via, cat), [via, cat]);
  const ctx = useMemo<Contexto>(() => ({ reglas, cat }), [reglas, cat]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const [e, dispatch] = useReducer(
    (s: EstadoMotor, a: Accion) => reducir(s, a, ctxRef.current),
    ctx,
    (c) => {
      // Cesta guardada de esta vía (nunca en el kiosko), revalidada con el catálogo actual.
      const ini = estadoInicial(c);
      const g = c.reglas.guardaEnNavegador
        ? leerCesta(almacenLocal(), c.reglas.via, Date.now())
        : null;
      if (!g) return ini;
      return reducir({ ...ini, cesta: g.cesta, kits: g.kits, paso: "cesta" }, { t: "catalogo" }, c);
    },
  );

  // Catálogo nuevo (reintento, cambio de oferta): fuera lo que ya no se puede pedir.
  useEffect(() => dispatch({ t: "catalogo" }), [cat]);

  // Guardar la cesta de esta vía (el kiosko nunca guarda).
  useEffect(() => {
    if (reglas.guardaEnNavegador) guardarCesta(almacenLocal(), via, e.cesta, e.kits, Date.now());
  }, [reglas.guardaEnNavegador, via, e.cesta, e.kits]);

  // Kiosko: tras un tiempo sin uso, cliente nuevo.
  const limite = (inactividadS ?? KIOSKO_INACTIVIDAD_S) * 1000;
  useEffect(() => {
    if (via !== "kiosko") return;
    let t = setTimeout(() => dispatch({ t: "reiniciar" }), limite);
    const tocar = () => {
      clearTimeout(t);
      t = setTimeout(() => dispatch({ t: "reiniciar" }), limite);
    };
    const eventos = ["pointerdown", "keydown", "touchstart"] as const;
    eventos.forEach((ev) => window.addEventListener(ev, tocar, { passive: true }));
    return () => {
      clearTimeout(t);
      eventos.forEach((ev) => window.removeEventListener(ev, tocar));
    };
  }, [via, limite]);

  const Titulo = nivelTitulo;
  const pasos = pasosDe(e, ctx);
  const idx = pasos.indexOf(e.paso);
  const completo = pasoCompleto(e, ctx);
  const ultimoAntesDeResumen = pasos[idx + 1] === "resumen";
  const enCesta = via === "kit" ? e.kits.length : e.cesta.length;

  return (
    <div className="dic mx-auto max-w-5xl space-y-5" data-motor={via} data-paso={e.paso}>
      <header className="flex items-center justify-between gap-3">
        {idx > 0 && e.paso !== "cesta" ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "atras" })}
            className="h-11 shrink-0 rounded-full px-2 text-[17px]"
          >
            <span aria-hidden="true">‹ </span>Atrás
          </button>
        ) : (
          <span />
        )}
        {via === "kiosko" ? (
          <Boton
            variante="secundario"
            onClick={() => dispatch({ t: "reiniciar" })}
            className="h-12 shrink-0 px-5 text-[18px]"
          >
            Empezar de nuevo
          </Boton>
        ) : e.paso !== "cesta" && enCesta > 0 ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "ir_cesta" })}
            className="relative flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-4 font-cooper text-[17px]"
          >
            Cesta ({enCesta})
          </button>
        ) : (
          <span />
        )}
      </header>
      <Titulo className="font-cooper text-[32px] leading-[1.05] lg:text-[40px]">
        {TITULO_PASO[e.paso]}
      </Titulo>

      {e.retirados > 0 && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-dic-error bg-white p-4 text-dic-error"
        >
          <p className="font-bold">
            {e.retirados === 1
              ? "Un producto de tu cesta ya no está disponible y lo hemos quitado."
              : `${e.retirados} productos de tu cesta ya no están disponibles y los hemos quitado.`}
          </p>
          <button
            type="button"
            onClick={() => dispatch({ t: "aviso_visto" })}
            className="font-bold underline"
          >
            Entendido
          </button>
        </div>
      )}

      {via === "kit" ? (
        <PasosKit e={e} ctx={ctx} dispatch={dispatch} />
      ) : (
        <PasosTarta e={e} ctx={ctx} dispatch={dispatch} />
      )}

      {!["cesta", "resumen", "kit_tipo", "kit_pack", "kit_tartas"].includes(e.paso) && (
        <Barra>
          <Boton
            disabled={!completo}
            onClick={() => dispatch({ t: "siguiente" })}
            className="h-[58px] w-full text-[24px]"
          >
            {ultimoAntesDeResumen ? "Ver mi elección" : "Siguiente"}
          </Boton>
        </Barra>
      )}

      {e.paso === "cesta" && (
        <Cesta
          e={e}
          ctx={ctx}
          reglas={reglas}
          dispatch={dispatch}
          onContinuar={onContinuar}
          textoContinuar={textoContinuar}
          pie={pieCesta}
        />
      )}
    </div>
  );
}

/** Barra fija abajo con la acción principal (como en las pantallas de Comunicación). */
function Barra({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 bg-gradient-to-t from-dic-rosa via-dic-rosa/95 to-transparent px-1 pb-3 pt-6">
      {children}
    </div>
  );
}

/** Recipiente grande sobre tarjeta blanca, con lo elegido hasta ahora. */
function Vista({ children, pie }: { children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="a10-vista rounded-[28px] bg-white px-4 pb-4 pt-3">
      {pie && (
        <p className="mx-auto mb-1 w-fit rounded-full bg-dic-rosa-claro px-4 py-1.5 text-center text-[14px]">
          {pie}
        </p>
      )}
      {children}
    </div>
  );
}

type PropsPasos = { e: EstadoMotor; ctx: Contexto; dispatch: (a: Accion) => void };

const nombreIng = (cat: Catalogo, id: number | null) =>
  id ? (cat.ingredientes.find((i) => i.id === id)?.nombre ?? "") : "";

function PasosTarta({ e, ctx, dispatch }: PropsPasos) {
  const { cat, reglas } = ctx;
  const b = e.borrador;
  const alergenos = useMemo(() => alergenosDe(cat), [cat]);
  const cremas = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria === "crema").map(aIngrediente),
    [cat],
  );
  const toppings = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria !== "crema").map(aIngrediente),
    [cat],
  );
  const formato = b.formato;
  // A5 (recogida, qué pedir primero): con la receta o el pack ya elegido, el formato enseña su precio.
  const precioEnFormato = (x: typeof b, f: FormatoId) => {
    if (f === "vaso") return null;
    const p =
      x.modo === "receta" && x.recetaId !== null
        ? precioReceta(x.recetaId, f, cat)
        : x.modo === "pack" && x.packId !== null
          ? precioPack(x.packId, f, cat)
          : null;
    return p === null ? null : euro(p);
  };
  const precioProducto = (item: {
    precio_abierta: number;
    precio_lata: number;
    precio_shake: number;
  }) =>
    formato
      ? euro(
          formato === "abierta"
            ? item.precio_abierta
            : formato === "lata"
              ? item.precio_lata
              : item.precio_shake,
        )
      : `Desde ${euro(Math.min(item.precio_lata, item.precio_shake))}`;
  const pie = [
    formato === "shake" ? null : "Crumble de galleta",
    nombreIng(cat, b.cremaId),
    ...b.toppingIds.map((t) => nombreIng(cat, t)),
  ]
    .filter(Boolean)
    .join(" + ");
  const vista = (
    <Vista pie={formato ? pie : undefined}>
      <Recipiente
        formato={formato}
        cremaId={b.cremaId}
        toppingIds={b.toppingIds}
        liquido={b.liquido}
        className="mx-auto aspect-square w-full max-w-[300px]"
      />
    </Vista>
  );

  switch (e.paso) {
    case "formato":
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {reglas.formatos
            .filter((f) => f !== "vaso")
            .map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={b.formato === f}
                onClick={() =>
                  dispatch({ t: "formato", formato: f as "abierta" | "lata" | "shake" })
                }
                className={claseTarjeta(b.formato === f)}
              >
                <Recipiente
                  formato={f}
                  conCrumble={false}
                  decorativo
                  className="mx-auto aspect-square w-full"
                />
                <span className="block font-cooper text-[22px] leading-tight">
                  {FORMATO_NOMBRE[f]}
                </span>
                <span className="block text-[15px]">
                  {precioEnFormato(b, f) ?? `Desde ${euro(precioBase(cat, f) ?? 0)}`}
                </span>
              </button>
            ))}
        </div>
      );
    case "liquido":
      return (
        <div className="space-y-4">
          {vista}
          <Liquidos value={b.liquido} onSelect={(id) => dispatch({ t: "liquido", id })} />
        </div>
      );
    case "modo": {
      const fotoModo = (m: string) =>
        m === "receta" && cat.recetas[0]
          ? medios.receta(cat.recetas[0].id)
          : m === "pack" && cat.packs[0]
            ? medios.pack(cat.packs[0].id)
            : null;
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {reglas.modos.map((m) => {
            const foto = fotoModo(m);
            return (
              <button
                key={m}
                type="button"
                aria-pressed={b.modo === m}
                onClick={() => dispatch({ t: "modo", modo: m })}
                className={claseTarjeta(b.modo === m)}
              >
                <span className="block aspect-square w-full overflow-hidden rounded-[16px] bg-dic-rosa-claro">
                  {foto ? (
                    <Foto src={foto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Recipiente
                      formato={formato}
                      cremaId={null}
                      decorativo
                      className="h-full w-full"
                    />
                  )}
                </span>
                <span className="mt-2 block font-cooper text-[22px] leading-tight">
                  {MODO_NOMBRE[m]}
                </span>
              </button>
            );
          })}
        </div>
      );
    }
    case "crema":
      return (
        <div className="space-y-5">
          {vista}
          <Cremas
            cremas={cremas}
            dic={alergenos}
            cremaId={b.cremaId ? String(b.cremaId) : null}
            onSelect={(id) => dispatch({ t: "crema", id: Number(id) })}
          />
        </div>
      );
    case "toppings":
      return (
        <div className="space-y-5">
          {vista}
          <p className="text-center text-[15px]">
            {formato === "shake" ? "Elige 2 toppings (incluidos)" : "Hasta 2 toppings"}
          </p>
          <Toppings
            toppings={toppings}
            dic={alergenos}
            toppingIds={b.toppingIds.map(String)}
            conPrecio={formato !== "shake"}
            onToggle={(id) => dispatch({ t: "topping", id: Number(id) })}
          />
        </div>
      );
    case "catalogo": {
      const recetas: ProductoVista[] =
        b.modo === "receta"
          ? cat.recetas.map((r) => ({
              id: r.id,
              nombre: r.nombre,
              descripcion: r.descripcion,
              foto: medios.receta(r.id),
              precio: precioProducto(r),
            }))
          : [];
      const packs =
        b.modo === "pack" ? cat.packs.filter((p) => p.tipo_producto === "pack_tienda") : [];
      return (
        <>
          <Productos
            id="sec-recetas"
            titulo="Recetas"
            items={recetas}
            sel={b.recetaId}
            onSelect={(id) => dispatch({ t: "receta", id })}
          />
          {[2, 4, 6].map((n) => (
            <Productos
              key={n}
              id={`sec-pack-${n}`}
              titulo={`Pack ${n}`}
              items={packs
                .filter((p) => p.tamano === n)
                .map((p) => ({
                  id: p.id,
                  nombre: p.nombre,
                  descripcion: p.descripcion,
                  foto: medios.pack(p.id),
                  precio: precioProducto(p),
                  recetas: p.recetas.map((r) => r.nombre),
                }))}
              sel={b.packId}
              onSelect={(id) => dispatch({ t: "pack", id })}
            />
          ))}
        </>
      );
    }
    case "foto":
      // A6 (M63): solo tarta abierta. Textos de la tablet actual (documento de UX, fase 4).
      return (
        <div className="space-y-4">
          {vista}
          <p className="text-center text-[15px]">Si es así, añadiremos una decoración especial</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              { v: true, label: "Sí, quiero foto", emoji: "📸" },
              { v: false, label: "No, gracias", emoji: "🙂" },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                aria-pressed={b.foto === o.v}
                onClick={() => dispatch({ t: "foto", valor: o.v })}
                className={`${claseTarjeta(b.foto === o.v)} items-center gap-2 py-5 text-center`}
              >
                <span className="text-4xl" aria-hidden="true">
                  {o.emoji}
                </span>
                <span className="font-cooper text-[22px] leading-tight">{o.label}</span>
              </button>
            ))}
          </div>
        </div>
      );
    case "resumen":
      return <Resumen e={e} ctx={ctx} dispatch={dispatch} />;
    default:
      return null;
  }
}

/** Imagen de un artículo: montaje por capas si es personalizado; foto si es receta o pack. */
function ImagenArticulo({ e, uid, className }: { e: EstadoMotor; uid: string; className: string }) {
  const it = e.cesta.find((x) => x.uid === uid);
  if (!it) return null;
  if (it.tipo === "personalizada")
    return (
      <Recipiente
        formato={it.formato}
        cremaId={it.cremaId}
        toppingIds={it.toppingIds}
        liquido={it.liquido ? `${it.extraMatcha ? "matcha-" : ""}${it.liquido}` : null}
        decorativo
        className={className}
      />
    );
  return (
    <Foto
      src={it.tipo === "receta" ? medios.receta(it.recetaId) : medios.pack(it.packId)}
      alt=""
      className={`object-cover ${className}`}
    />
  );
}

function Resumen({ e, ctx, dispatch }: PropsPasos) {
  const { cat, reglas } = ctx;
  const b = e.borrador;
  // Artículo provisional para mostrar su nombre y precio con las mismas funciones que la cesta.
  const prov = useMemo(() => {
    const st = reducir(
      { ...e, cesta: [], editando: null },
      { t: "añadir" },
      { ...ctx, uid: () => "resumen" },
    );
    return resumenCesta(st, reglas, cat);
  }, [e, ctx, reglas, cat]);
  const linea = prov.lineas[0];
  const foto =
    b.modo === "receta" && b.recetaId
      ? medios.receta(b.recetaId)
      : b.modo === "pack" && b.packId
        ? medios.pack(b.packId)
        : null;
  return (
    <div className="space-y-4 rounded-[28px] bg-white p-5">
      {foto ? (
        <Foto
          src={foto}
          alt=""
          className="mx-auto aspect-square w-full max-w-[300px] rounded-[20px] object-cover"
        />
      ) : (
        <Recipiente
          formato={b.formato}
          cremaId={b.cremaId}
          toppingIds={b.toppingIds}
          liquido={b.liquido}
          className="mx-auto aspect-square w-full max-w-[300px]"
        />
      )}
      {linea ? (
        <>
          <p className="font-cooper text-[28px] leading-tight">{linea.titulo}</p>
          {linea.detalle.length > 0 && <p className="text-[15px]">{linea.detalle.join(" · ")}</p>}
          <p className="font-cooper text-[30px]">
            {linea.precio !== null ? euro(linea.precio) : "—"}
          </p>
          <Boton onClick={() => dispatch({ t: "añadir" })} className="h-[58px] w-full text-[24px]">
            {e.editando ? "Guardar cambios" : "Añadir a la cesta"}
          </Boton>
        </>
      ) : (
        <p className="font-bold">Esta elección ya no está disponible. Vuelve atrás y elige otra.</p>
      )}
    </div>
  );
}

function PasosKit({ e, ctx, dispatch }: PropsPasos) {
  const { cat, reglas } = ctx;
  const [slot, setSlot] = useState(0);
  const alergenos = useMemo(() => alergenosDe(cat), [cat]);
  const cremas = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria === "crema").map(aIngrediente),
    [cat],
  );
  const toppings = useMemo(
    () =>
      cat.ingredientes
        .filter((i) => CATEGORIAS_TOPPING_KIT.includes(i.categoria))
        .map(aIngrediente),
    [cat],
  );
  const predis = cat.packs.filter(esKitPrediseñado);
  // «¿Sin ganas de pensar?»: recetas del kit en la oferta (crema + 1 topping). Rellenan la tarta con la misma acción.
  const rapidas = cat.recetas.filter((r) => r.crema && r.toppings.length === 1);
  const precioKit = euro(precioBase(cat, "vaso") ?? 0);

  if (e.paso === "kit_tipo")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {reglas.kit?.prediseñado && (
          <button
            type="button"
            onClick={() => dispatch({ t: "kit_tipo", tipo: "prediseñado" })}
            className={claseTarjeta(false)}
          >
            <Foto
              src={FOTO_KIT_REFERENCIA}
              alt=""
              className="aspect-square w-full rounded-[16px] object-cover"
            />
            <span className="mt-2 block font-cooper text-[24px]">Kits diseñados</span>
            <span className="block text-[15px]">4 tartas elegidas por nosotros</span>
          </button>
        )}
        {reglas.kit?.personalizado && (
          <button
            type="button"
            onClick={() => dispatch({ t: "kit_tipo", tipo: "personalizado" })}
            className={claseTarjeta(false)}
          >
            <Recipiente
              formato="vaso"
              cremaId={null}
              decorativo
              className="mx-auto aspect-square w-full max-w-[260px]"
            />
            <span className="mt-2 block font-cooper text-[24px]">Crea tu kit</span>
            <span className="block text-[15px]">4 tartas: crema + 1 topping · {precioKit}</span>
          </button>
        )}
      </div>
    );

  if (e.paso === "kit_pack")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {predis.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => dispatch({ t: "kit_pack", packId: p.id })}
            className={claseTarjeta(false)}
          >
            <Foto
              src={medios.pack(p.id)}
              alt=""
              className="aspect-square w-full rounded-[16px] object-cover"
            />
            <span className="mt-2 block font-cooper text-[24px]">{p.nombre}</span>
            {p.descripcion && <span className="block text-[14px]">{p.descripcion}</span>}
            {p.recetas.map((r) => (
              <span key={r.id} className="block text-[13px]">
                · {r.nombre}
              </span>
            ))}
            <span className="mt-2 block font-cooper text-[22px]">{precioKit}</span>
          </button>
        ))}
      </div>
    );

  if (e.paso === "kit_tartas") {
    const tartas =
      e.kitBorrador?.tartas ??
      Array.from({ length: TARTAS_POR_KIT }, () => ({ cremaId: null, toppingId: null }));
    const t = tartas[slot]!;
    const completo = pasoCompleto(e, ctx);
    const siguienteHueco = (desde: number) =>
      tartas.findIndex((x, i) => i !== desde && (!x.cremaId || !x.toppingId));
    const pie = ["Crumble de galleta", nombreIng(cat, t.cremaId), nombreIng(cat, t.toppingId)]
      .filter(Boolean)
      .join(" + ");
    return (
      <div className="space-y-5">
        <p className="font-cooper text-[26px] leading-tight">
          Tarta {slot + 1} de {TARTAS_POR_KIT}
        </p>
        <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Tartas del kit">
          {tartas.map((x, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={slot === i}
              onClick={() => setSlot(i)}
              className={`rounded-[18px] bg-white p-1.5 outline outline-[3px] ${slot === i ? "outline-dic-naranja" : "outline-transparent"}`}
            >
              <Recipiente
                formato="vaso"
                cremaId={x.cremaId}
                toppingIds={x.toppingId ? [x.toppingId] : []}
                className="mx-auto aspect-square w-full"
                decorativo
              />
              <span className="block text-center font-cooper text-[15px]">Tarta {i + 1}</span>
            </button>
          ))}
        </div>
        <Vista pie={pie}>
          <Recipiente
            formato="vaso"
            cremaId={t.cremaId}
            toppingIds={t.toppingId ? [t.toppingId] : []}
            className="mx-auto aspect-square w-full max-w-[300px]"
          />
        </Vista>
        {rapidas.length > 0 && (
          <section aria-label="Recetas para la tarta" className="rounded-[22px] bg-white p-3">
            <p className="font-cooper text-[20px]">¿Sin ganas de pensar?</p>
            <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
              {rapidas.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    dispatch({
                      t: "kit_tarta",
                      i: slot,
                      cremaId: r.crema!.id,
                      toppingId: r.toppings[0]!.id,
                    });
                    const s = siguienteHueco(slot);
                    if (s >= 0) setSlot(s);
                  }}
                  className="w-28 shrink-0 text-left"
                >
                  <Foto
                    src={medios.receta(r.id)}
                    alt=""
                    className="aspect-square w-full rounded-[14px] object-cover"
                  />
                  <span className="mt-1 block text-[12px] leading-tight">{r.nombre}</span>
                </button>
              ))}
            </div>
          </section>
        )}
        <section aria-label={`Crema de la tarta ${slot + 1}`}>
          <h2 className="mb-3 font-cooper text-[24px]">{CATEGORIA_NOMBRE["crema"]}</h2>
          <Cremas
            cremas={cremas}
            dic={alergenos}
            cremaId={t.cremaId ? String(t.cremaId) : null}
            onSelect={(id) => dispatch({ t: "kit_tarta", i: slot, cremaId: Number(id) })}
          />
        </section>
        <section aria-label={`Topping de la tarta ${slot + 1}`}>
          <Toppings
            toppings={toppings}
            dic={alergenos}
            toppingIds={t.toppingId ? [String(t.toppingId)] : []}
            conPrecio={false}
            max={1}
            onToggle={(id) => {
              dispatch({ t: "kit_tarta", i: slot, toppingId: Number(id) });
              const s = siguienteHueco(slot);
              if (t.cremaId && s >= 0) setSlot(s);
            }}
          />
        </section>
        <Barra>
          <Boton
            disabled={!completo}
            onClick={() => dispatch({ t: "kit_añadir" })}
            className="h-[58px] w-full text-[22px]"
          >
            Añadir el kit · {precioKit}
          </Boton>
        </Barra>
      </div>
    );
  }
  return null;
}

function Cesta({
  e,
  ctx,
  reglas,
  dispatch,
  onContinuar,
  textoContinuar,
  pie,
}: PropsPasos & {
  reglas: ReglasVia;
  onContinuar?: PropsMotor["onContinuar"] | undefined;
  textoContinuar?: string | undefined;
  pie?: ReactNode | undefined;
}) {
  const res = resumenCesta(e, reglas, ctx.cat);
  const vacia = res.lineas.length === 0;
  return (
    <div className="space-y-4">
      {vacia && <p className="rounded-[20px] bg-white p-5 font-bold">Tu cesta está vacía.</p>}
      <ul className="space-y-3">
        {res.lineas.map((l) => (
          <li key={l.uid} className="flex items-start gap-3 rounded-[20px] bg-white p-3">
            <span className="block size-20 shrink-0 overflow-hidden rounded-[14px] bg-dic-rosa-claro">
              {reglas.via === "kit" ? (
                <Foto src={FOTO_KIT_REFERENCIA} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagenArticulo e={e} uid={l.uid} className="h-full w-full" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-cooper text-[20px] leading-tight">{l.titulo}</p>
              {l.detalle.length > 0 && <p className="text-[13px]">{l.detalle.join(" · ")}</p>}
              <div className="mt-1 flex gap-4 text-[14px]">
                {reglas.via !== "kit" && (
                  <button
                    type="button"
                    onClick={() => dispatch({ t: "editar", uid: l.uid })}
                    className="underline"
                  >
                    Cambiar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dispatch({ t: "quitar", uid: l.uid })}
                  className="underline"
                >
                  Quitar
                </button>
              </div>
            </div>
            <span className="shrink-0 font-cooper text-[20px]">
              {l.precio !== null ? euro(l.precio) : "—"}
            </span>
          </li>
        ))}
      </ul>
      {!vacia && (
        <p className="flex justify-between rounded-[20px] bg-white px-4 py-3 font-cooper text-[26px]">
          <span>Subtotal</span>
          <span>{res.subtotal !== null ? euro(res.subtotal) : "—"}</span>
        </p>
      )}
      <button
        type="button"
        onClick={() => dispatch({ t: "nuevo" })}
        className="h-[52px] w-full rounded-full border-2 border-dashed border-dic-marron font-cooper text-[20px]"
      >
        {reglas.via === "kit" ? "Añadir otro kit" : "Añadir otro producto"}
      </button>
      {onContinuar && !vacia && (
        <Barra>
          <Boton onClick={() => onContinuar(e, ctx)} className="h-[58px] w-full text-[24px]">
            {textoContinuar ?? "Continuar"}
          </Boton>
        </Barra>
      )}
      {pie}
    </div>
  );
}
