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
import { RECURSOS } from "@/lib/diciembre-contenido";
import { supabaseYLLT } from "@/lib/supabase-yllt";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { MiniaturaArticulo, Motor } from "@/components/motor/Motor";
import { BotonPagar, Campo, Casilla, usePendientes } from "@/components/motor/formulario";
import { Boton } from "@/components/diciembre/piezas";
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
/** A10.2 · Franja elegida, «de 10:15 a 10:30» (las franjas son de 15 minutos). */
const franjaLabel = (iso: string) =>
  `de ${horaLabel(iso)} a ${horaLabel(new Date(new Date(iso).getTime() + 15 * 60_000).toISOString())}`;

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
    <div className="dic flex min-h-dvh flex-col bg-dic-rosa">
      <header className="flex items-center justify-between px-5 pt-4">
        <Link to="/recoger" className="inline-flex items-center py-1">
          <img
            src={RECURSOS.logo}
            alt="Yo Llevo la Tarta"
            width={600}
            height={590}
            className="h-12 w-auto"
          />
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
  const [dia, setDia] = useState<string | null>(null); // A10: día que se está viendo (solo presentación)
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

  // A10: datos pendientes = las mismas comprobaciones de puedePagar que dependen del cliente (franja incluida).
  const datos = usePendientes([
    { clave: "franja", ok: !!franja, nombre: "Hora" },
    { clave: "nombre", ok: nombre.trim().length > 1, nombre: "Nombre" },
    { clave: "apellidos", ok: apellidos.trim().length > 1, nombre: "Apellidos" },
    { clave: "email", ok: emailOk, nombre: "Email" },
    { clave: "telefono", ok: telOk, nombre: "Teléfono" },
    { clave: "condiciones", ok: aceptaCondiciones, nombre: "Condiciones" },
  ]);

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
              <p className="text-lg">Tu pedido es el</p>
              <div className="flex items-center gap-4">
                <img
                  src="/brand/yllt-sello.png"
                  alt=""
                  aria-hidden="true"
                  className="h-14 w-14 object-contain"
                />
                <p className="animate-pop font-cooper text-8xl text-dic-naranja">{done.numero}</p>
              </div>
            </>
          ) : (
            <p className="font-cooper text-3xl">Pedido recibido, pendiente de pago</p>
          )}
          {done.franja ? (
            <p className="max-w-xs rounded-[20px] bg-white px-5 py-4 text-lg">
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
            className="mt-6 h-[58px] rounded-full bg-dic-naranja px-8 font-cooper text-[22px] text-dic-rosa-claro"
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
            nombreTienda={STORE_NAME}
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
  const dias = Object.keys(franjasPorDia);
  const diaVisto = dia && franjasPorDia[dia] ? dia : franja ? diaLabel(franja) : (dias[0] ?? "");

  return (
    <Marco>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-44 pt-5" data-vista="checkout">
        {presupuesto?.pago_simulado && (
          <p className="mb-4 rounded-[14px] bg-dic-naranja px-4 py-2 text-center text-sm uppercase tracking-wide text-dic-rosa-claro">
            MODO PRUEBAS — no se cobra
          </p>
        )}
        <h1 className="tit-rosa mb-4 font-cooper text-[36px] leading-tight">Tu pedido</h1>

        <section className="mb-6 space-y-3 rounded-[24px] bg-white p-4" aria-label="Tu cesta">
          <ul className="space-y-3">
            {lineas.map((l) => (
              <li
                key={l.uid}
                className="flex items-start justify-between gap-3 border-b border-dic-marron/10 pb-3 last:border-0"
              >
                {cat && cesta.find((i) => i.uid === l.uid) && (
                  <span className="block size-16 shrink-0 overflow-hidden rounded-[12px] bg-dic-rosa-claro">
                    <MiniaturaArticulo
                      it={cesta.find((i) => i.uid === l.uid)!}
                      cat={cat}
                      className="h-full w-full"
                    />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-cooper text-[20px] leading-tight">{l.titulo}</span>
                  {l.detalle.length > 0 && (
                    <span className="block text-[13px]">{l.detalle.join(" · ")}</span>
                  )}
                </span>
                <span className="shrink-0 font-cooper text-[20px]">
                  {l.precio !== null ? euro(l.precio) : "—"}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={volverALaCesta} disabled={sending} className="underline">
            Cambiar mi cesta
          </button>
        </section>

        <section
          className={`mb-6 rounded-[24px] border-2 bg-white p-4 ${datos.falta("franja") ? "border-dic-error" : "border-transparent"}`}
        >
          <h2 className="font-cooper text-[26px] leading-tight">¿Cuándo vienes a por él?</h2>
          <p className="mb-3 text-[15px]">Elige día y hora. Lo tendremos listo en tu franja.</p>
          {franjas === null && !franjasError && (
            <p className="anim-esqueleto font-bold">Cargando franjas…</p>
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
          {/* A10 (recoger_07): día y hora. Solo presentación: elegir sigue siendo setFranja, como antes. */}
          {dias.length > 0 && (
            <>
              <p className="mb-2 font-cooper text-[18px]">Día</p>
              <div
                className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1"
                role="group"
                aria-label="Día"
              >
                {dias.map((d) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={diaVisto === d}
                    onClick={() => setDia(d)}
                    className={`shrink-0 rounded-[16px] border-2 px-4 py-2 text-[15px] ${diaVisto === d ? "border-dic-naranja bg-dic-rosa-claro" : "border-transparent"}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <p className="mb-2 font-cooper text-[18px]">Hora</p>
              <div className="grid grid-cols-4 gap-2">
                {(franjasPorDia[diaVisto] ?? []).map((f, k) => {
                  const lleno = f.libres < unidades;
                  const elegida = franja === f.franja;
                  return (
                    <button
                      key={f.franja}
                      id={k === 0 ? "dato-franja" : undefined}
                      type="button"
                      disabled={lleno || sending}
                      aria-pressed={elegida}
                      onClick={() => setFranja(f.franja)}
                      className={`h-12 rounded-[16px] border-2 text-[16px] transition ${elegida ? "border-dic-naranja bg-dic-rosa-claro" : "border-transparent"} ${lleno ? "bg-dic-gris line-through opacity-40" : ""}`}
                    >
                      {horaLabel(f.franja)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {franja && (
            <p
              className="mt-3 rounded-[14px] bg-dic-rosa-claro px-3 py-2 text-[15px]"
              data-franja-elegida
            >
              {diaLabel(franja)}, {franjaLabel(franja)} · {STORE_NAME}
            </p>
          )}
          {datos.falta("franja") && (
            <p className="mt-2 text-[13px] text-dic-error">Nos falta este dato</p>
          )}
        </section>

        <h2 className="mb-3 font-cooper text-[28px]">¿A nombre de quién?</h2>
        <fieldset disabled={sending} className="grid gap-4 rounded-[24px] bg-white p-4">
          <legend className="sr-only">Tus datos</legend>
          <div className="grid grid-cols-2 gap-3">
            <Campo
              clave="nombre"
              label="Nombre"
              autoComplete="given-name"
              value={nombre}
              onChange={setNombre}
              falta={datos.falta("nombre")}
            />
            <Campo
              clave="apellidos"
              label="Apellidos"
              autoComplete="family-name"
              value={apellidos}
              onChange={setApellidos}
              falta={datos.falta("apellidos")}
            />
          </div>
          <Campo
            clave="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
            falta={datos.falta("email")}
            ayuda="Aquí te llega la confirmación con tu número de pedido."
          />
          <Campo
            clave="telefono"
            label="Teléfono"
            type="tel"
            autoComplete="tel"
            value={telefono}
            onChange={setTelefono}
            falta={datos.falta("telefono")}
          />
          <p className="text-[12px]">
            YO LLEVO LA TARTA, S.L.U. trata tus datos para gestionar tu pedido. Más información y
            tus derechos en la{" "}
            <a href="/privacidad" className="underline">
              Política de privacidad
            </a>
            .
          </p>
        </fieldset>

        <div className="mt-6 space-y-2 rounded-[24px] bg-white p-4" aria-live="polite">
          <div className="flex justify-between text-[15px]">
            <span>Productos</span>
            <span>{presupuesto ? euro(presupuesto.subtotal) : "—"}</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-dic-marron/12 pt-2">
            <span className="font-cooper text-2xl">
              Total <span className="font-sans text-xs">(IVA incluido)</span>
            </span>
            <span className="font-cooper text-[32px]" data-total>
              {presupuesto ? euro(presupuesto.total) : "—"}
            </span>
          </div>
          {cargandoPresupuesto && <p className="text-xs opacity-70">Calculando…</p>}
        </div>
        {presupuestoError && (
          <p className="mt-3 text-sm font-bold text-dic-error">{presupuestoError}</p>
        )}

        {config ? (
          <div className="mt-5 space-y-3">
            <Casilla
              clave="condiciones"
              checked={aceptaCondiciones}
              disabled={sending}
              onChange={setAceptaCondiciones}
              falta={datos.falta("condiciones")}
            >
              {textoConEnlaces(config.texto_casilla_condiciones)}
            </Casilla>
            <Casilla
              clave="comercial"
              checked={aceptaComercial}
              disabled={sending}
              onChange={setAceptaComercial}
            >
              {config.texto_casilla_comercial}
            </Casilla>
          </div>
        ) : (
          <p className="mt-5 text-sm font-bold">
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
          <p className="mt-4 text-xs">
            {presupuesto.puede_cancelar && presupuesto.plazo_cancelacion
              ? `Producto fresco y hecho a tu gusto: no tiene derecho de desistimiento. Puedes cancelarlo gratis hasta el ${plazoLabel(presupuesto.plazo_cancelacion)}.`
              : "Producto fresco y hecho a tu gusto: no tiene derecho de desistimiento y, una vez pagado, este pedido ya no se puede cancelar."}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-[16px] border-2 border-dic-error bg-white px-4 py-3 text-sm text-dic-error"
          >
            {error}
          </p>
        )}
      </main>

      <footer className="fixed inset-x-0 bottom-0 bg-white px-5 pb-5 pt-3 shadow-[0_-8px_24px_rgba(74,28,18,0.10)]">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <Boton
            variante="secundario"
            onClick={volverALaCesta}
            disabled={sending}
            className="h-[56px] shrink-0 px-5 text-[18px]"
          >
            Atrás
          </Boton>
          <BotonPagar
            pendientes={datos.pendientes.length}
            campo={datos.campo}
            importe={presupuesto ? euro(presupuesto.total) : undefined}
            onMarcar={datos.ir}
            puedePagar={puedePagar}
            sending={sending}
            onPagar={() => void confirmar()}
            className="h-[56px] flex-1 text-[22px]"
          />
        </div>
        <p className="mt-2 text-center text-xs">🔒 Pago seguro con tarjeta o Bizum</p>
      </footer>
    </Marco>
  );
}
