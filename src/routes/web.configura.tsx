import { createFileRoute, redirect } from "@tanstack/react-router";

// A5 (Dirección, 08/12/2026): la recogida en tienda vive en /recoger, su dirección permanente. Esta página
// antigua redirige allí para que los enlaces sigan funcionando. Sin tienda abierta, /recoger lleva a /kit.
export const Route = createFileRoute("/web/configura")({
  beforeLoad: () => {
    throw redirect({ to: "/recoger", replace: true });
  },
});
