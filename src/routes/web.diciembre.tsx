import { createFileRoute, redirect } from "@tanstack/react-router";

// A4 (Dirección, 08/12/2026): la venta de kits vive en /kit. /web/diciembre redirige allí para que los
// enlaces antiguos sigan funcionando. La landing B5 se conserva como portada de /kit.
export const Route = createFileRoute("/web/diciembre")({
  beforeLoad: () => {
    throw redirect({ to: "/kit", replace: true });
  },
});
