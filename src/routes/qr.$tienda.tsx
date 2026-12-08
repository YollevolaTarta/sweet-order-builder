// A6 · /qr/<tienda>: pedido desde el móvil del cliente dentro de la tienda (DEC-021). Un QR impreso por tienda.
// Elección: el motor de A3 (vía qr: tarta abierta, lata y cake shake; formato primero; foto solo en la abierta, M63).
// Datos: solo nombre y email (A2). Pago: Redsys (crear_pedido_web con la vía qr, /web/pago y T-024 con el origen «qr»).
// Solo con la tienda operativa (qr_abierto: inaugurada, en horario y QR encendido); lo decide el servidor, también al
// confirmar y al iniciar cada pago. Pagado, entra en el KDS como siguiente pedido «En tienda». Sin cancelación online.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  type ConfigWeb,
  type DatosPedidoWeb,
  type Presupuesto,
} from "@/lib/checkout-web";
import {
  almacenLocal,
  almacenSesion,
  decidirAlCargar,
  estadoDeRespuesta,
  guardarDatos,
  leerDatos,
  leerLocal,
  olvidarPedido,
  prepararPago,
} from "@/lib/checkout-local";
import { euro } from "@/lib/menu";
import { supabaseYLLT } from "@/lib/supabase-yllt";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { Motor } from "@/components/motor/Motor";
import { useCatalogo, vaciarCestaGuardada } from "@/lib/motor/hooks";
import { leerCesta } from "@/lib/motor/persistencia";
import { itemValido, type ItemMotor } from "@/lib/motor/estado";
import { itemServidor, resumenItem } from "@/lib/motor/pedido";
import { reglasDe } from "@/lib/motor/reglas";
import { AVISO_LISTO, QR_NO_DISPONIBLE } from "@/lib/qr-contenido";
import type { Texto } from "@/lib/diciembre-contenido";

export const Route = createFileRoute("/qr/$tienda")({
  head: () => ({
    meta: [{ title: "Pide tu postre — Yo Llevo la Tarta" }, { name: "robots", content: "noindex" }],
  }),
  component: PaginaQr,
});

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

/** Contenido sin validar: se ve con su marca y no se puede publicar (B8). */
function Pend({ t }: { t: Texto }) {
  return (
    <>
      {t.texto}
      {!t.validado && (
        <sup
          title="Pendiente de validar: no se puede publicar"
          className="ml-1 rounded bg-yllt-naranja/15 px-1 text-[9px] font-normal uppercase tracking-wide text-yllt-naranja"
        >
          pendiente
        </sup>
      )}
    </>
  );
}

function Marco({ tienda, children }: { tienda: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-5 pt-4">
        <Link to="/qr/$tienda" params={{ tienda }} className="inline-flex items-center py-1">
          <img src="/brand/yllt-isotipo.png" alt="Yo Llevo la Tarta" className="h-7 w-auto" />
        </Link>
      </header>
      {children}
      <SiteFooter />
      <CookieConsent />
    </div>
  );
}

const QR_ABIERTO_CADA_MS = 60_000;

function PaginaQr() {
  const navigate = useNavigate();
  const { tienda } = Route.useParams();
  const { cat } = useCatalogo("qr", tienda);
  const reglas = useMemo(() => (cat ? reglasDe("qr", cat) : null), [cat]);
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const [errorAbierto, setErrorAbierto] = useState(false);
  const [vista, setVista] = useState<"elegir" | "checkout">("elegir");
  const [motorKey, setMotorKey] = useState(0);
  const [cesta, setCesta] = useState<ItemMotor[]>([]);
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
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
  const [done, setDone] = useState<{ numero: string | null } | null>(null);
  // T-024: el pedido de pasarela ya creado se guarda en el navegador (origen «qr»), para no crear otro
  // al volver de Redsys o recargar. Bloqueo de doble clic en «Pagar ahora».
  const enCurso = useRef(false);
  const restaurado = useRef(false);
  const [listo, setListo] = useState(false);

  // ¿Se puede pedir por QR ahora? Lo dice el servidor (qr_abierto); se vuelve a preguntar cada minuto.
  const comprobarAbierto = useCallback(async () => {
    const { data, error: e } = await supabaseYLLT.rpc("qr_abierto", { p_store: tienda });
    if (e) {
      setErrorAbierto(true);
      return;
    }
    setErrorAbierto(false);
    setAbierto(data === true);
  }, [tienda]);
  useEffect(() => {
    void comprobarAbierto();
    const t = setInterval(() => void comprobarAbierto(), QR_ABIERTO_CADA_MS);
    return () => clearInterval(t);
  }, [comprobarAbierto]);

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
    const seccion = leerLocal(almacenLocal(), ahora).qr;
    const datos = leerDatos(almacenSesion(), "qr", ahora);
    if (datos) {
      setNombre(datos.nombre ?? "");
      setEmail(datos.email ?? "");
    }
    setListo(true);
    const pedido = seccion?.pedido;
    if (!pedido) return;
    // Con un pedido ya creado (vuelta de Redsys, recarga), se vuelve al pago con la cesta guardada que siga siendo válida.
    const ctx = { reglas, cat };
    const guardada = (leerCesta(almacenLocal(), "qr", ahora)?.cesta ?? []).filter((i) =>
      itemValido(i, ctx),
    );
    if (guardada.length) {
      setCesta(guardada);
      setVista("checkout");
    }
    const emailPedido = datos?.email?.trim();
    if (!emailPedido) return; // sin email en esta pestaña se comprueba al pulsar «Pagar ahora»
    void consultarEstadoPago(pedido.id, emailPedido).then((r) => {
      const d = decidirAlCargar(estadoDeRespuesta(r));
      if (d === "ir_a_pago") {
        guardarPago({ pedido_id: pedido.id, email: emailPedido, origen: "qr", tienda });
        navigate({ to: "/web/pago", search: { p: pedido.id } });
      } else if (d === "olvidar") {
        olvidarPedido(almacenLocal(), "qr", Date.now());
      }
    });
  }, [cat, reglas, navigate, tienda]);

  // T-024: datos del formulario → solo sessionStorage (esta pestaña).
  useEffect(() => {
    if (!listo) return;
    guardarDatos(almacenSesion(), "qr", { nombre, email }, Date.now());
  }, [listo, nombre, email]);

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
  // A2: en el QR solo se piden nombre y email.
  const datosBase = useMemo(
    () => ({
      store_id: tienda,
      via: "qr" as const,
      items,
      cliente: { nombre: nombre.trim(), email: email.trim() },
    }),
    [tienda, items, nombre, email],
  );

  // Presupuesto: solo depende de la cesta.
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
        if (r.error === "qr_no_disponible") setAbierto(false);
      }
    }, 300);
    return () => {
      activo = false;
      clearTimeout(t);
    };
  }, [vista, items, quoteKey]);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const clienteOk = nombre.trim().length > 1 && emailOk;
  const puedePagar =
    !sending &&
    abierto === true &&
    items.length > 0 &&
    !!config &&
    aceptaCondiciones &&
    clienteOk &&
    !!presupuesto &&
    !presupuestoError &&
    !cargandoPresupuesto;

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
    const prep = await prepararPago("qr", JSON.stringify(datos), emailPedido, {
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
      guardarPago({ pedido_id: prep.pedidoId, email: emailPedido, origen: "qr", tienda });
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
      vaciarCestaGuardada("qr");
      olvidarPedido(almacenLocal(), "qr", Date.now());
      setDone({ numero: r.numero });
      return;
    }
    setError(
      r.error === "datos_cliente_no_validos"
        ? "Revisa tus datos: nombre y email."
        : mensajeError(r),
    );
    switch (r.error) {
      case "precio_actualizado":
        setQuoteKey((k) => k + 1);
        break;
      case "qr_no_disponible":
        setAbierto(false);
        break;
      case "condiciones_version_no_vigente":
        setAceptaCondiciones(false);
        setConfigKey((k) => k + 1);
        break;
    }
  };

  // Lleva a Redsys. Si el servidor no deja iniciar el pago, se muestra el motivo y se puede volver a intentar.
  const pagarConRedsys = async (pedido_id: number, emailPedido: string) => {
    const e = await irAPagar({ pedido_id, email: emailPedido, origen: "qr", tienda });
    if (!e) return; // el navegador ya está yendo a Redsys
    enCurso.current = false;
    setSending(false);
    if (e.error === "pedido_ya_pagado") {
      navigate({ to: "/web/pago", search: { p: pedido_id } });
      return;
    }
    setError(mensajePago(e));
    if (ERRORES_PEDIDO_NUEVO.includes(e.error)) olvidarPedido(almacenLocal(), "qr", Date.now());
    if (e.error === "qr_no_disponible") setAbierto(false);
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
      <Marco tienda={tienda}>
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
          <p className="max-w-xs text-lg font-bold">{AVISO_LISTO.texto}</p>
          <button
            type="button"
            onClick={() => {
              setDone(null);
              setCesta([]);
              setVista("elegir");
              setMotorKey((k) => k + 1);
            }}
            className="mt-6 rounded-full bg-primary px-8 py-4 text-lg font-extrabold text-primary-foreground shadow-card"
          >
            Hacer un pedido nuevo
          </button>
        </main>
      </Marco>
    );
  }

  // QR apagado, fuera de horario o tienda sin inaugurar: no se puede pedir.
  if (abierto === false || (abierto === null && errorAbierto)) {
    return (
      <Marco tienda={tienda}>
        <main
          className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center"
          data-qr="cerrado"
        >
          {errorAbierto ? (
            <>
              <p className="text-xl font-black">{mensajeError({ ok: false, error: "red" })}</p>
              <button
                type="button"
                className="font-black underline"
                onClick={() => void comprobarAbierto()}
              >
                Reintentar
              </button>
            </>
          ) : (
            <p className="max-w-xs text-2xl font-black">
              <Pend t={QR_NO_DISPONIBLE} />
            </p>
          )}
        </main>
      </Marco>
    );
  }

  if (abierto === null) {
    return (
      <Marco tienda={tienda}>
        <main className="flex-1 px-5 pt-6" role="status">
          <p className="font-bold text-muted-foreground">Cargando…</p>
        </main>
      </Marco>
    );
  }

  if (vista === "elegir" || !cat) {
    return (
      <Marco tienda={tienda}>
        <main className="flex-1 px-5 pb-16 pt-6" data-qr="abierto">
          <Motor
            key={motorKey}
            via="qr"
            tienda={tienda}
            nivelTitulo="h1"
            textoContinuar="Continuar"
            onContinuar={(e) => irACheckout(e.cesta)}
          />
        </main>
      </Marco>
    );
  }

  return (
    <Marco tienda={tienda}>
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pb-40 pt-5" data-vista="checkout">
        {presupuesto?.pago_simulado && (
          <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-center text-sm font-black uppercase tracking-wide text-foreground">
            MODO PRUEBAS — no se cobra
          </p>
        )}
        <h1 className="mb-4 text-3xl font-black leading-tight">Tu pedido</h1>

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

        <h2 className="mb-3 text-xl font-black">Tus datos</h2>
        <fieldset disabled={sending} className="grid gap-3">
          <Campo label="Nombre" autoComplete="given-name" value={nombre} onChange={setNombre} />
          <Campo
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={setEmail}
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
