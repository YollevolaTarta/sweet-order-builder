// A7 · /tienda/<tienda>: kiosko de las tablets de la tienda (DEC-021). El cliente configura solo, con el mismo motor
// y el mismo orden que el QR (formato primero; foto solo en la tarta abierta).
// Tablet compartida (A3): nada se guarda en el navegador; «Empezar de nuevo» o 120 s sin uso → cesta limpia.
// Cobro: MARCADOR PROVISIONAL. Crear el pedido (crear_pedido_tienda), la sesión de dispositivo, el cobro con TPV o
// efectivo y el ticket son de la línea C (C3–C5). Hasta entonces el kiosko no crea pedidos ni se pone en servicio.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { euro } from "@/lib/menu";
import { Motor } from "@/components/motor/Motor";
import { KIOSKO_INACTIVIDAD_S, useCatalogo } from "@/lib/motor/hooks";
import type { EstadoMotor } from "@/lib/motor/estado";
import { resumenCesta } from "@/lib/motor/pedido";
import { reglasDe } from "@/lib/motor/reglas";

export const Route = createFileRoute("/tienda/$tienda")({
  head: () => ({
    meta: [{ title: "Yo Llevo la Tarta" }, { name: "robots", content: "noindex" }],
  }),
  component: Kiosko,
});

function Kiosko() {
  const { tienda } = Route.useParams();
  const { cat } = useCatalogo("kiosko", tienda);
  const reglas = useMemo(() => (cat ? reglasDe("kiosko", cat) : null), [cat]);
  // El motor se monta una sola vez por cliente (key): al ir al cobro se oculta, no se desmonta, para poder volver
  // a la cesta sin guardarla en ningún sitio. «Empezar de nuevo» o la inactividad cambian la key → cliente nuevo.
  const [cliente, setCliente] = useState(0);
  const [cobro, setCobro] = useState<EstadoMotor | null>(null);

  const nuevoCliente = () => {
    setCobro(null);
    setCliente((n) => n + 1);
  };

  // En el cobro, la misma regla de inactividad que el motor (A3): sin tocar la pantalla, cliente nuevo.
  useEffect(() => {
    if (!cobro) return;
    let t = setTimeout(nuevoCliente, KIOSKO_INACTIVIDAD_S * 1000);
    const tocar = () => {
      clearTimeout(t);
      t = setTimeout(nuevoCliente, KIOSKO_INACTIVIDAD_S * 1000);
    };
    const eventos = ["pointerdown", "keydown", "touchstart"] as const;
    eventos.forEach((ev) => window.addEventListener(ev, tocar, { passive: true }));
    return () => {
      clearTimeout(t);
      eventos.forEach((ev) => window.removeEventListener(ev, tocar));
    };
  }, [cobro]);

  const res = cobro && cat && reglas ? resumenCesta(cobro, reglas, cat) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-background" data-kiosko={tienda}>
      <header className="flex items-center justify-between px-6 pt-5">
        <img src="/brand/yllt-isotipo.png" alt="Yo Llevo la Tarta" className="h-8 w-auto" />
      </header>
      <main className="flex-1 px-6 pb-10 pt-6">
        <div hidden={!!cobro}>
          <Motor
            key={cliente}
            via="kiosko"
            tienda={tienda}
            nivelTitulo="h1"
            textoContinuar="Ir a pagar"
            onContinuar={(e) => setCobro(e)}
          />
        </div>
        {cobro && (
          <section className="mx-auto max-w-3xl space-y-5" data-vista="cobro">
            <h1 className="text-2xl font-black">Tu pedido</h1>
            <ul className="card-soft space-y-3 p-5">
              {res?.lineas.map((l) => (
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
            <p className="flex justify-between text-xl font-black">
              <span>Total</span>
              <span data-total>{res?.subtotal !== null && res ? euro(res.subtotal) : "—"}</span>
            </p>
            {/* Marcador técnico: el kiosko no se pone en servicio hasta la línea C (Dirección, 08/12/2026). */}
            <div
              role="note"
              className="rounded-xl border-2 border-dashed border-border p-4 text-sm font-bold"
              data-marcador="cobro"
            >
              Cobro en tienda (TPV o efectivo) pendiente de la línea C. Provisional: este kiosko no
              crea pedidos.
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCobro(null)}
                className="rounded-full border-2 border-border py-4 text-lg font-black"
              >
                Volver a la cesta
              </button>
              <button
                type="button"
                onClick={nuevoCliente}
                className="rounded-full border-2 border-border py-4 text-lg font-black"
              >
                Empezar de nuevo
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
