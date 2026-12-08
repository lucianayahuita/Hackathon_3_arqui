"use client";

/**
 * Widgets reutilizables NeoLend Financial Corp.
 * Ambos fronts (Axl y Luciana) importan desde "@/components/widgets".
 */
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Radio,
  Server,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { BandaScore, EstadoBuro, Health, NivelRiesgoFraude, ShapItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COLORES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--primary)",
];

const USD_FMT = new Intl.NumberFormat("es-BO", { style: "currency", currency: "USD" });

/** Formatea montos en USD con dígitos tabulares consistentes. */
export function formatUsd(monto: number): string {
  return USD_FMT.format(Number.isFinite(monto) ? monto : 0);
}

type Dato = { nombre: string; cantidad: number };

function ChartCard({
  titulo,
  descripcion,
  loading,
  children,
}: {
  titulo: string;
  descripcion?: string;
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        {descripcion && <CardDescription>{descripcion}</CardDescription>}
      </CardHeader>
      <CardContent className="h-64">{loading ? <Skeleton className="h-full w-full" /> : children}</CardContent>
    </Card>
  );
}

export function BarChartCard({
  titulo,
  descripcion,
  datos,
  loading,
}: {
  titulo: string;
  descripcion?: string;
  datos: Dato[];
  loading?: boolean;
}) {
  return (
    <ChartCard titulo={titulo} descripcion={descripcion} loading={loading}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{ left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="nombre" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
          />
          <Bar dataKey="cantidad" radius={[6, 6, 0, 0]}>
            {datos.map((_, i) => (
              <Cell key={i} fill={COLORES[i % COLORES.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function DonutChartCard({
  titulo,
  descripcion,
  datos,
  loading,
}: {
  titulo: string;
  descripcion?: string;
  datos: Dato[];
  loading?: boolean;
}) {
  return (
    <ChartCard titulo={titulo} descripcion={descripcion} loading={loading}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={datos} dataKey="cantidad" nameKey="nombre" innerRadius="55%" outerRadius="80%" paddingAngle={2}>
            {datos.map((_, i) => (
              <Cell key={i} fill={COLORES[i % COLORES.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }}
          />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function ProgressKpi({
  titulo,
  valor,
  total,
  detalle,
}: {
  titulo: string;
  valor: number;
  total: number;
  detalle?: string;
}) {
  const pct = total > 0 ? Math.round((valor / total) * 100) : 0;
  return (
    <Card>
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between">
          <p className="text-sm text-muted-foreground">{titulo}</p>
          <p className="text-2xl font-semibold tabular-nums">{pct}%</p>
        </div>
        <Progress value={pct} />
        <p className="text-xs text-muted-foreground">{detalle ?? `${valor} de ${total}`}</p>
      </CardContent>
    </Card>
  );
}

const ESTADO_ESTILO: Record<string, string> = {
  // Base y Créditos (M1)
  PENDIENTE: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  RECIBIDA: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  EN_PROCESO: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  EN_EVALUACION: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  REVISION_MANUAL: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  APROBADA_AUTOMATICA: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  APROBADA_MANUAL: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  APROBADO: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  COMPLETADO: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  DESEMBOLSADA: "bg-teal-500/15 text-teal-800 dark:text-teal-300",
  DESEMBOLSADO: "bg-teal-500/15 text-teal-800 dark:text-teal-300",
  RECHAZADO: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  RECHAZADA: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  FALLIDO: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  // Cobranza (M4)
  VIGENTE: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  PAGADA: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  EN_MORA: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  VENCIDA: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  EN_COBRANZA: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  REESTRUCTURADO: "bg-indigo-500/15 text-indigo-800 dark:text-indigo-300",
  CANCELADO: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  // Scoring Blue/Green (M2)
  AZUL: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
  VERDE: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
  INACTIVO: "bg-muted text-muted-foreground",
};

export function EstadoBadge({ estado }: { estado: string }) {
  return (
    <Badge variant="outline" className={cn("border-transparent font-medium", ESTADO_ESTILO[estado] ?? "bg-muted")}>
      {estado.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
    </Badge>
  );
}

/** Banda de riesgo crediticio A (mejor) → D (mayor riesgo). */
export function BandaBadge({ banda }: { banda: BandaScore | string }) {
  const estilos: Record<string, string> = {
    A: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    B: "bg-sky-500/15 text-sky-800 dark:text-sky-300",
    C: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    D: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  };
  return (
    <Badge variant="outline" className={cn("border-transparent font-semibold tabular-nums", estilos[banda] ?? "bg-muted")}>
      Banda {banda}
    </Badge>
  );
}

/** Nivel de riesgo de fraude biométrico (BAJO / MEDIO / ALTO). */
export function RiesgoBadge({ riesgo }: { riesgo: NivelRiesgoFraude | string }) {
  const estilos: Record<string, string> = {
    BAJO: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
    MEDIO: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    ALTO: "bg-rose-500/15 text-rose-800 dark:text-rose-300",
  };
  return (
    <Badge variant="outline" className={cn("border-transparent font-medium", estilos[riesgo] ?? "bg-muted")}>
      Riesgo {riesgo.toLowerCase()}
    </Badge>
  );
}

/** Indicador calibrado de Score Crediticio (300–850) con umbral de aprobación automática en 650. */
export function ScoreGauge({
  score,
  banda,
  duracionMs,
}: {
  score: number;
  banda: BandaScore;
  duracionMs?: number;
}) {
  const clamped = Math.max(300, Math.min(850, score));
  const pct = (clamped - 300) / (850 - 300);
  const r = 64;
  const halfCirc = Math.PI * r;
  const dashOffset = halfCirc * (1 - pct);
  const strokeColor =
    banda === "A"
      ? "stroke-emerald-600"
      : banda === "B"
        ? "stroke-sky-600"
        : banda === "C"
          ? "stroke-amber-500"
          : "stroke-rose-600";

  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-card p-4">
      <svg viewBox="0 0 160 96" className="w-44 overflow-visible" aria-label={`Score ${score}, banda ${banda}`}>
        <path
          d="M 16 84 A 64 64 0 0 1 144 84"
          fill="none"
          className="stroke-muted"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 16 84 A 64 64 0 0 1 144 84"
          fill="none"
          className={cn(strokeColor, "transition-[stroke-dashoffset] duration-300 ease-out")}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={halfCirc}
          strokeDashoffset={dashOffset}
        />
        <text x="80" y="66" textAnchor="middle" className="fill-foreground text-3xl font-bold tabular-nums">
          {score}
        </text>
        <text x="80" y="84" textAnchor="middle" className="fill-muted-foreground text-[11px]">
          de 850 pts
        </text>
      </svg>
      <div className="flex items-center gap-2">
        <BandaBadge banda={banda} />
        {duracionMs !== undefined && (
          <span className="text-xs text-muted-foreground tabular-nums">{duracionMs} ms</span>
        )}
      </div>
      <div className="flex w-full justify-between px-2 text-[11px] text-muted-foreground tabular-nums">
        <span>300</span>
        <span>Umbral 650</span>
        <span>850</span>
      </div>
    </div>
  );
}

/** Barras divergentes de explicabilidad SHAP (aporte positivo a la derecha, negativo a la izquierda). */
export function ShapBars({ items }: { items: ShapItem[] }) {
  const maxAbs = Math.max(1, ...items.map((i) => Math.abs(i.aporte)));
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const positivo = item.aporte >= 0;
        const widthPct = Math.min(100, Math.round((Math.abs(item.aporte) / maxAbs) * 100));
        return (
          <div key={item.variable} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="truncate font-medium text-foreground">{item.variable}</span>
              <span className="flex shrink-0 items-center gap-2 tabular-nums">
                <span className="text-muted-foreground">{String(item.valor)}</span>
                <span className={cn("font-semibold", positivo ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400")}>
                  {positivo ? `+${item.aporte}` : item.aporte}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-2 items-center gap-0.5">
              <div className="flex h-2 justify-end overflow-hidden rounded-l-full bg-muted">
                {!positivo && (
                  <div
                    className="h-full rounded-l-full bg-rose-500 transition-[width] duration-200"
                    style={{ width: `${widthPct}%` }}
                  />
                )}
              </div>
              <div className="flex h-2 justify-start overflow-hidden rounded-r-full bg-muted">
                {positivo && (
                  <div
                    className="h-full rounded-r-full bg-emerald-600 transition-[width] duration-200"
                    style={{ width: `${widthPct}%` }}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Estado del Circuit Breaker del Buró de Crédito IBM Z. */
export function CircuitBreakerBadge({
  estado,
  fallos,
  cacheHits,
}: {
  estado: EstadoBuro | string;
  fallos?: number;
  cacheHits?: number;
}) {
  const config: Record<string, { label: string; cls: string; icon: typeof CheckCircle2 }> = {
    CERRADO: {
      label: "Buró operativo (Cerrado)",
      cls: "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
      icon: CheckCircle2,
    },
    SEMIABIERTO: {
      label: "Buró en prueba (Semiabierto)",
      cls: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
      icon: Zap,
    },
    ABIERTO: {
      label: "Circuito abierto (Caché / Fallback)",
      cls: "border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300",
      icon: AlertTriangle,
    },
  };
  const c = config[estado] ?? config.CERRADO;
  const Icon = c.icon;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", c.cls)}>
      <Icon className="size-3.5" />
      <span>{c.label}</span>
      {fallos !== undefined && <span className="tabular-nums opacity-75">· {fallos} fallos</span>}
      {cacheHits !== undefined && <span className="tabular-nums opacity-75">· {cacheHits} caché</span>}
    </span>
  );
}

/** Insignia de integridad criptográfica (Hash SHA-256 + Firma Ed25519 — MVP 4). */
export function FirmaBadge({
  valido,
  hash,
  firma,
}: {
  valido: boolean;
  hash?: string | null;
  firma?: string | null;
}) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium",
        valido
          ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
          : "border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-300",
      )}
    >
      {valido ? <ShieldCheck className="size-3.5 shrink-0" /> : <ShieldAlert className="size-3.5 shrink-0" />}
      <span>{valido ? "Firma Ed25519 válida" : "Alteración detectada"}</span>
      {(hash || firma) && (
        <code className="font-mono text-[11px] opacity-80">
          {(hash ?? firma ?? "").slice(0, 12)}…
        </code>
      )}
    </div>
  );
}

/** "En vivo" (backend real) vs "Simulado" (mock). Siempre visible en pantallas con datos. */
export function DataSourceBadge({ isMock, loading }: { isMock: boolean; loading?: boolean }) {
  if (loading) return <Badge variant="outline">Cargando…</Badge>;
  return isMock ? (
    <Badge variant="outline" className="border-amber-500/40 text-amber-700 dark:text-amber-300">
      Datos simulados
    </Badge>
  ) : (
    <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
      <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" /> En vivo
    </Badge>
  );
}

/** Canal por el que llegó/salió un evento. */
export function ModoChip({ modo }: { modo: "kafka" | "http" | string }) {
  const kafka = modo === "kafka";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        kafka
          ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
          : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
      )}
    >
      <Radio className="size-3" /> {kafka ? "Kafka" : "HTTP (Plan B)"}
    </span>
  );
}

export function ServiceHealthCard({
  titulo,
  puerto,
  health,
  loading,
}: {
  titulo: string;
  puerto: number;
  health: Health | null;
  loading?: boolean;
}) {
  const up = health?.status === "ok";
  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Server className="size-4 text-muted-foreground" /> {titulo}
          </div>
          {loading ? (
            <Skeleton className="h-5 w-14" />
          ) : (
            <span
              className={cn(
                "flex items-center gap-1.5 text-xs font-medium",
                up ? "text-emerald-600" : health ? "text-amber-600" : "text-rose-600",
              )}
            >
              <span className={cn("size-2 rounded-full", up ? "bg-emerald-500" : health ? "bg-amber-500" : "bg-rose-500")} />
              {up ? "En línea" : health ? "Degradado" : "Caído"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground tabular-nums">
          <span>:{puerto}</span>
          <span className="flex items-center gap-1">
            <Database className="size-3" /> BD {health?.db ?? "—"}
          </span>
          <span className="flex items-center gap-1">
            <Activity className="size-3" /> {health ? (health.eventos.kafka === "up" ? "Kafka" : "Plan B HTTP") : "—"}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
