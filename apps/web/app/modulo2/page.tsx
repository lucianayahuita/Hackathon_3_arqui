"use client";

/**
 * Motor de Scoring (M2) — dueña front: Luciana · back: Laura.
 * Decisiones con score explicable (SHAP), estado del circuit breaker del buró
 * y modelos en ranuras azul/verde (blue/green sin downtime).
 * Reglas visibles aquí; se validan en el backend (solo ADMIN activa modelos o simula el buró).
 */
import { Info, PowerOff, RefreshCw, RotateCcw, Undo2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog, EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { BandaBadge, CircuitBreakerBadge, DataSourceBadge, ScoreGauge, ShapBars } from "@/components/widgets";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { modulo } from "@/lib/modules";
import { puedeOperar, useRol } from "@/lib/rol";
import type { DecisionScore, EstadoCircuitBreakerBuro, FuenteBuro, ModeloScoring, StatsM2 } from "@/lib/types";
import { useApi } from "@/lib/use-api";
import { cn } from "@/lib/utils";

const FUENTE: Record<FuenteBuro, string> = { EN_VIVO: "Buró en vivo", CACHE: "Caché 24 h", SIN_BURO: "Sin buró (−40 pts)" };
// El backend manda decimales crudos (0.5800000000000001): se redondean solo para mostrar.
const redondear = (v: unknown) => (typeof v === "number" ? Math.round(v * 100) / 100 : (v as string));
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });

export default function ScoringPage() {
  const m = modulo("m2");
  const rol = useRol();
  const esAdmin = puedeOperar(rol);

  const decisiones = useApi<DecisionScore[]>("m2", "/scores", MOCKS_NEOLEND.m2.decisiones);
  const modelos = useApi<ModeloScoring[]>("m2", "/modelos", MOCKS_NEOLEND.m2.modelos);
  const buro = useApi<EstadoCircuitBreakerBuro>("m2", "/buro/estado", MOCKS_NEOLEND.m2.buroEstado);
  const stats = useApi<StatsM2>("m2", "/stats", MOCKS_NEOLEND.m2.stats);

  const [seleccion, setSeleccion] = useState<number | string | null>(null);
  const [confirmarActivar, setConfirmarActivar] = useState<ModeloScoring | null>(null);

  // Estado del buró en tiempo real.
  useEffect(() => {
    const id = setInterval(() => void buro.reload(), 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lista = useMemo(() => decisiones.data ?? [], [decisiones.data]);
  const actual = useMemo(() => lista.find((d) => d.id === seleccion) ?? lista[0], [lista, seleccion]);
  const activo = (modelos.data ?? []).find((x) => x.activo);
  const isMock = decisiones.isMock || modelos.isMock;

  async function simularBuro(caido: boolean) {
    try {
      await api.post("m2", "/buro/simulacion", { caido, latenciaMs: caido ? 12000 : 800 });
      toast.success(caido ? "Buró simulado como caído: el circuito se abrirá tras 3 fallos" : "Buró restaurado");
      await buro.reload();
    } catch {
      /* toast en api.ts */
    }
  }

  async function activarModelo(modelo: ModeloScoring) {
    try {
      await api.post("m2", "/modelos/activar", { version: modelo.version });
      toast.success(`Modelo ${modelo.version} activo en ranura ${modelo.ranura.toLowerCase()} sin downtime`);
      await modelos.reload();
    } catch {
      /* toast en api.ts */
    }
  }

  async function rollback() {
    try {
      await api.post("m2", "/modelos/rollback");
      toast.success("Rollback aplicado: volvió la ranura anterior");
      await modelos.reload();
    } catch {
      /* toast en api.ts */
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={m.titulo}
        descripcion="Score explicable 300–850 con fuentes alternativas, buró protegido por circuit breaker y modelos azul/verde."
        icono={m.icono}
        acciones={
          <>
            <DataSourceBadge isMock={isMock} loading={decisiones.loading && !decisiones.data} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => Promise.all([decisiones.reload(), modelos.reload(), buro.reload(), stats.reload()])}
            >
              <RefreshCw /> Actualizar
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <Info />
          <AlertTitle>Motor de Scoring sin conexión</AlertTitle>
          <AlertDescription>Se muestran datos simulados. Levanta ms-modulo2 (puerto 3002) para operar en vivo.</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard titulo="Score promedio" valor={<span className="tabular-nums">{stats.data?.scorePromedio ?? "—"}</span>} loading={!stats.data} detalle="Rango 300–850" />
        <KpiCard titulo="Modelo activo" valor={activo?.version ?? stats.data?.modeloActivo ?? "—"} loading={!modelos.data} detalle={activo ? `Ranura ${activo.ranura.toLowerCase()}` : undefined} />
        <KpiCard
          titulo="Scoring medio"
          valor={<span className="tabular-nums">{stats.data?.duracionMediaMs ?? 0} ms</span>}
          tono={(stats.data?.duracionMediaMs ?? 0) < 60_000 ? "ok" : "danger"}
          loading={!stats.data}
          detalle="Meta: 95 % en menos de 60 s"
        />
        <KpiCard titulo="Aciertos de caché" valor={<span className="tabular-nums">{stats.data?.cacheHitPct ?? 0}%</span>} tono="warn" loading={!stats.data} detalle="Consultas al buró evitadas" />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Decisiones de score</CardTitle>
            <CardDescription>Selecciona una decisión para ver la explicación SHAP de cada variable.</CardDescription>
          </CardHeader>
          <CardContent>
            {!decisiones.data ? (
              <TableSkeleton />
            ) : lista.length === 0 ? (
              <EmptyState titulo="Sin decisiones" descripcion="Aún no llegaron solicitudes al motor de scoring." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Solicitud</TableHead>
                    <TableHead className="text-right">Score</TableHead>
                    <TableHead>Banda</TableHead>
                    <TableHead>Fuente buró</TableHead>
                    <TableHead>Modelo</TableHead>
                    <TableHead className="text-right">Duración</TableHead>
                    <TableHead>Hora</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lista.map((d) => (
                    <TableRow
                      key={d.id}
                      onClick={() => setSeleccion(d.id)}
                      className={cn("cursor-pointer transition-colors duration-150", actual?.id === d.id && "bg-primary/[0.06]")}
                    >
                      <TableCell className="tabular-nums">#{d.solicitudId}</TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">{d.score}</TableCell>
                      <TableCell>
                        <BandaBadge banda={d.banda} />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{FUENTE[d.fuenteBuro] ?? d.fuenteBuro}</TableCell>
                      <TableCell className="text-xs">{d.modeloVersion}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">{d.duracionMs} ms</TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">{hora(d.fecha)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Explicación del score</CardTitle>
            <CardDescription>
              {actual ? `Solicitud #${actual.solicitudId} · modelo ${actual.modeloVersion}` : "Sin selección"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!decisiones.data ? (
              <Skeleton className="h-64 w-full" />
            ) : actual ? (
              <>
                <ScoreGauge score={actual.score} banda={actual.banda} duracionMs={actual.duracionMs} />
                <ShapBars items={actual.shap.map((i) => ({ ...i, valor: redondear(i.valor), aporte: Number(redondear(i.aporte)) }))} />
                <p className="text-xs text-muted-foreground">
                  El modelo no usa variables demográficas protegidas (edad, género). Aporte = peso × (valor − media).
                </p>
              </>
            ) : (
              <EmptyState titulo="Sin decisión" />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Buró de crédito (SOAP · IBM Z)</CardTitle>
            <CardDescription>Timeout 3 s · 3 fallos abren el circuito 15 s · límite 10 consultas/s · caché 24 h.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!buro.data ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <>
                <CircuitBreakerBadge estado={buro.data.estado} fallos={buro.data.fallos} cacheHits={buro.data.cacheHits} />
                <dl className="grid grid-cols-3 gap-3 text-sm">
                  <div className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">Fallos seguidos</dt>
                    <dd className="text-lg font-semibold tabular-nums">{buro.data.fallos}/3</dd>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">Consultas/s</dt>
                    <dd className="text-lg font-semibold tabular-nums">{buro.data.llamadasPorSegundo}/10</dd>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <dt className="text-xs text-muted-foreground">Desde caché</dt>
                    <dd className="text-lg font-semibold tabular-nums">{buro.data.cacheHits}</dd>
                  </div>
                </dl>
                {buro.data.proximoIntento && (
                  <p className="text-xs text-muted-foreground tabular-nums">Próximo intento: {hora(buro.data.proximoIntento)}</p>
                )}
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={!esAdmin} onClick={() => simularBuro(true)} title={esAdmin ? undefined : "Solo el administrador simula el buró"}>
                <PowerOff /> Simular caída
              </Button>
              <Button variant="outline" size="sm" disabled={!esAdmin} onClick={() => simularBuro(false)}>
                <RotateCcw /> Restaurar buró
              </Button>
            </div>
            {!esAdmin && <p className="text-xs text-muted-foreground">Solo lectura: la simulación del buró es exclusiva del administrador.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Modelos azul / verde</CardTitle>
            <CardDescription>Se despliega en la ranura inactiva y se activa sin cortar el servicio. Cada decisión guarda su versión.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!modelos.data ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {(["AZUL", "VERDE"] as const).map((ranura) => {
                  const mod = modelos.data!.find((x) => x.ranura === ranura);
                  return (
                    <div
                      key={ranura}
                      className={cn("space-y-3 rounded-xl border p-4", mod?.activo ? "border-primary bg-primary/[0.04]" : "border-border")}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Ranura {ranura.toLowerCase()}</span>
                        {mod?.activo ? <Badge>Activo</Badge> : <Badge variant="outline">Inactivo</Badge>}
                      </div>
                      {mod ? (
                        <>
                          <p className="text-2xl font-semibold">{mod.version}</p>
                          <ul className="space-y-1 text-xs">
                            {Object.entries(mod.pesos).map(([k, v]) => (
                              <li key={k} className="flex justify-between gap-2">
                                <span className="text-muted-foreground">{k}</span>
                                <span className="tabular-nums">{v}</span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-xs text-muted-foreground tabular-nums">Umbral {mod.umbral} · intercepto {mod.intercepto}</p>
                          {!mod.activo && (
                            <Button size="sm" className="w-full" disabled={!esAdmin} onClick={() => setConfirmarActivar(mod)}>
                              <Upload /> Activar {mod.version}
                            </Button>
                          )}
                        </>
                      ) : (
                        <p className="text-sm text-muted-foreground">Ranura libre</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <Button variant="outline" size="sm" disabled={!esAdmin} onClick={rollback}>
              <Undo2 /> Rollback
            </Button>
            {!esAdmin && <p className="text-xs text-muted-foreground">Solo el administrador puede activar modelos o hacer rollback.</p>}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={!!confirmarActivar}
        onOpenChange={(v) => !v && setConfirmarActivar(null)}
        titulo={`Activar modelo ${confirmarActivar?.version ?? ""}`}
        descripcion="Las solicitudes en curso terminan con el modelo actual; las nuevas usarán este modelo. Se puede volver atrás con rollback."
        confirmar="Activar sin downtime"
        onConfirm={async () => {
          if (confirmarActivar) await activarModelo(confirmarActivar);
        }}
      />
    </div>
  );
}
