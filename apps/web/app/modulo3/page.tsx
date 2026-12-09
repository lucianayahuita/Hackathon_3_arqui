"use client";

/**
 * Desembolsos (M3) — dueña front: Luciana · back: Elias.
 * Desembolsos multicanal (billetera, cuenta, corresponsal) con intentos, reintentos
 * por canal alterno e idempotencia por crédito. Reglas validadas en el backend.
 */
import { Building2, Info, RefreshCw, RotateCw, Store, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { DataSourceBadge, DonutChartCard, EstadoBadge, formatUsd } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { modulo } from "@/lib/modules";
import { puedeOperar, useRol } from "@/lib/rol";
import type { CanalConfig, CanalDesembolso, Desembolso, EstadoDesembolso, StatsM3 } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

const CANAL: Record<CanalDesembolso, { label: string; icono: typeof Wallet }> = {
  BILLETERA: { label: "Billetera digital", icono: Wallet },
  CUENTA: { label: "Cuenta bancaria", icono: Building2 },
  CORRESPONSAL: { label: "Corresponsal", icono: Store },
};
const FILTROS: ("TODOS" | EstadoDesembolso)[] = ["TODOS", "COMPLETADO", "EN_PROCESO", "PENDIENTE", "FALLIDO"];
// El backend de M3 agrega motivoFallo (no está en el tipo compartido de Axl).
const motivoFallo = (d: Desembolso) => (d as Desembolso & { motivoFallo?: string | null }).motivoFallo ?? null;
const fecha = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" }) : "—";

export default function DesembolsosPage() {
  const m = modulo("m3");
  const rol = useRol();
  const puedeReintentar = puedeOperar(rol, "analista");
  const esAdmin = puedeOperar(rol);

  const desembolsos = useApi<Desembolso[]>("m3", "/desembolsos", MOCKS_NEOLEND.m3.desembolsos);
  const canales = useApi<CanalConfig[]>("m3", "/canales", MOCKS_NEOLEND.m3.canales);
  const stats = useApi<StatsM3>("m3", "/stats", MOCKS_NEOLEND.m3.stats);

  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>("TODOS");
  const [seleccion, setSeleccion] = useState<number | null>(null);

  const lista = useMemo(
    () => (desembolsos.data ?? []).filter((d) => filtro === "TODOS" || d.estado === filtro),
    [desembolsos.data, filtro],
  );
  const actual = (desembolsos.data ?? []).find((d) => d.id === seleccion) ?? lista[0];
  const recargar = () => Promise.all([desembolsos.reload(), canales.reload(), stats.reload()]);

  async function reintentar(d: Desembolso) {
    try {
      await api.post("m3", `/desembolsos/${d.id}/reintentar`, {});
      toast.success(`Reintento enviado para el crédito #${d.creditoId}`);
      await recargar();
    } catch {
      /* toast en api.ts */
    }
  }

  async function alternarCanal(c: CanalConfig) {
    try {
      await api.patch("m3", `/canales/${c.canal}`, { habilitado: !c.habilitado });
      toast.success(`${CANAL[c.canal].label} ${c.habilitado ? "deshabilitado" : "habilitado"}`);
      await canales.reload();
    } catch {
      /* toast en api.ts */
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={m.titulo}
        descripcion="Entrega de los créditos aprobados por billetera digital, cuenta bancaria o corresponsal, con reintentos por canal alterno."
        icono={m.icono}
        acciones={
          <>
            <DataSourceBadge isMock={desembolsos.isMock} loading={!desembolsos.data} />
            <Button variant="outline" size="sm" onClick={recargar}>
              <RefreshCw /> Actualizar
            </Button>
          </>
        }
      />

      {desembolsos.isMock && (
        <Alert>
          <Info />
          <AlertTitle>Servicio de Desembolsos sin conexión</AlertTitle>
          <AlertDescription>Se muestran datos simulados. Levanta ms-modulo3 (puerto 3003) para operar en vivo.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          titulo="Monto desembolsado"
          valor={<span className="tabular-nums">{formatUsd(stats.data?.montoDesembolsado ?? stats.data?.montoTotal ?? 0)}</span>}
          loading={!stats.data}
        />
        <KpiCard titulo="Desembolsos" valor={<span className="tabular-nums">{stats.data?.total ?? 0}</span>} loading={!stats.data} />
        <KpiCard titulo="Tasa de éxito" valor={<span className="tabular-nums">{stats.data?.tasaExitoPct ?? 0}%</span>} tono="ok" loading={!stats.data} />
        <KpiCard titulo="Tiempo medio" valor={<span className="tabular-nums">{stats.data?.tiempoMedioMs ?? 0} ms</span>} loading={!stats.data} detalle="Desde la aprobación hasta la entrega" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Canales de desembolso</CardTitle>
          <CardDescription>Si un canal falla tras 3 intentos se usa el siguiente habilitado: billetera → cuenta → corresponsal.</CardDescription>
        </CardHeader>
        <CardContent>
          {!canales.data ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {canales.data.map((c) => {
                const Icono = CANAL[c.canal]?.icono ?? Wallet;
                return (
                  <div key={c.canal} className="space-y-3 rounded-xl border border-border p-4">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <Icono className="size-4 text-muted-foreground" /> {CANAL[c.canal]?.label ?? c.canal}
                      </span>
                      {c.habilitado ? <Badge>Habilitado</Badge> : <Badge variant="outline">Deshabilitado</Badge>}
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Latencia</dt>
                        <dd className="font-medium tabular-nums">{c.latenciaMs} ms</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Fallo</dt>
                        <dd className="font-medium tabular-nums">{c.tasaFalloPct}%</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Comisión</dt>
                        <dd className="font-medium tabular-nums">{c.comision}%</dd>
                      </div>
                    </dl>
                    <Button variant="outline" size="xs" disabled={!esAdmin} onClick={() => alternarCanal(c)} title={esAdmin ? undefined : "Solo el administrador gestiona canales"}>
                      {c.habilitado ? "Deshabilitar" : "Habilitar"}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Desembolsos</CardTitle>
              <CardDescription>Un crédito nunca se desembolsa dos veces (idempotencia por crédito).</CardDescription>
            </div>
            <div className="flex flex-wrap gap-1">
              {FILTROS.map((f) => (
                <Button key={f} size="xs" variant={filtro === f ? "default" : "outline"} onClick={() => setFiltro(f)}>
                  {f === "TODOS" ? "Todos" : f.replace("_", " ").toLowerCase()}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {!desembolsos.data ? (
              <TableSkeleton />
            ) : lista.length === 0 ? (
              <EmptyState titulo="Sin desembolsos" descripcion="No hay desembolsos con este filtro." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Crédito</TableHead>
                    <TableHead>Beneficiario</TableHead>
                    <TableHead>Canal</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acción</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.map((d) => (
                    <TableRow
                      key={d.id}
                      onClick={() => setSeleccion(d.id)}
                      className={cn("cursor-pointer transition-colors duration-150", actual?.id === d.id && "bg-primary/[0.06]")}
                    >
                      <TableCell className="tabular-nums">#{d.creditoId}</TableCell>
                      <TableCell>{d.beneficiario}</TableCell>
                      <TableCell className="text-xs">{CANAL[d.canal]?.label ?? d.canal}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatUsd(d.monto)}</TableCell>
                      <TableCell>
                        <EstadoBadge estado={d.estado} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={d.estado !== "FALLIDO" || !puedeReintentar}
                          title={d.estado !== "FALLIDO" ? "Solo se reintentan desembolsos fallidos" : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            void reintentar(d);
                          }}
                        >
                          <RotateCw /> Reintentar
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Detalle del desembolso</CardTitle>
            <CardDescription>{actual ? `Crédito #${actual.creditoId}` : "Sin selección"}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!desembolsos.data ? (
              <Skeleton className="h-48 w-full" />
            ) : actual ? (
              <>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Monto</dt>
                    <dd className="font-semibold tabular-nums">{formatUsd(actual.monto)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Destino (enmascarado)</dt>
                    <dd className="font-mono text-xs">{actual.destino}</dd>
                  </div>
                  {motivoFallo(actual) && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Motivo del fallo</dt>
                      <dd className="text-right text-destructive">{motivoFallo(actual)}</dd>
                    </div>
                  )}
                  {actual.codigoRetiro && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Código de retiro (72 h)</dt>
                      <dd className="font-mono text-base font-semibold">{actual.codigoRetiro}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Referencia</dt>
                    <dd className="font-mono text-xs">{actual.referenciaProveedor ?? "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Completado</dt>
                    <dd className="tabular-nums">{fecha(actual.completadoEn)}</dd>
                  </div>
                </dl>
                <div className="space-y-2">
                  <p className="text-sm font-medium">Intentos</p>
                  {(actual.intentos ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">Sin intentos registrados.</p>
                  ) : (
                    <ol className="space-y-2">
                      {actual.intentos!.map((it, i) => (
                        <li key={it.id} className="flex items-start justify-between gap-2 rounded-lg border border-border p-2.5 text-xs">
                          <span>
                            <span className="font-medium">
                              {i + 1}. {CANAL[it.canal]?.label ?? it.canal}
                            </span>
                            <span className="block text-muted-foreground">{it.detalle}</span>
                          </span>
                          <span className="text-right">
                            <EstadoBadge estado={it.resultado === "OK" ? "COMPLETADO" : "FALLIDO"} />
                            <span className="mt-1 block text-muted-foreground tabular-nums">{it.duracionMs} ms</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </>
            ) : (
              <EmptyState titulo="Sin desembolso" />
            )}
          </CardContent>
        </Card>
      </div>

      <DonutChartCard
        titulo="Desembolsos por canal"
        loading={!stats.data}
        datos={(stats.data?.porCanal ?? []).map((c) => ({ nombre: CANAL[c.nombre as CanalDesembolso]?.label ?? c.nombre, cantidad: c.cantidad }))}
      />
    </div>
  );
}
