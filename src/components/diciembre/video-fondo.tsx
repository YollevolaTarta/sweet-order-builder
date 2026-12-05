// T-031 (B5, F-09): vídeo de fondo en bucle, sin sonido.
// - Una sola versión: se elige al cargar (menos de 1024 px: vertical 720; desde 1024 px: horizontal 1920).
//   El HTML del servidor no lleva `src`, así que nunca se descargan las dos.
// - `diferido`: el vídeo solo se asigna al acercarse a la pantalla (300 px antes).
// - «Reducir movimiento»: nunca se asigna; solo se ve el póster.
// - Póster con <picture>: el navegador descarga solo el de su tamaño.
import { useEffect, useRef, useState } from "react";

type Video = { movil: string; escritorio: string; posterMovil: string; posterEscritorio: string; alt: string };

export function VideoFondo({ v, diferido = false, prioridad = false, className = "" }: {
  v: Video; diferido?: boolean; prioridad?: boolean; className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elegir = () => setSrc(window.matchMedia("(min-width: 1024px)").matches ? v.escritorio : v.movil);
    if (!diferido || !("IntersectionObserver" in window)) { elegir(); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { elegir(); io.disconnect(); }
    }, { rootMargin: "300px 0px" });
    if (caja.current) io.observe(caja.current);
    return () => io.disconnect();
  }, [v, diferido]);

  return (
    <div ref={caja} className={`relative overflow-hidden ${className}`}>
      <picture>
        <source media="(min-width: 1024px)" srcSet={v.posterEscritorio} />
        <img src={v.posterMovil} alt={v.alt} decoding="async" loading={prioridad ? "eager" : "lazy"}
          {...(prioridad ? { fetchPriority: "high" as const } : {})}
          className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      {src && <video src={src} muted loop playsInline autoPlay preload="auto" aria-hidden="true" tabIndex={-1}
        className="absolute inset-0 h-full w-full object-cover" />}
    </div>
  );
}
