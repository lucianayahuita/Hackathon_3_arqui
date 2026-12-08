"use client";

/**
 * Layout de la app: sidebar filtrado por rol + header con usuario y "Cambiar rol".
 * Dueño: Axl. La pantalla /ingresar se dibuja ENCIMA (fixed inset-0 z-50).
 */
import { LogOut, Menu, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/components/shared";
import { INICIO, MODULOS, SISTEMA } from "@/lib/modules";
import { cerrarSesion, puedeVer, useRol } from "@/lib/rol";
import { cn } from "@/lib/utils";

function Navegacion({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const rol = useRol();
  const items = [INICIO, ...MODULOS].filter((m) => puedeVer(rol, m.href));
  return (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((m) => {
        const activo = m.href === "/" ? pathname === "/" : pathname.startsWith(m.href);
        const Icono = m.icono;
        return (
          <Link
            key={m.href}
            href={m.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
              activo ? "bg-sidebar-primary text-sidebar-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent",
            )}
          >
            <Icono className="size-4" />
            <span className="truncate">{m.titulo}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Marca() {
  return (
    <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-4">
      <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-xs font-bold tracking-tight text-sidebar-primary-foreground">
        {SISTEMA.sigla}
      </div>
      <div className="min-w-0 leading-tight">
        <p className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">
          {SISTEMA.nombre}
        </p>
        <p className="truncate text-xs text-sidebar-foreground/65">Crédito Digital · FinTech</p>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const rol = useRol();
  const [abierto, setAbierto] = useState(false);
  const enIngreso = pathname === "/ingresar";

  // Sin rol → a la pantalla de ingreso.
  useEffect(() => {
    if (rol === null && !enIngreso) router.replace("/ingresar");
  }, [rol, enIngreso, router]);

  if (enIngreso) return <>{children}</>;

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r bg-sidebar md:block">
        <Marca />
        <Navegacion />
      </aside>

      <Sheet open={abierto} onOpenChange={setAbierto}>
        <SheetContent side="left" className="w-64 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navegación</SheetTitle>
          <Marca />
          <Navegacion onNavigate={() => setAbierto(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-3 border-b bg-background/80 px-4 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setAbierto(true)} aria-label="Abrir menú">
            <Menu />
          </Button>
          <p className="hidden text-sm text-muted-foreground md:block">{SISTEMA.lema}</p>
          {rol && (
            <div className="flex items-center gap-3">
              <div className="text-right leading-tight">
                <p className="text-sm font-medium">{rol.usuario}</p>
                <p className="text-xs text-muted-foreground">{rol.nombre}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  cerrarSesion();
                  router.replace("/ingresar");
                }}
              >
                <LogOut /> Cambiar rol
              </Button>
            </div>
          )}
        </header>
        <main className="flex-1 p-4 md:p-6">
          {rol && !puedeVer(rol, pathname) ? (
            <EmptyState icono={ShieldAlert} titulo="Sin acceso" descripcion={`El rol ${rol.nombre} no puede ver esta sección.`} />
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
