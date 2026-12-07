"use client";

/** Widgets reutilizables (lección 8): ambos fronts los usan desde aquí. */
import { Activity, Database, Radio, Server } from "lucide-react";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { Health } from "@/lib/types";
import { cn } from "@/lib/utils";

export const COLORES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--primary)"];

type Dato = { nombre: string; cantidad: number };

function ChartCard({ titulo, descripcion, loading, children }: { titulo: string; descripcion?: string; loading?: boolean; children: ReactNode }) {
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

export function BarChartCard({ titulo, descripcion, datos, loading }: { titulo: string; descripcion?: string; datos: Dato[]; loading?: boolean }) {
  return (
    <ChartCard titulo={titulo} descripcion={descripcion} loading={loading}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={datos} margin={{ left: -16 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="nombre" tickLine={false} axisLine={false} fontSize={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
          <Tooltip cursor={{ fill: "var(--muted)" }} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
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

export function DonutChartCard({ titulo, descripcion, datos, loading }: { titulo: string; descripcion?: string; datos: Dato[]; loading?: boolean }) {
  return (
    <ChartCard titulo={titulo} descripcion={descripcion} loading={loading}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={datos} dataKey="cantidad" nameKey="nombre" innerRadius="55%" outerRadius="80%" paddingAngle={2}>
            {datos.map((_, i) => (
              <Cell key={i} fill={COLORES[i % COLORES.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export function ProgressKpi({ titulo, valor, total, detalle }: { titulo: string; valor: number; total: number; detalle?: string }) {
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
  PENDIENTE: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  EN_PROCESO: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  COMPLETADO: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  RECHAZADO: "bg-red-500/15 text-red-700 dark:text-red-300",
  INACTIVO: "bg-muted text-muted-foreground",
};

export function EstadoBadge({ estado }: { estado: string }) {
  return (
    <Badge variant="outline" className={cn("border-transparent font-medium", ESTADO_ESTILO[estado] ?? "bg-muted")}>
      {estado.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
    </Badge>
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
        kafka ? "bg-violet-500/15 text-violet-700 dark:text-violet-300" : "bg-orange-500/15 text-orange-700 dark:text-orange-300",
      )}
    >
      <Radio className="size-3" /> {kafka ? "Kafka" : "HTTP (Plan B)"}
    </span>
  );
}

export function ServiceHealthCard({ titulo, puerto, health, loading }: { titulo: string; puerto: number; health: Health | null; loading?: boolean }) {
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
            <span className={cn("flex items-center gap-1.5 text-xs font-medium", up ? "text-emerald-600" : health ? "text-amber-600" : "text-red-600")}>
              <span className={cn("size-2 rounded-full", up ? "bg-emerald-500" : health ? "bg-amber-500" : "bg-red-500")} />
              {up ? "En línea" : health ? "Degradado" : "Caído"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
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
