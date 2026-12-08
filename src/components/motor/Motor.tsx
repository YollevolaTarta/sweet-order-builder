// A3 · Motor de configuración común. Una pieza para las cuatro vías: formato → crema → toppings → cesta
// (o kits en la vía kit), con lo que permite el catálogo de la vía. Las pantallas de cada recorrido
// (A4–A7) lo montan y deciden qué pasa al continuar desde la cesta (franja, datos, pago…).
//
// Kiosko (tablets compartidas): nada se guarda en el navegador; «Empezar de nuevo» y un tiempo sin uso
// dejan la cesta limpia para el cliente siguiente. Su confirmación y cobro son los de la línea C.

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
import {
  CatalogoPicker,
  CremaLista,
  LiquidoPicker,
  ToppingsLista,
} from "@/components/configurator-parts";
import { Recipiente } from "@/components/motor/Recipiente";
import { colorFor } from "@/lib/ingredientes";
import {
  aIngrediente,
  aPack,
  aReceta,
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
      <div className="card-soft p-5 text-center" role="status">
        {error ? (
          <>
            <p className="mb-3 font-extrabold">No hemos podido cargar la carta.</p>
            <button
              type="button"
              onClick={reintentar}
              className="rounded-full bg-primary px-5 py-2 font-black text-primary-foreground"
            >
              Reintentar
            </button>
          </>
        ) : (
          <p className="font-bold text-muted-foreground">{cargando ? "Cargando…" : ""}</p>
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

  return (
    <div className="mx-auto max-w-3xl space-y-5" data-motor={via} data-paso={e.paso}>
      <header className="flex items-center justify-between gap-3">
        {idx > 0 && e.paso !== "cesta" ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "atras" })}
            className="rounded-full border px-4 py-2 font-black"
          >
            Atrás
          </button>
        ) : (
          <span />
        )}
        <Titulo className="text-2xl font-black">{TITULO_PASO[e.paso]}</Titulo>
        {via === "kiosko" ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "reiniciar" })}
            className="rounded-full border px-4 py-2 font-black"
          >
            Empezar de nuevo
          </button>
        ) : e.paso !== "cesta" && (e.cesta.length > 0 || e.kits.length > 0) ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "ir_cesta" })}
            className="rounded-full border px-4 py-2 font-black"
          >
            Cesta ({via === "kit" ? e.kits.length : e.cesta.length})
          </button>
        ) : (
          <span />
        )}
      </header>

      {e.retirados > 0 && (
        <div role="alert" className="card-soft flex items-center justify-between gap-3 p-4">
          <p className="font-bold">
            {e.retirados === 1
              ? "Un producto de tu cesta ya no está disponible y lo hemos quitado."
              : `${e.retirados} productos de tu cesta ya no están disponibles y los hemos quitado.`}
          </p>
          <button
            type="button"
            onClick={() => dispatch({ t: "aviso_visto" })}
            className="font-black underline"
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
        <button
          type="button"
          disabled={!completo}
          onClick={() => dispatch({ t: "siguiente" })}
          className="w-full rounded-full bg-primary py-4 text-lg font-black text-primary-foreground disabled:opacity-40"
        >
          {ultimoAntesDeResumen ? "Ver mi elección" : "Siguiente"}
        </button>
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

type PropsPasos = { e: EstadoMotor; ctx: Contexto; dispatch: (a: Accion) => void };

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
  const recetas = useMemo(() => cat.recetas.map((r) => aReceta(r, cat.tienda)), [cat]);
  const packs = useMemo(
    () => cat.packs.filter((p) => p.tipo_producto === "pack_tienda").map((p) => aPack(p, cat)),
    [cat],
  );
  const colores = b.toppingIds.map((id) => colorFor(String(id)));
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

  switch (e.paso) {
    case "formato":
      return (
        <div className="grid gap-3 sm:grid-cols-3">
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
                className={`card-soft p-4 text-left ${b.formato === f ? "card-selected" : ""}`}
              >
                <Recipiente formato={f} crema={null} className="mx-auto h-28 w-28" />
                <span className="block text-lg font-black">{FORMATO_NOMBRE[f]}</span>
                <span className="block font-bold text-muted-foreground">
                  {precioEnFormato(b, f) ?? `Desde ${euro(precioBase(cat, f) ?? 0)}`}
                </span>
              </button>
            ))}
        </div>
      );
    case "liquido":
      return <LiquidoPicker value={b.liquido} onSelect={(id) => dispatch({ t: "liquido", id })} />;
    case "modo":
      return (
        <div className="grid gap-3 sm:grid-cols-3">
          {reglas.modos.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={b.modo === m}
              onClick={() => dispatch({ t: "modo", modo: m })}
              className={`card-soft p-4 text-lg font-black ${b.modo === m ? "card-selected" : ""}`}
            >
              {MODO_NOMBRE[m]}
            </button>
          ))}
        </div>
      );
    case "crema":
      return (
        <div className="space-y-4">
          <Recipiente
            formato={formato}
            crema={b.cremaId ? colorFor(String(b.cremaId)) : null}
            className="mx-auto h-36 w-36"
          />
          <CremaLista
            creams={cremas}
            allergensByCode={alergenos}
            creamId={b.cremaId ? String(b.cremaId) : null}
            onSelect={(id) => dispatch({ t: "crema", id: Number(id) })}
          />
        </div>
      );
    case "toppings":
      return (
        <div className="space-y-4">
          <Recipiente
            formato={formato}
            crema={b.cremaId ? colorFor(String(b.cremaId)) : null}
            toppings={colores}
            className="mx-auto h-36 w-36"
          />
          <p className="text-center font-bold text-muted-foreground">
            {formato === "shake" ? "Elige 2 toppings (incluidos)" : "Hasta 2 toppings"}
          </p>
          <ToppingsLista
            toppings={toppings}
            allergensByCode={alergenos}
            toppingIds={b.toppingIds.map(String)}
            isShake={formato === "shake"}
            onToggle={(id) => dispatch({ t: "topping", id: Number(id) })}
          />
        </div>
      );
    case "catalogo":
      return (
        <CatalogoPicker
          recetas={b.modo === "receta" ? recetas : []}
          packs={b.modo === "pack" ? packs : []}
          formato={formato}
          recetaId={b.recetaId}
          packId={b.packId}
          onSelectReceta={(id) => dispatch({ t: "receta", id })}
          onSelectPack={(id) => dispatch({ t: "pack", id })}
        />
      );
    case "foto":
      // A6 (M63): solo tarta abierta. Textos de la tablet actual (documento de UX, fase 4).
      return (
        <div className="space-y-4">
          <p className="text-center font-bold text-muted-foreground">
            Si es así, añadiremos una decoración especial
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { v: true, label: "Sí, quiero foto", emoji: "📸" },
              { v: false, label: "No, gracias", emoji: "🙂" },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                aria-pressed={b.foto === o.v}
                onClick={() => dispatch({ t: "foto", valor: o.v })}
                className={`card-soft flex items-center gap-4 p-5 text-left ${b.foto === o.v ? "card-selected" : ""}`}
              >
                <span className="text-3xl" aria-hidden="true">
                  {o.emoji}
                </span>
                <span className="text-xl font-black">{o.label}</span>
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
  return (
    <div className="card-soft space-y-3 p-5">
      <Recipiente
        formato={b.formato}
        crema={b.cremaId ? colorFor(String(b.cremaId)) : null}
        toppings={b.toppingIds.map((id) => colorFor(String(id)))}
        className="mx-auto h-40 w-40"
      />
      {linea ? (
        <>
          <p className="text-xl font-black">{linea.titulo}</p>
          {linea.detalle.length > 0 && (
            <p className="font-bold text-muted-foreground">{linea.detalle.join(" · ")}</p>
          )}
          <p className="text-2xl font-black">{linea.precio !== null ? euro(linea.precio) : "—"}</p>
          <button
            type="button"
            onClick={() => dispatch({ t: "añadir" })}
            className="w-full rounded-full bg-primary py-4 text-lg font-black text-primary-foreground"
          >
            {e.editando ? "Guardar cambios" : "Añadir a la cesta"}
          </button>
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

  if (e.paso === "kit_tipo")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {reglas.kit?.prediseñado && (
          <button
            type="button"
            onClick={() => dispatch({ t: "kit_tipo", tipo: "prediseñado" })}
            className="card-soft p-5 text-left"
          >
            <span className="block text-lg font-black">Kits diseñados</span>
            <span className="block font-bold text-muted-foreground">
              4 tartas elegidas por nosotros
            </span>
          </button>
        )}
        {reglas.kit?.personalizado && (
          <button
            type="button"
            onClick={() => dispatch({ t: "kit_tipo", tipo: "personalizado" })}
            className="card-soft p-5 text-left"
          >
            <span className="block text-lg font-black">Crea tu kit</span>
            <span className="block font-bold text-muted-foreground">
              4 tartas: crema + 1 topping · {euro(precioBase(cat, "vaso") ?? 0)}
            </span>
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
            className="card-soft p-4 text-left"
          >
            <span className="block text-lg font-black">{p.nombre}</span>
            {p.recetas.map((r) => (
              <span key={r.id} className="block text-sm font-bold text-muted-foreground">
                · {r.nombre}
              </span>
            ))}
            <span className="mt-2 block text-lg font-black">
              {euro(precioBase(cat, "vaso") ?? 0)}
            </span>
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
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Tartas del kit">
          {tartas.map((x, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={slot === i}
              onClick={() => setSlot(i)}
              className={`card-soft p-2 ${slot === i ? "card-selected" : ""}`}
            >
              <Recipiente
                formato="vaso"
                crema={x.cremaId ? colorFor(String(x.cremaId)) : null}
                toppings={x.toppingId ? [colorFor(String(x.toppingId))] : []}
                className="mx-auto h-16 w-16"
                titulo={`Tarta ${i + 1}`}
              />
              <span className="block text-center text-xs font-black">Tarta {i + 1}</span>
            </button>
          ))}
        </div>
        <section aria-label={`Crema de la tarta ${slot + 1}`}>
          <h2 className="mb-2 text-lg font-black">{CATEGORIA_NOMBRE["crema"]}</h2>
          <CremaLista
            creams={cremas}
            allergensByCode={alergenos}
            creamId={t.cremaId ? String(t.cremaId) : null}
            onSelect={(id) => dispatch({ t: "kit_tarta", i: slot, cremaId: Number(id) })}
          />
        </section>
        <section aria-label={`Topping de la tarta ${slot + 1}`}>
          <ToppingsLista
            toppings={toppings}
            allergensByCode={alergenos}
            toppingIds={t.toppingId ? [String(t.toppingId)] : []}
            isShake
            max={1}
            onToggle={(id) => {
              dispatch({ t: "kit_tarta", i: slot, toppingId: Number(id) });
              const siguiente = tartas.findIndex(
                (x, i) => i !== slot && (!x.cremaId || !x.toppingId),
              );
              if (t.cremaId && siguiente >= 0) setSlot(siguiente);
            }}
          />
        </section>
        <button
          type="button"
          disabled={!completo}
          onClick={() => dispatch({ t: "kit_añadir" })}
          className="w-full rounded-full bg-primary py-4 text-lg font-black text-primary-foreground disabled:opacity-40"
        >
          Añadir el kit · {euro(precioBase(cat, "vaso") ?? 0)}
        </button>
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
      {vacia && <p className="card-soft p-5 font-bold">Tu cesta está vacía.</p>}
      <ul className="space-y-3">
        {res.lineas.map((l) => (
          <li key={l.uid} className="card-soft flex items-start justify-between gap-3 p-4">
            <div>
              <p className="font-black">{l.titulo}</p>
              {l.detalle.length > 0 && (
                <p className="text-sm font-bold text-muted-foreground">{l.detalle.join(" · ")}</p>
              )}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-black">{l.precio !== null ? euro(l.precio) : "—"}</span>
              {reglas.via !== "kit" && (
                <button
                  type="button"
                  onClick={() => dispatch({ t: "editar", uid: l.uid })}
                  className="text-sm font-black underline"
                >
                  Cambiar
                </button>
              )}
              <button
                type="button"
                onClick={() => dispatch({ t: "quitar", uid: l.uid })}
                className="text-sm font-black underline"
              >
                Quitar
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!vacia && (
        <p className="flex justify-between text-xl font-black">
          <span>Subtotal</span>
          <span>{res.subtotal !== null ? euro(res.subtotal) : "—"}</span>
        </p>
      )}
      <button
        type="button"
        onClick={() => dispatch({ t: "nuevo" })}
        className="w-full rounded-full border py-3 font-black"
      >
        {reglas.via === "kit" ? "Añadir otro kit" : "Añadir otro producto"}
      </button>
      {onContinuar && !vacia && (
        <button
          type="button"
          onClick={() => onContinuar(e, ctx)}
          className="w-full rounded-full bg-primary py-4 text-lg font-black text-primary-foreground"
        >
          {textoContinuar ?? "Continuar"}
        </button>
      )}
      {pie}
    </div>
  );
}
