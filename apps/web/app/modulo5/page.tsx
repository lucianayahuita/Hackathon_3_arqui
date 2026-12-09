"use client";

/**
 * Portal de Inversionistas (M5) — dueña front: Luciana · back: Laura.
 * Read model CQRS: TIR, morosidad por segmento, flujo de caja proyectado y exposición
 * del fondo, refrescado cada 5 s. El inversionista solo ve su fondo (validado en backend).
 */
import { Info, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { BandaBadge, BarChartCard, DataSourceBadge, DonutChartCard, EstadoBadge, formatUsd } from "@/components/widgets";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { modulo } from "@/lib/modules";
import { useRol } from "@/lib/rol";
import type { Fondo, MetricaSnapshot, PosicionCredito } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

const BANDAS = ["A", "B", "C", "D"] as const;

/** Campos extra que devuelve GET /fondos/:id/metricas del backend de M5 (no están en el tipo compartido). */
type MetricasExtra = {
  metodoTir?: string;
  tirCalculable?: boolean;
  saldoEnMora?: number;
  morosidadPorSegmento?: { banda: string; saldoMora: number; saldoTotal: number; moraPct: number }[];
};

export default function InversionistasPage() {
  const m = modulo("m5");
  const rol = useRol();
  const esInversionista = rol?.id === "inversionista";

  // El inversionista consulta solo su fondo; Superintendencia y Admin ven todos.
  const fondosApi = useApi<Fondo[] | Fondo>(
    "m5",
    esInversionista ? "/fondos/mio" : "/fondos",
    esInversionista ? MOCKS_NEOLEND.m5.fondos[0] : MOCKS_NEOLEND.m5.fondos,
  );
  const fondos = useMemo(
    () => (fondosApi.data ? (Array.isArray(fondosApi.data) ? fondosApi.data : [fondosApi.data]) : []),
    [fondosApi.data],
  );
  const [fondoId, setFondoId] = useState<number | null>(null);
  const fondo = fondos.find((f) => f.id === fondoId) ?? fondos[0];
  const idActual = fondo?.id ?? MOCKS_NEOLEND.m5.fondos[0].id;

  const metricas = useApi<MetricaSnapshot>("m5", `/fondos/${idActual}/metricas`, { ...MOCKS_NEOLEND.m5.metricas, fondoId: idActual });
  const posiciones = useApi<PosicionCredito[]>(
    "m5",
    `/fondos/${idActual}/creditos`,
    MOCKS_NEOLEND.m5.posiciones.filter((p) => p.fondoId === idActual),
  );

  // Tiempo real: refresco cada 5 s.
  useEffect(() => {
    const id = setInterval(() => {
      void metricas.reload();
      void posiciones.reload();
    }, 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idActual]);

  const isMock = fondosApi.isMock || metricas.isMock;
  const pos = posiciones.data ?? [];

  // Morosidad por segmento = saldo en mora / saldo total, por banda.
  // El backend de M5 ya la calcula (morosidadPorSegmento); si no viene (mock), se calcula aquí.
  const extra = metricas.data as (MetricaSnapshot & MetricasExtra) | null;
  const moraPorBanda = BANDAS.map((b) => {
    const deBanda = pos.filter((p) => p.banda === b);
    const delBack = extra?.morosidadPorSegmento?.find((x) => x.banda === b);
    const saldo = delBack?.saldoTotal ?? deBanda.reduce((a, p) => a + p.saldo, 0);
    const enMora = delBack?.saldoMora ?? deBanda.filter((p) => p.diasMora > 0).reduce((a, p) => a + p.saldo, 0);
    const pct = delBack?.moraPct ?? (saldo > 0 ? (enMora / saldo) * 100 : 0);
    return { banda: b, saldo, pct, creditos: deBanda.length };
  });

  const colocadoPct = fondo ? (fondo.capitalColocado / fondo.capitalComprometido) * 100 : 0;
  const ultima = metricas.data ? new Date(metricas.data.fecha).toLocaleTimeString("es-BO") : null;

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={m.titulo}
        descripcion="Métricas en tiempo real de la cartera que fondea cada fondo: TIR, morosidad por segmento, flujo proyectado y exposición."
        icono={m.icono}
        acciones={
          <>
            <DataSourceBadge isMock={isMock} loading={!fondosApi.data} />
            <Button variant="outline" size="sm" onClick={() => Promise.all([fondosApi.reload(), metricas.reload(), posiciones.reload()])}>
              <RefreshCw /> Actualizar
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <Info />
          <AlertTitle>Portal de Inversionistas sin conexión</AlertTitle>
          <AlertDescription>Se muestran datos simulados. Levanta ms-modulo5 (puerto 3005) para ver la cartera en vivo.</AlertDescription>
        </Alert>
      )}

      {!fondosApi.data ? (
        <Skeleton className="h-10 w-80" />
      ) : fondos.length > 1 ? (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Fondo">
          {fondos.map((f) => (
            <Button key={f.id} size="sm" variant={f.id === fondo?.id ? "default" : "outline"} onClick={() => setFondoId(f.id)}>
              {f.nombre}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Fondo: <span className="font-medium text-foreground">{fondo?.nombre}</span>
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          titulo="TIR de la cartera"
          valor={<span className="tabular-nums">{metricas.data ? `${metricas.data.tir.toFixed(1)}%` : "—"}</span>}
          tono="ok"
          loading={!metricas.data}
          detalle={ultima ? `Actualizado ${ultima}${extra?.metodoTir ? " · Newton-Raphson" : ""}` : undefined}
        />
        <KpiCard
          titulo="Morosidad"
          valor={<span className="tabular-nums">{metricas.data ? `${metricas.data.moraPct.toFixed(1)}%` : "—"}</span>}
          tono={(metricas.data?.moraPct ?? 0) > 10 ? "danger" : "warn"}
          loading={!metricas.data}
          detalle={extra?.saldoEnMora !== undefined ? `En mora ${formatUsd(extra.saldoEnMora)}` : "Saldo en mora / saldo total"}
        />
        <KpiCard
          titulo="Capital colocado"
          valor={<span className="tabular-nums">{formatUsd(fondo?.capitalColocado ?? 0)}</span>}
          loading={!fondosApi.data}
          detalle={fondo ? `${colocadoPct.toFixed(0)}% de ${formatUsd(fondo.capitalComprometido)}` : undefined}
        />
        <KpiCard titulo="Créditos en cartera" valor={<span className="tabular-nums">{pos.length}</span>} loading={!posiciones.data} detalle={`${pos.filter((p) => p.diasMora > 0).length} con mora`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BarChartCard
            titulo="Flujo de caja proyectado"
            descripcion="Cuotas pendientes por mes ajustadas por probabilidad de default de cada banda (USD)"
            loading={!metricas.data}
            datos={(metricas.data?.flujoProyectado ?? []).map((f) => ({ nombre: f.mes, cantidad: f.monto }))}
          />
        </div>
        <DonutChartCard
          titulo="Exposición por banda"
          descripcion="% del capital colocado"
          loading={!metricas.data}
          datos={(metricas.data?.exposicion ?? []).map((e) => ({ nombre: `Banda ${e.nombre}`, cantidad: e.cantidad }))}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Morosidad por segmento</CardTitle>
            <CardDescription>Saldo en mora sobre saldo total de cada banda de score.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!posiciones.data ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              moraPorBanda.map((s) => (
                <div key={s.banda} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2">
                      <BandaBadge banda={s.banda} />
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {s.creditos} créditos · {formatUsd(s.saldo)}
                      </span>
                    </span>
                    <span className={cn("font-semibold tabular-nums", s.pct > 10 && "text-destructive")}>{s.pct.toFixed(1)}%</span>
                  </div>
                  <Progress value={s.pct} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Exposición frente al límite</CardTitle>
            <CardDescription>Un crédito solo se asigna al fondo si no supera su límite de exposición por banda.</CardDescription>
          </CardHeader>
          <CardContent>
            {!metricas.data || !fondo ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Banda</TableHead>
                    <TableHead className="text-right">Exposición</TableHead>
                    <TableHead className="text-right">Límite</TableHead>
                    <TableHead className="text-right">Margen</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {BANDAS.map((b) => {
                    const exp = metricas.data!.exposicion.find((e) => e.nombre === b)?.cantidad ?? 0;
                    const lim = fondo.limiteExposicionPct[b] ?? 0;
                    const margen = Math.round((lim - exp) * 10) / 10;
                    return (
                      <TableRow key={b}>
                        <TableCell>
                          <BandaBadge banda={b} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{exp}%</TableCell>
                        <TableCell className="text-right tabular-nums">{lim}%</TableCell>
                        <TableCell className={cn("text-right font-medium tabular-nums", margen < 0 && "text-destructive")}>
                          {margen >= 0 ? `+${margen}` : margen} pp
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Créditos del fondo</CardTitle>
          <CardDescription>Posiciones construidas a partir de eventos de créditos, desembolsos y cobranza.</CardDescription>
        </CardHeader>
        <CardContent>
          {!posiciones.data ? (
            <TableSkeleton />
          ) : pos.length === 0 ? (
            <EmptyState titulo="Sin créditos asignados" descripcion="Este fondo aún no tiene créditos en cartera." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Crédito</TableHead>
                  <TableHead>Banda</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead className="text-right">Tasa</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead className="text-right">Pagado</TableHead>
                  <TableHead className="text-right">Días de mora</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pos.map((p) => (
                  <TableRow key={String(p.creditoId)}>
                    <TableCell className="tabular-nums">#{p.creditoId}</TableCell>
                    <TableCell>
                      <BandaBadge banda={p.banda} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatUsd(p.monto)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.tasa}%</TableCell>
                    <TableCell className="text-right tabular-nums">{formatUsd(p.saldo)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatUsd(p.pagado)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", p.diasMora > 0 && "font-semibold text-destructive")}>{p.diasMora}</TableCell>
                    <TableCell>
                      <EstadoBadge estado={p.estado} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
