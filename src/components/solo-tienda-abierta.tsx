// T-030 (B4): envuelve las páginas de la carta y del configurador de tienda. Mientras se comprueba no
// pinta nada (tampoco en el servidor); si la tienda no ha abierto, lleva a /web/diciembre sin dejar
// la página en el historial. Las páginas legales, /web/diciembre, /web/pago y /web/cancelar no lo usan.
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { STORE_ID } from "@/lib/menu";
import { consultarTiendaAbierta } from "@/lib/apertura";

export function SoloTiendaAbierta({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [abierta, setAbierta] = useState<boolean | null>(null);

  useEffect(() => {
    let vivo = true;
    consultarTiendaAbierta(STORE_ID).then((ok) => {
      if (!vivo) return;
      if (ok) setAbierta(true);
      else navigate({ to: "/web/diciembre", replace: true });
    });
    return () => {
      vivo = false;
    };
  }, [navigate]);

  return abierta ? <>{children}</> : null;
}

export function conTiendaAbierta<P extends object>(Pagina: ComponentType<P>) {
  function Protegida(props: P) {
    return (
      <SoloTiendaAbierta>
        <Pagina {...props} />
      </SoloTiendaAbierta>
    );
  }
  Protegida.displayName = `conTiendaAbierta(${Pagina.displayName ?? Pagina.name ?? "Pagina"})`;
  return Protegida;
}
