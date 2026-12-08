"use client";

/**
 * Ingreso por rol de NeoLend (7 roles, sesión simulada en localStorage).
 * La autorización real la valida cada microservicio con x-rol / x-usuario.
 * Se dibuja fixed inset-0 z-50 encima del AppShell (no toca archivos de Axl). Dueña: Luciana.
 */
import { ArrowRight, Check, Eye, EyeOff, Lock, ShieldCheck, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MODULOS, SISTEMA } from "@/lib/modules";
import { guardarRol, ROLES, rutaInicial, type Rol, type RolId } from "@/lib/rol";
import { cn } from "@/lib/utils";

function TopologyDiagram() {
  return (
    <svg
      viewBox="0 0 360 148"
      fill="none"
      aria-hidden="true"
      className="w-full max-w-sm text-zinc-400"
    >
      {/* Gateway node */}
      <rect x="8" y="48" width="76" height="52" rx="10" className="fill-zinc-900 stroke-zinc-700" strokeWidth="1.25" />
      <text x="46" y="71" textAnchor="middle" className="fill-zinc-100 text-[11px] font-medium">
        Gateway
      </text>
      <text x="46" y="87" textAnchor="middle" className="fill-zinc-400 text-[9px]">
        :3000
      </text>

      {/* Connector lines from Gateway to Event Bus */}
      <path d="M84 74 H136" className="stroke-zinc-600" strokeWidth="1.25" strokeDasharray="3 3" />

      {/* Event Bus */}
      <rect x="136" y="20" width="88" height="108" rx="12" className="fill-zinc-900/90 stroke-primary/70" strokeWidth="1.5" />
      <text x="180" y="68" textAnchor="middle" className="fill-zinc-100 text-[11px] font-semibold">
        Event Bus
      </text>
      <text x="180" y="84" textAnchor="middle" className="fill-zinc-400 text-[9px]">
        Redpanda · Plan B
      </text>

      {/* Microservice nodes */}
      {[
        { y: 14, label: "Crédito · Score" },
        { y: 56, label: "Pago · Cobro" },
        { y: 98, label: "Fondo · Fraude" },
      ].map((node) => (
        <g key={node.label}>
          <path d={`M224 ${node.y + 18} H264`} className="stroke-zinc-600" strokeWidth="1.25" />
          <rect
            x="264"
            y={node.y}
            width="88"
            height="36"
            rx="8"
            className="fill-zinc-900 stroke-zinc-700"
            strokeWidth="1.25"
          />
          <text
            x="308"
            y={node.y + 22}
            textAnchor="middle"
            className="fill-zinc-200 text-[9px] font-medium"
          >
            {node.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function resumenAcceso(rol: Rol): string {
  if (rol.rutas === "*") return `${MODULOS.length + 1} vistas`;
  return `${rol.rutas.length} ${rol.rutas.length === 1 ? "vista" : "vistas"}`;
}

export default function IngresarPage() {
  const router = useRouter();
  const [elegido, setElegido] = useState<RolId>("admin");
  const [identificador, setIdentificador] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);

  const rolActual = ROLES.find((r) => r.id === elegido) ?? ROLES[0];

  function entrar() {
    guardarRol(elegido);
    router.replace(rutaInicial(rolActual));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    entrar();
  }

  function onRadioKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "ArrowRight" && e.key !== "ArrowLeft") {
      return;
    }
    e.preventDefault();
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const next = (index + delta + ROLES.length) % ROLES.length;
    setElegido(ROLES[next].id);
  }

  return (
    <div className="fixed inset-0 z-50 grid bg-background lg:grid-cols-12">
      {/* Panel arquitectónico izquierdo */}
      <aside className="relative hidden flex-col justify-between bg-zinc-950 p-10 text-zinc-50 lg:col-span-5 lg:flex">
        <div className="flex items-center gap-3">
          <div className="grid size-10 place-items-center rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-bold tracking-tight text-zinc-50">
            {SISTEMA.sigla}
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-zinc-50">{SISTEMA.nombre}</p>
            <p className="text-xs text-zinc-400">Plataforma FinTech de crédito digital</p>
          </div>
        </div>

        <div className="space-y-8">
          <div className="space-y-3">
            <h2 className="max-w-sm text-3xl leading-[1.15] font-semibold tracking-[-0.025em] text-balance text-zinc-50">
              {SISTEMA.lema}
            </h2>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
              Scoring con datos alternativos, aprobación automática hasta USD 500 en menos de 90 segundos y trazabilidad firmada para la Superintendencia.
            </p>
          </div>

          <TopologyDiagram />
        </div>

        <p className="text-xs text-zinc-500">{SISTEMA.materia}</p>
      </aside>

      {/* Área principal de ingreso */}
      <main className="flex items-center justify-center overflow-y-auto px-6 py-10 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-xl space-y-7">
          {/* Marca compacta solo en móvil */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="grid size-9 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
              {SISTEMA.sigla}
            </div>
            <span className="text-sm font-semibold tracking-tight">{SISTEMA.nombre}</span>
          </div>

          <header className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
              Iniciar sesión
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Selecciona tu perfil: cada rol ve solo sus módulos y acciones.
            </p>
          </header>

          <form onSubmit={onSubmit} className="space-y-5">
            {/* Credenciales genéricas (listas para conectar al kata) */}
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="login-identificador" className="text-sm font-medium">
                  Usuario o correo
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-identificador"
                    type="text"
                    autoComplete="username"
                    value={identificador}
                    onChange={(e) => setIdentificador(e.target.value)}
                    placeholder={rolActual.usuario}
                    className="h-10 pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-clave" className="text-sm font-medium">
                    Contraseña
                  </Label>
                  <span className="text-xs text-muted-foreground">Opcional en prototipo</span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="login-clave"
                    type={verClave ? "text" : "password"}
                    autoComplete="current-password"
                    value={clave}
                    onChange={(e) => setClave(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 pr-10 pl-9"
                  />
                  <button
                    type="button"
                    onClick={() => setVerClave((prev) => !prev)}
                    aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {verClave ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Selector de rol */}
            <fieldset className="space-y-2.5">
              <legend className="text-sm font-medium text-foreground">Perfil de acceso</legend>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Perfil de acceso">
                {ROLES.map((r, index) => {
                  const seleccionado = elegido === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      role="radio"
                      aria-checked={seleccionado}
                      tabIndex={seleccionado ? 0 : -1}
                      onClick={() => setElegido(r.id)}
                      onDoubleClick={entrar}
                      onKeyDown={(e) => onRadioKeyDown(e, index)}
                      className={cn(
                        "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-[border-color,background-color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        seleccionado
                          ? "border-primary bg-primary/[0.04]"
                          : "border-border bg-card hover:bg-muted/50",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-150",
                          seleccionado
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/40 bg-background",
                        )}
                      >
                        {seleccionado && <Check className="size-2.5 stroke-[3]" />}
                      </span>
                      <span className="min-w-0 flex-1 space-y-0.5">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-foreground">{r.nombre}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {resumenAcceso(r)}
                          </span>
                        </span>
                        <span className="block text-xs leading-relaxed text-muted-foreground">
                          {r.descripcion}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <Button
              type="submit"
              className="h-10 w-full gap-2 transition-[background-color,transform] duration-150 ease-out active:scale-[0.99]"
            >
              Ingresar como {rolActual.nombre}
              <ArrowRight className="size-4" />
            </Button>
          </form>

          <footer className="flex items-start gap-2.5 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              Prototipo: la autenticación real está fuera de alcance. El rol elegido viaja en cada petición y los microservicios rechazan (403) las acciones no permitidas.
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
