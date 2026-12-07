"use client";

/**
 * Ingreso por rol (SIMULADO, sin contraseña). Dueña: Luciana.
 * Se dibuja fixed inset-0 z-50 ENCIMA del layout para no tocar archivos de Axl (lección 7).
 * Imagen: colocar public/ingreso.jpg (si no existe se ve el degradado).
 */
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MODULOS, SISTEMA } from "@/lib/modules";
import { guardarRol, ROLES, type RolId } from "@/lib/rol";
import { cn } from "@/lib/utils";

export default function IngresarPage() {
  const router = useRouter();
  const [elegido, setElegido] = useState<RolId>("admin");

  function entrar() {
    guardarRol(elegido);
    const rol = ROLES.find((r) => r.id === elegido)!;
    router.replace(rol.rutas === "*" || rol.rutas.includes("/") ? "/" : rol.rutas[0]);
  }

  return (
    <div className="fixed inset-0 z-50 grid bg-background lg:grid-cols-2">
      {/* Izquierda: imagen / marca */}
      <div className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-indigo-700 to-slate-900" />
        <div className="absolute inset-0 bg-[url('/ingreso.jpg')] bg-cover bg-center opacity-40 mix-blend-overlay" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_45%)]" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <div className="flex items-center gap-2">
            <div className="grid size-10 place-items-center rounded-xl bg-white/15 font-bold backdrop-blur">{SISTEMA.sigla}</div>
            <span className="text-lg font-semibold">{SISTEMA.nombre}</span>
          </div>
          <div className="max-w-md space-y-4">
            <h2 className="text-4xl leading-tight font-semibold">{SISTEMA.lema}</h2>
            <ul className="space-y-2 text-sm text-white/80">
              {MODULOS.slice(0, 4).map((m) => (
                <li key={m.key} className="flex items-center gap-2">
                  <Check className="size-4" /> {m.titulo}
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-white/60">{SISTEMA.materia}</p>
        </div>
      </div>

      {/* Derecha: selección de rol */}
      <div className="flex items-center justify-center overflow-y-auto p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold">Ingresar</h1>
            <p className="text-sm text-muted-foreground">Elige un rol para continuar. Cada rol ve solo sus módulos.</p>
          </div>
          <div className="grid gap-3" role="radiogroup">
            {ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={elegido === r.id}
                onClick={() => setElegido(r.id)}
                onDoubleClick={entrar}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors hover:bg-muted/60",
                  elegido === r.id && "border-primary bg-primary/5 ring-2 ring-primary/30",
                )}
              >
                <div className={cn("mt-0.5 grid size-5 place-items-center rounded-full border", elegido === r.id && "border-primary bg-primary text-primary-foreground")}>
                  {elegido === r.id && <Check className="size-3" />}
                </div>
                <div>
                  <p className="font-medium">{r.nombre}</p>
                  <p className="text-sm text-muted-foreground">{r.descripcion}</p>
                </div>
              </button>
            ))}
          </div>
          <Button className="h-10 w-full" onClick={entrar}>
            Entrar como {ROLES.find((r) => r.id === elegido)?.nombre} <ArrowRight />
          </Button>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="size-4" /> Prototipo: selección de rol simulada, sin autenticación real.
          </p>
        </div>
      </div>
    </div>
  );
}
