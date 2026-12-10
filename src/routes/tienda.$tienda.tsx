// A7 · /tienda/<tienda>: kiosko de las tablets de la tienda (DEC-021). El cliente configura solo, con el mismo motor
// y el mismo orden que el QR (formato primero; foto solo en la tarta abierta).
// Tablet compartida (A3): nada se guarda en el navegador; «Empezar de nuevo» o 120 s sin uso → cesta limpia.
// Cobro: MARCADOR PROVISIONAL. Crear el pedido (crear_pedido_tienda), la sesión de dispositivo, el cobro con TPV o
// efectivo y el ticket son de la línea C (C3–C5). Hasta entonces el kiosko no crea pedidos ni se pone en servicio.
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { euro } from "@/lib/menu";
import { Motor } from "@/components/motor/Motor";
import { Boton } from "@/components/diciembre/piezas";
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
    <div
      className="dic flex min-h-dvh select-none flex-col bg-dic-rosa text-[18px]"
      data-kiosko={tienda}
    >
      <header className="flex items-center justify-between px-8 pt-6">
        <img src="/brand/yllt-isotipo.png" alt="Yo Llevo la Tarta" className="h-12 w-auto" />
        <span className="rounded-full bg-dic-rosa-claro px-5 py-2 text-[18px]">
          📍 {tienda.replace(/_/g, " ")}
        </span>
      </header>
      <main className="flex-1 px-8 pb-10 pt-6">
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
            <h1 className="font-cooper text-[44px] leading-tight">Tu pedido</h1>
            <ul className="space-y-3 rounded-[28px] bg-white p-6">
              {res?.lineas.map((l) => (
                <li
                  key={l.uid}
                  className="flex items-start justify-between gap-3 border-b border-dic-marron/10 pb-3 last:border-0"
                >
                  <span>
                    <span className="block font-cooper text-[26px] leading-tight">{l.titulo}</span>
                    {l.detalle.length > 0 && (
                      <span className="block text-[16px]">{l.detalle.join(" · ")}</span>
                    )}
                  </span>
                  <span className="shrink-0 font-cooper text-[26px]">
                    {l.precio !== null ? euro(l.precio) : "—"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="flex justify-between rounded-[28px] bg-white px-6 py-4 font-cooper text-[36px]">
              <span>Total</span>
              <span data-total>{res?.subtotal !== null && res ? euro(res.subtotal) : "—"}</span>
            </p>
            {/* Marcador técnico: el kiosko no se pone en servicio hasta la línea C (Dirección, 08/12/2026). */}
            <div
              role="note"
              className="rounded-[20px] border-2 border-dashed border-dic-marron/40 bg-dic-rosa-claro p-5 text-[16px]"
              data-marcador="cobro"
            >
              Cobro en tienda (TPV o efectivo) pendiente de la línea C. Provisional: este kiosko no
              crea pedidos.
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Boton
                variante="secundario"
                onClick={() => setCobro(null)}
                className="h-[112px] text-[30px]"
              >
                Volver a la cesta
              </Boton>
              <Boton variante="secundario" onClick={nuevoCliente} className="h-[112px] text-[30px]">
                Empezar de nuevo
              </Boton>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
