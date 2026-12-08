import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { CookieConsent } from "@/components/cookie-consent";

export const Route = createFileRoute("/web")({
  component: WebLayout,
});

function WebLayout() {
  // T-031 (B5): /web/diciembre trae su propia cabecera y su propio pie (diseño B5_entrega_v1). El resto, igual.
  // A5: el carrito antiguo (WebOrderProvider) ya no se usa: la recogida vive en /recoger con el motor.
  const propia = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") === "/web/diciembre" });
  return (
      <div className="flex min-h-dvh flex-col bg-background">
        {!propia && <header className="flex items-center justify-between px-5 pt-4">
          <Link to="/recoger" className="inline-flex items-center py-1">
            <img src="/brand/yllt-isotipo.png" alt="Yo Llevo la Tarta" className="h-7 w-auto" />
          </Link>
        </header>}
        <Outlet />
        {!propia && <SiteFooter />}
        <CookieConsent />
      </div>
  );
}
