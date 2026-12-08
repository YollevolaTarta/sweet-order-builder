// A5 · /recoger: pedido para recoger en la tienda (DEC-021). Dirección permanente de la recogida.
// Elección: el motor de A3 (vía recogida; primero los packs de 2, 4 y 6, después recetas y «Crea tu tarta»).
// Franja, datos, condiciones y pago: el circuito de /web/configura (crear_pedido_web con la vía, Redsys,
// /web/pago y recuperación T-024 con el origen «recogida»). El servidor decide precio, franja y disponibilidad.
// Sin tienda abierta (M59), la página lleva a /kit. Con la tienda abierta se puede pedir a cualquier hora
// para las franjas futuras que ofrezca el servidor (franjas_disponibles).
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { conTiendaAbierta } from "@/components/solo-tienda-abierta";
import {
  cargarConfigWeb,
  confirmarPedido,
  consultarEstadoPago,
  ERRORES_PEDIDO_NUEVO,
  guardarPago,
  irAPagar,
  mensajeError,
  mensajePago,
  pedirPresupuesto,
  plazoLabel,
  type ConfigWeb,
  type DatosPedidoWeb,
  type Presupuesto,
} from "@/lib/checkout-web";
import {
  almacenLocal,
  almacenSesion,
  borrarDatos,
  borrarSeccion,
  decidirAlCargar,
  estadoDeRespuesta,
  guardarDatos,
  guardarRecogida,
  leerDatos,
  leerLocal,
  olvidarPedido,
  prepararPago,
} from "@/lib/checkout-local";
import { STORE_ID, euro } from "@/lib/menu";
import { supabaseYLLT } from "@/lib/supabase-yllt";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { Motor } from "@/components/motor/Motor";
import { useCatalogo, vaciarCestaGuardada } from "@/lib/motor/hooks";
import { leerCesta } from "@/lib/motor/persistencia";
import { itemValido, type ItemMotor } from "@/lib/motor/estado";
import { itemServidor, resumenItem } from "@/lib/motor/pedido";
import { reglasDe } from "@/lib/motor/reglas";

export const Route = createFileRoute("/recoger")({
  head: () => ({
    meta: [
      { title: "Configura tu pedido — Yo Llevo la Tarta" },
      { name: "description", content: "Elige formato, crema y toppings y recógelo en tienda." },
      { property: "og:title", content: "Configura tu pedido — Yo Llevo la Tarta" },
      {
        property: "og:description",
        content: "Tu postre a medida, para recoger en Bilbao Casco Viejo.",
      },
    ],
  }),
  component: conTiendaAbierta(PaginaRecoger),
});

type Franja = { franja: string; libres: number };
const STORE_NAME = "Bilbao - Casco Viejo";
const DIAS_FRANJAS = 7;

const diaLabel = (iso: string) =>
  new Date(iso)
    .toLocaleDateString("es-ES", { weekday: "short", day: "numeric" })
    .replace(".", "")
    .replace(/^\w/, (c) => c.toUpperCase());

const horaLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

// "Condiciones de compra" → /condiciones y "alérgenos" → /alergenos dentro del texto de la BD.
function textoConEnlaces(texto: string) {
  const partes = texto.split(/(Condiciones de compra|alérgenos)/);
  return partes.map((p, i) =>
    p === "Condiciones de compra" ? (
      <a key={i} href="/condiciones" target="_blank" rel="noopener" className="underline">
        {p}
      </a>
    ) : p === "alérgenos" ? (
      <a key={i} href="/alergenos" target="_blank" rel="noopener" className="underline">
        {p}
      </a>
    ) : (
      p
    ),
  );
}

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-5 pt-4">
        <Link to="/recoger" className="inline-flex items-center py-1">
          <img src="/brand/yllt-isotipo.png" alt="Yo Llevo la Tarta" className="h-7 w-auto" />
        </Link>
      </header>
      {children}
      <SiteFooter />
      <CookieConsent />
    </div>
  );
}

function PaginaRecoger() {
  const navigate = useNavigate();
  const { cat } = useCatalogo("recogida", STORE_ID);
  const reglas = useMemo(() => (cat ? reglasDe("recogida", cat) : null), [cat]);
  const [vista, setVista] = useState<"elegir" | "checkout">("elegir");
  const [motorKey, setMotorKey] = useState(0);
  const [cesta, setCesta] = useState<ItemMotor[]>([]);
  const [franjas, setFranjas] = useState<Franja[] | null>(null);
  const [franjasError, setFranjasError] = useState(false);
  const [franjasKey, setFranjasKey] = useState(0);
  const [franja, setFranja] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [email, setEmail] = useState("");
  const [telefono, setTelefono] = useState("");
  const [config, setConfig] = useState<ConfigWeb | null>(null);
  const [configError, setConfigError] = useState(false);
  const [configKey, setConfigKey] = useState(0);
  const [aceptaCondiciones, setAceptaCondiciones] = useState(false);
  const [aceptaComercial, setAceptaComercial] = useState(false);
  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null);
  const [presupuestoError, setPresupuestoError] = useState<string | null>(null);
  const [cargandoPresupuesto, setCargandoPresupuesto] = useState(false);
  const [quoteKey, setQuoteKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ numero: string | null; franja: string | null } | null>(null);
  // T-024: el pedido de pasarela ya creado se guarda en el navegador (origen «recogida»), para no crear
  // otro al volver de Redsys o recargar. Bloqueo de doble clic en «Pagar ahora».
  const enCurso = useRef(false);
  const restaurado = useRef(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) {
        enCurso.current = false;
        setSending(false);
      }
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  // T-024: reconstrucción al cargar. Primero el servidor (si hay pedido guardado), después lo local.
  useEffect(() => {
    if (!cat || !reglas || restaurado.current) return;
    restaurado.current = true;
    const ahora = Date.now();
    // A5 (Dirección): la cesta de la página antigua /web/configura se descarta, sin convertirla.
    borrarSeccion(almacenLocal(), "configura", ahora);
    borrarDatos(almacenSesion(), "configura", ahora);
    const seccion = leerLocal(almacenLocal(), ahora).recogida;
    const datos = leerDatos(almacenSesion(), "recogida", ahora);
    if (datos) {
      setNombre(datos.nombre ?? "");
      setApellidos(datos.apellidos ?? "");
      setEmail(datos.email ?? "");
      setTelefono(datos.telefono ?? "");
    }
    setListo(true);
    if (!seccion) return;
    // La franja guardada solo se ofrece; el servidor la vuelve a validar (franjas_disponibles y presupuesto).
    if (seccion.franja) setFranja(seccion.franja);
    const ctx = { reglas, cat };
    const guardada = (leerCesta(almacenLocal(), "recogida", ahora)?.cesta ?? []).filter((i) =>
      itemValido(i, ctx),
    );
    if (seccion.paso === "checkout" && guardada.length) {
      setCesta(guardada);
      setVista("checkout");
    }
    const pedido = seccion.pedido;
    const emailPedido = datos?.email?.trim();
    if (!pedido || !emailPedido) return; // sin email en esta pestaña se comprueba al pulsar «Pagar ahora»
    void consultarEstadoPago(pedido.id, emailPedido).then((r) => {
      const d = decidirAlCargar(estadoDeRespuesta(r));
      if (d === "ir_a_pago") {
        guardarPago({ pedido_id: pedido.id, email: emailPedido, origen: "recogida" });
        navigate({ to: "/web/pago", search: { p: pedido.id } });
      } else if (d === "olvidar") {
        olvidarPedido(almacenLocal(), "recogida", Date.now());
      }
    });
  }, [cat, reglas, navigate]);

  // T-024: franja y paso → localStorage (sin datos personales).
  useEffect(() => {
    if (!listo) return;
    guardarRecogida(
      almacenLocal(),
      { franja, paso: vista === "checkout" ? "checkout" : null },
      Date.now(),
    );
  }, [listo, franja, vista]);

  // T-024: datos del formulario → solo sessionStorage (esta pestaña).
  useEffect(() => {
    if (!listo) return;
    guardarDatos(almacenSesion(), "recogida", { nombre, apellidos, email, telefono }, Date.now());
  }, [listo, nombre, apellidos, email, telefono]);

  // Franjas: las ofrece el servidor (desde la apertura, a cualquier hora, solo futuras y con sitio).
  useEffect(() => {
    if (vista !== "checkout") return;
    let activo = true;
    setFranjasError(false);
    void supabaseYLLT
      .rpc("franjas_disponibles", { p_store: STORE_ID, p_dias: DIAS_FRANJAS })
      .then(({ data, error: e }) => {
        if (!activo) return;
        if (e) {
          setFranjas(null);
          setFranjasError(true);
        } else setFranjas((data as Franja[]) ?? []);
      });
    return () => {
      activo = false;
    };
  }, [vista, franjasKey]);

  useEffect(() => {
    if (vista !== "checkout") return;
    let activo = true;
    setConfigError(false);
    cargarConfigWeb()
      .then((c) => activo && setConfig(c))
      .catch(() => activo && setConfigError(true));
    return () => {
      activo = false;
    };
  }, [vista, configKey]);

  const items = useMemo(() => cesta.map(itemServidor), [cesta]);
  const lineas = useMemo(() => (cat ? cesta.map((i) => resumenItem(i, cat)) : []), [cesta, cat]);
  const unidades = Math.max(
    1,
    lineas.reduce((s, l) => s + l.unidades, 0),
  );
  const datosBase = useMemo(
    () => ({
      store_id: STORE_ID,
      via: "recogida" as const,
      ...(franja ? { franja } : {}),
      items,
      cliente: {
        nombre: nombre.trim(),
        apellidos: apellidos.trim(),
        email: email.trim(),
        telefono: telefono.trim(),
      },
    }),
    [franja, items, nombre, apellidos, email, telefono],
  );

  // Presupuesto: solo depende de la cesta y la franja (no de nombre, email…).
  const datosRef = useRef(datosBase);
  datosRef.current = datosBase;
  useEffect(() => {
    if (vista !== "checkout" || items.length === 0) return;
    let activo = true;
    setCargandoPresupuesto(true);
    const t = setTimeout(async () => {
      const r = await pedirPresupuesto({
        ...datosRef.current,
        acepta_condiciones: false,
        acepta_comercial: false,
      });
      if (!activo) return;
      setCargandoPresupuesto(false);
      if (r.ok) {
        setPresupuesto(r);
        setPresupuestoError(null);
      } else {
        setPresupuesto(null);
        setPresupuestoError(mensajeError(r));
      }
    }, 300);
    return () => {
      activo = false;
      clearTimeout(t);
    };
  }, [vista, items, franja, quoteKey]);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const telOk = /^[+0-9][0-9\s]{7,}$/.test(telefono.trim());
  const clienteOk = nombre.trim().length > 1 && apellidos.trim().length > 1 && emailOk && telOk;
  const puedePagar =
    !sending &&
    items.length > 0 &&
    !!config &&
    aceptaCondiciones &&
    clienteOk &&
    !!franja &&
    !!presupuesto &&
    !presupuestoError &&
    !cargandoPresupuesto;

  const recargarFranjas = () => {
    setFranja(null);
    setFranjasKey((k) => k + 1);
  };

  const confirmar = async () => {
    if (enCurso.current || !puedePagar || !presupuesto || !config) return;
    enCurso.current = true;
    setSending(true);
    setError(null);
    const datos: DatosPedidoWeb = {
      ...datosBase,
      acepta_condiciones: true,
      condiciones_version: config.condiciones_version,
      acepta_comercial: aceptaComercial,
      total_esperado: presupuesto.total,
    };
    // T-024: si hay un pedido guardado, primero se pregunta al servidor qué pasa con él (prepararPago).
    const emailPedido = email.trim();
    const prep = await prepararPago("recogida", JSON.stringify(datos), emailPedido, {
      local: almacenLocal(),
      sesion: almacenSesion(),
      ahora: Date.now,
      consultar: consultarEstadoPago,
      crear: () => confirmarPedido(datos),
    });
    if (prep.tipo === "sin_respuesta") {
      enCurso.current = false;
      setSending(false);
      setError(mensajeError({ ok: false, error: "red" }));
      return;
    }
    if (prep.tipo === "ir_a_pago") {
      guardarPago({ pedido_id: prep.pedidoId, email: emailPedido, origen: "recogida" });
      navigate({ to: "/web/pago", search: { p: prep.pedidoId } });
      return;
    }
    if (prep.tipo === "pagar") {
      await pagarConRedsys(prep.pedidoId, emailPedido);
      return;
    }
    const r = prep.respuesta;
    enCurso.current = false;
    setSending(false);
    if (r.ok) {
      vaciarCestaGuardada("recogida");
      borrarSeccion(almacenLocal(), "recogida", Date.now());
      setDone({ numero: r.numero, franja: r.franja_recogida ?? franja });
      return;
    }
    setError(mensajeError(r));
    switch (r.error) {
      case "precio_actualizado":
        setQuoteKey((k) => k + 1);
        break;
      case "franja_completa":
      case "franja_no_valida":
        recargarFranjas();
        break;
      case "condiciones_version_no_vigente":
        setAceptaCondiciones(false);
        setConfigKey((k) => k + 1);
        break;
    }
  };

  // Lleva a Redsys. Si el servidor no deja iniciar el pago, se muestra el motivo y se puede volver a intentar.
  const pagarConRedsys = async (pedido_id: number, emailPedido: string) => {
    const e = await irAPagar({ pedido_id, email: emailPedido, origen: "recogida" });
    if (!e) return; // el navegador ya está yendo a Redsys
    enCurso.current = false;
    setSending(false);
    if (e.error === "pedido_ya_pagado") {
      navigate({ to: "/web/pago", search: { p: pedido_id } });
      return;
    }
    setError(mensajePago(e));
    if (ERRORES_PEDIDO_NUEVO.includes(e.error))
      olvidarPedido(almacenLocal(), "recogida", Date.now());
    if (e.error === "franja_completa" || e.error === "franja_no_valida") recargarFranjas();
  };

  const irACheckout = (nueva: ItemMotor[]) => {
    if (!nueva.length) return;
    setCesta(nueva);
    setAceptaCondiciones(false);
    setAceptaComercial(false);
    setError(null);
    setVista("checkout");
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  };

  const volverALaCesta = () => {
    setVista("elegir");
    setMotorKey((k) => k + 1); // el motor vuelve a leer su cesta guardada (paso «cesta»)
  };

  if (done) {
    return (
      <Marco>
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center">
          {done.numero ? (
            <>
              <p className="text-lg font-bold text-muted-foreground">Tu pedido es el</p>
              <div className="flex items-center gap-4">
                <img
                  src="/brand/yllt-sello.png"
                  alt=""
                  aria-hidden="true"
                  className="h-14 w-14 object-contain"
                />
                <p className="animate-pop font-display text-7xl font-bold text-yllt-naranja">
                  {done.numero}
                </p>
              </div>
            </>
          ) : (
            <p className="text-2xl font-black">Pedido recibido, pendiente de pago</p>
          )}
          {done.franja ? (
            <p className="max-w-xs text-lg font-bold">
              Recógelo el {diaLabel(done.franja)} a las {horaLabel(done.franja)} en {STORE_NAME} 🍰
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setCesta([]);
              setFranja(null);
              setVista("elegir");
              setMotorKey((k) => k + 1);
            }}
            className="mt-6 rounded-full bg-primary px-8 py-4 text-lg font-extrabold text-primary-foreground shadow-card"
          >
            Volver al inicio
          </button>
        </main>
      </Marco>
    );
  }

  if (vista === "elegir" || !cat) {
    return (
      <Marco>
        <main className="flex-1 px-5 pb-16 pt-6">
          <Motor
            key={motorKey}
            via="recogida"
            tienda={STORE_ID}
            nivelTitulo="h1"
            textoContinuar="Continuar"
            onContinuar={(e) => irACheckout(e.cesta)}
          />
        </main>
      </Marco>
    );
  }

  const franjasPorDia = (franjas ?? []).reduce<Record<string, Franja[]>>((acc, f) => {
    (acc[diaLabel(f.franja)] ??= []).push(f);
    return acc;
  }, {});

  return (
    <Marco>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-40 pt-5" data-vista="checkout">
        {presupuesto?.pago_simulado && (
          <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-center text-sm font-black uppercase tracking-wide text-foreground">
            MODO PRUEBAS — no se cobra
          </p>
        )}
        <h1 className="mb-4 text-3xl font-black leading-tight">Recogida en tienda</h1>

        <section className="card-soft mb-6 space-y-2 p-4" aria-label="Tu cesta">
          <ul className="space-y-2">
            {lineas.map((l) => (
              <li key={l.uid} className="flex items-start justify-between gap-3">
                <span>
                  <span className="block font-black">{l.titulo}</span>
                  {l.detalle.length > 0 && (
                    <span className="block text-sm font-bold text-muted-foreground">
                      {l.detalle.join(" · ")}
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-black">
                  {l.precio !== null ? euro(l.precio) : "—"}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={volverALaCesta}
            disabled={sending}
            className="font-black underline"
          >
            Cambiar mi cesta
          </button>
        </section>

        <section className="mb-6">
          <h2 className="text-xl font-black">{STORE_NAME}</h2>
          <p className="mb-3 text-sm font-bold text-muted-foreground">
            Elige tu franja de recogida
          </p>
          {franjas === null && !franjasError && (
            <p className="font-bold text-muted-foreground">Cargando franjas…</p>
          )}
          {franjasError && (
            <button
              type="button"
              className="font-bold underline"
              onClick={() => setFranjasKey((k) => k + 1)}
            >
              {mensajeError({ ok: false, error: "red" })}
            </button>
          )}
          <div className="space-y-4">
            {Object.entries(franjasPorDia).map(([dia, lista]) => (
              <div key={dia}>
                <p className="mb-2 text-sm font-black">{dia}</p>
                <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                  {lista.map((f) => {
                    const lleno = f.libres < unidades;
                    const elegida = franja === f.franja;
                    return (
                      <button
                        key={f.franja}
                        type="button"
                        disabled={lleno || sending}
                        aria-pressed={elegida}
                        onClick={() => setFranja(f.franja)}
                        className={`shrink-0 rounded-full border-2 px-4 py-2 text-sm font-extrabold transition ${elegida ? "border-primary bg-primary text-primary-foreground" : "border-border"} ${lleno ? "opacity-30" : ""}`}
                      >
                        {horaLabel(f.franja)}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <h2 className="mb-3 text-xl font-black">Tus datos</h2>
        <fieldset disabled={sending} className="grid gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Nombre" autoComplete="given-name" value={nombre} onChange={setNombre} />
            <Campo
              label="Apellidos"
              autoComplete="family-name"
              value={apellidos}
              onChange={setApellidos}
            />
          </div>
          <Campo
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
          />
          <Campo
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            value={telefono}
            onChange={setTelefono}
          />
        </fieldset>
        <p className="mt-2 text-[11px] font-normal text-muted-foreground">
          YO LLEVO LA TARTA, S.L.U. trata tus datos para gestionar tu pedido. Más información y tus
          derechos en la{" "}
          <a href="/privacidad" className="underline">
            Política de privacidad
          </a>
          .
        </p>

        <div className="card-soft mt-6 space-y-2 p-4" aria-live="polite">
          <div className="flex justify-between text-base font-bold">
            <span>Productos</span>
            <span>{presupuesto ? euro(presupuesto.subtotal) : "—"}</span>
          </div>
          <hr className="border-border" />
          <div className="flex justify-between text-lg font-black">
            <span>Total (IVA incluido)</span>
            <span data-total>{presupuesto ? euro(presupuesto.total) : "—"}</span>
          </div>
          {cargandoPresupuesto && (
            <p className="text-xs font-bold text-muted-foreground">Calculando…</p>
          )}
        </div>
        {presupuestoError && (
          <p className="mt-3 text-sm font-bold text-destructive">{presupuestoError}</p>
        )}

        {config ? (
          <div className="mt-5 space-y-3">
            <label className="flex items-start gap-3 text-sm font-bold">
              <input
                type="checkbox"
                checked={aceptaCondiciones}
                disabled={sending}
                onChange={(e) => setAceptaCondiciones(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand-strong)]"
              />
              <span>{textoConEnlaces(config.texto_casilla_condiciones)}</span>
            </label>
            <label className="flex items-start gap-3 text-sm font-bold">
              <input
                type="checkbox"
                checked={aceptaComercial}
                disabled={sending}
                onChange={(e) => setAceptaComercial(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-brand-strong)]"
              />
              <span>{config.texto_casilla_comercial}</span>
            </label>
          </div>
        ) : (
          <p className="mt-5 text-sm font-bold text-muted-foreground">
            {configError ? (
              <button
                type="button"
                className="underline"
                onClick={() => setConfigKey((k) => k + 1)}
              >
                No hemos podido cargar las condiciones. Reintentar
              </button>
            ) : (
              "Cargando condiciones…"
            )}
          </p>
        )}

        {presupuesto && franja && !cargandoPresupuesto && (
          <p className="mt-4 text-xs font-bold text-muted-foreground">
            {presupuesto.puede_cancelar && presupuesto.plazo_cancelacion
              ? `Producto fresco y hecho a tu gusto: no tiene derecho de desistimiento. Puedes cancelarlo gratis hasta el ${plazoLabel(presupuesto.plazo_cancelacion)}.`
              : "Producto fresco y hecho a tu gusto: no tiene derecho de desistimiento y, una vez pagado, este pedido ya no se puede cancelar."}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm font-bold text-destructive">
            {error}
          </p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 border-t border-border bg-card/95 px-5 pb-5 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <button
            type="button"
            onClick={volverALaCesta}
            disabled={sending}
            className="rounded-full border-2 border-border px-5 py-4 text-base font-extrabold"
          >
            Atrás
          </button>
          <div className="flex-1">
            <p className="text-[11px] font-bold uppercase text-muted-foreground">Total</p>
            <p className="text-2xl font-black leading-none text-foreground">
              {presupuesto ? euro(presupuesto.total) : "—"}
            </p>
          </div>
          <button
            type="button"
            disabled={!puedePagar}
            onClick={() => void confirmar()}
            className="rounded-full bg-yllt-naranja px-7 py-4 text-lg font-extrabold text-yllt-naranja-foreground shadow-card transition disabled:opacity-50"
          >
            {sending ? "Enviando…" : "Pagar ahora"}
          </button>
        </div>
      </footer>
    </Marco>
  );
}

function Campo({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-extrabold uppercase text-muted-foreground">
        {label}
      </span>
      <input
        type={type}
        value={value}
        autoComplete={autoComplete}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-2xl border-2 border-border bg-card px-4 py-3 text-base font-bold outline-none focus:border-primary"
      />
    </label>
  );
}
