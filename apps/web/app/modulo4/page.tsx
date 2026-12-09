"use client";

/**
 * Módulo 4 · Servicio de Cobranza (planes de cuotas francesas, pagos, mora, recordatorios, acuerdos y buró).
 * Dueño: Axl (back: Jean · ms-modulo4 :3004).
 * Conectado al backend real vía /api/m4/* con fallback a MOCKS_NEOLEND.m4.
 */
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileWarning,
  MessageSquare,
  ReceiptText,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BandaBadge, DataSourceBadge, EstadoBadge, formatUsd } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { useRol } from "@/lib/rol";
import type { CanalGestion, Cuota, PlanPago, StatsM4 } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Modulo4CobranzaPage() {
  const rol = useRol();
  const rolUpper = (rol?.id ?? "").toUpperCase();
  const esSolicitante = rolUpper === "SOLICITANTE";
  const esCobranza = rolUpper === "COBRANZA";
  const puedePagar = esCobranza || esSolicitante;
  const puedeProcesar = esCobranza || rolUpper === "ADMIN" || !rol;
  const rutaPlanes = esSolicitante ? "/planes/mios" : "/planes";

  const {
    data: planesApi,
    loading,
    isMock: isMockPlanes,
    reload: reloadPlanes,
  } = useApi<PlanPago[]>("m4", rutaPlanes, MOCKS_NEOLEND.m4.planes);
  const {
    data: statsApi,
    loading: loadingStats,
    isMock: isMockStats,
    reload: reloadStats,
  } = useApi<StatsM4>("m4", "/stats", MOCKS_NEOLEND.m4.stats);

  const isMock = isMockPlanes && isMockStats;
  const stats = statsApi ?? MOCKS_NEOLEND.m4.stats;
  const planes = planesApi ?? MOCKS_NEOLEND.m4.planes;

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [seleccionadoId, setSeleccionadoId] = useState<number | null>(null);
  const [detallePlan, setDetallePlan] = useState<PlanPago | null>(null);
  const [canalRecordatorio, setCanalRecordatorio] = useState<CanalGestion>("WHATSAPP");
  const [nuevoPlazo, setNuevoPlazo] = useState("12");
  const [montoAcuerdo, setMontoAcuerdo] = useState("250");
  const [enviando, setEnviando] = useState(false);

  const filtrados = useMemo(() => {
    return planes.filter((p) => {
      const okEstado = filtroEstado === "TODOS" || p.estado === filtroEstado;
      const q = busqueda.trim().toLowerCase();
      const okQ = !q || p.cliente.toLowerCase().includes(q) || String(p.creditoId).toLowerCase().includes(q);
      return okEstado && okQ;
    });
  }, [planes, filtroEstado, busqueda]);

  const planSeleccionadoLista = planes.find((p) => p.id === seleccionadoId) ?? filtrados[0] ?? null;
  const planActual =
    detallePlan && planSeleccionadoLista && detallePlan.id === planSeleccionadoLista.id
      ? detallePlan
      : planSeleccionadoLista;

  function reloadAll() {
    reloadPlanes();
    reloadStats();
    if (planActual && !isMock && !esSolicitante) {
      void cargarDetalle(planActual.id);
    }
  }

  async function cargarDetalle(id: number) {
    setSeleccionadoId(id);
    if (isMock || esSolicitante) return;
    try {
      const det = await api.get<PlanPago>("m4", `/planes/${id}`, { silencioso: true });
      setDetallePlan(det);
    } catch {
      /* conserva datos de la lista */
    }
  }

  async function procesarMora() {
    setEnviando(true);
    try {
      await api.post("m4", "/mora/procesar", {});
      toast.success("Mora recalculada y recordatorios automáticos despachados.");
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function generarReporteBuro() {
    setEnviando(true);
    try {
      await api.post("m4", "/reportes/buro", {});
      toast.success("Reporte del periodo generado para burós de crédito.");
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function registrarPago(cuota: Cuota) {
    const pendiente = Math.max(0.01, Math.round((Number(cuota.total) - Number(cuota.pagado)) * 100) / 100);
    setEnviando(true);
    try {
      await api.post("m4", "/pagos", {
        cuotaId: cuota.id,
        monto: pendiente,
        canal: "BILLETERA",
      });
      toast.success(`Pago de ${formatUsd(pendiente)} registrado en cuota #${cuota.numero}.`);
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function enviarRecordatorio(plan: PlanPago) {
    setEnviando(true);
    try {
      await api.post("m4", `/planes/${plan.id}/recordatorio`, {
        canal: canalRecordatorio,
        mensaje: `Recordatorio de cuota pendiente (${plan.cliente})`,
      });
      toast.success(`Recordatorio enviado por ${canalRecordatorio}.`);
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function crearAcuerdo(plan: PlanPago) {
    const montoNum = Number(montoAcuerdo) || 0;
    if (montoNum <= 0) {
      toast.error("Ingresa un monto válido para el acuerdo de pago.");
      return;
    }
    setEnviando(true);
    try {
      await api.post("m4", `/planes/${plan.id}/acuerdos`, {
        monto: montoNum,
        detalle: `Acuerdo de pago por ${formatUsd(montoNum)}`,
      });
      toast.success("Acuerdo de pago registrado.");
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function reestructurar(plan: PlanPago) {
    if (plan.estado !== "EN_MORA") {
      toast.error("RN-4.4: Solo se pueden reestructurar planes en estado EN_MORA.");
      return;
    }
    setEnviando(true);
    try {
      await api.post("m4", `/planes/${plan.id}/reestructurar`, {
        plazoMeses: Number(nuevoPlazo) || 12,
        detalle: `Reestructuración a ${nuevoPlazo} meses`,
      });
      toast.success(`Plan #${plan.id} reestructurado a ${nuevoPlazo} meses.`);
      reloadAll();
    } catch {
      /* toast mostrado por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Servicio de Cobranza"
        descripcion="Planes de cuotas francesas, control de mora, recordatorios omnicanal, acuerdos y reporte a burós."
        icono={ReceiptText}
        acciones={
          <>
            <DataSourceBadge isMock={isMock} loading={loadingStats} />
            <Button variant="outline" size="sm" disabled={enviando || !puedeProcesar} onClick={procesarMora}>
              <CalendarClock className="size-4" /> Procesar mora
            </Button>
            <Button variant="outline" size="sm" disabled={enviando || !puedeProcesar} onClick={generarReporteBuro}>
              <FileWarning className="size-4" /> Reporte buró
            </Button>
            <Button variant="outline" size="sm" onClick={reloadAll}>
              <RefreshCw className="size-4" />
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Servicio ms-modulo4 sin conexión</AlertTitle>
          <AlertDescription>
            Mostrando datos simulados mientras <code className="font-mono">ms-modulo4 (:3004)</code> arranca.
          </AlertDescription>
        </Alert>
      )}

      {!isMock && !esCobranza && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Permisos de gestión por rol</AlertTitle>
          <AlertDescription>
            Con tu rol actual puedes consultar la cartera y procesar mora/reportes; las acciones de <strong>recordatorio manual, acuerdos y reestructuración</strong> requieren rol <code className="font-mono">COBRANZA</code>.
          </AlertDescription>
        </Alert>
      )}

      {/* KPIs de Cobranza */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo="Planes en cartera"
          valor={stats.total}
          detalle={`${stats.activos} activos en seguimiento`}
          icono={ReceiptText}
          loading={loadingStats}
        />
        <KpiCard
          titulo="Morosidad actual"
          valor={`${stats.moraPct ?? 0}%`}
          detalle="Sobre saldo pendiente"
          icono={AlertTriangle}
          tono="danger"
          loading={loadingStats}
        />
        <KpiCard
          titulo="Monto vencido"
          valor={formatUsd(stats.montoVencido ?? 0)}
          detalle="Cuotas con días de atraso"
          icono={FileWarning}
          tono="warn"
          loading={loadingStats}
        />
        <KpiCard
          titulo="Recuperado del mes"
          valor={formatUsd(stats.recuperadoMes ?? 0)}
          detalle="Pagos aplicados en el periodo"
          icono={CheckCircle2}
          tono="ok"
          loading={loadingStats}
        />
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar cliente o ID de crédito..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["TODOS", "VIGENTE", "EN_MORA", "REESTRUCTURADO", "CANCELADO"].map((est) => (
            <Button
              key={est}
              size="sm"
              variant={filtroEstado === est ? "default" : "outline"}
              onClick={() => setFiltroEstado(est)}
            >
              {est === "TODOS" ? "Todos" : est.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Lista de planes */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Cartera de planes</CardTitle>
            <CardDescription>Selecciona un plan para gestionar cuotas, recordatorios y acuerdos.</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <TableSkeleton filas={5} />
            ) : filtrados.length === 0 ? (
              <EmptyState titulo="Sin planes en este filtro" descripcion="Cambia el estado o limpia la búsqueda." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Monto</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtrados.map((plan) => (
                    <TableRow
                      key={plan.id}
                      onClick={() => void cargarDetalle(plan.id)}
                      className="cursor-pointer transition-colors duration-150"
                      data-state={planActual?.id === plan.id ? "selected" : undefined}
                    >
                      <TableCell>
                        <p className="font-medium text-foreground">{plan.cliente}</p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-mono">{plan.creditoId}</span>
                          <BandaBadge banda={plan.segmento} />
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <p className="font-medium">{formatUsd(Number(plan.monto))}</p>
                        <p className="text-xs text-muted-foreground">
                          {plan.plazoMeses}m · {plan.tasa}%
                        </p>
                      </TableCell>
                      <TableCell>
                        <EstadoBadge estado={plan.estado} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Detalle del plan seleccionado */}
        <div className="space-y-4 lg:col-span-7">
          {planActual ? (
            <>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>
                        Plan #{planActual.id} · {planActual.cliente}
                      </CardTitle>
                      <CardDescription>
                        Crédito {planActual.creditoId} · {formatUsd(Number(planActual.monto))} a {planActual.plazoMeses} cuotas ({planActual.tasa}%)
                      </CardDescription>
                    </div>
                    <EstadoBadge estado={planActual.estado} />
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Total</TableHead>
                        <TableHead>Pagado</TableHead>
                        <TableHead>Mora</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acción</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(planActual.cuotas ?? []).map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="tabular-nums">{c.numero}</TableCell>
                          <TableCell className="tabular-nums">{formatUsd(Number(c.total))}</TableCell>
                          <TableCell className="tabular-nums">{formatUsd(Number(c.pagado))}</TableCell>
                          <TableCell className="tabular-nums">{c.diasMora > 0 ? `${c.diasMora} días` : "Al día"}</TableCell>
                          <TableCell>
                            <EstadoBadge estado={c.estado} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={c.estado === "PAGADA" || enviando || !puedePagar}
                              onClick={() => registrarPago(c)}
                            >
                              {c.estado === "PAGADA" ? "Pagada" : "Registrar pago"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Recordatorios omnicanal */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <MessageSquare className="size-4 text-primary" /> Recordatorios
                    </CardTitle>
                    <CardDescription>WhatsApp (-3d), SMS (día 0), Email (+5d mora).</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(["WHATSAPP", "SMS", "EMAIL"] as const).map((ch) => (
                        <Button
                          key={ch}
                          size="sm"
                          variant={canalRecordatorio === ch ? "default" : "outline"}
                          onClick={() => setCanalRecordatorio(ch)}
                        >
                          {ch}
                        </Button>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={enviando || !esCobranza}
                      onClick={() => enviarRecordatorio(planActual)}
                    >
                      <Send className="size-3.5" />{" "}
                      {esCobranza ? `Enviar por ${canalRecordatorio}` : "Requiere rol COBRANZA"}
                    </Button>
                    <ul className="space-y-2 pt-1 text-xs">
                      {(planActual.gestiones ?? []).slice(0, 4).map((g) => (
                        <li key={g.id} className="rounded-lg border border-border bg-background p-2.5">
                          <div className="flex justify-between font-medium">
                            <span>{g.canal}</span>
                            <span className="text-muted-foreground">{g.resultado}</span>
                          </div>
                          <p className="mt-0.5 text-muted-foreground">{g.mensaje}</p>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>

                {/* Acuerdos y Reestructuración */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Acuerdos y Reestructuración</CardTitle>
                    <CardDescription>RN-4.4: Reestructuración solo en mora y rol COBRANZA (máx. 1).</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="m4-acuerdo">Monto acuerdo de pago (USD)</Label>
                      <div className="flex gap-2">
                        <Input
                          id="m4-acuerdo"
                          type="number"
                          value={montoAcuerdo}
                          onChange={(e) => setMontoAcuerdo(e.target.value)}
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={enviando || !esCobranza}
                          onClick={() => crearAcuerdo(planActual)}
                        >
                          Acordar
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-border pt-3">
                      <Label htmlFor="m4-plazo">Nuevo plazo reestructuración (meses)</Label>
                      <div className="flex gap-2">
                        <Input
                          id="m4-plazo"
                          type="number"
                          min={3}
                          max={36}
                          value={nuevoPlazo}
                          onChange={(e) => setNuevoPlazo(e.target.value)}
                        />
                        <Button
                          size="sm"
                          disabled={enviando || !esCobranza || planActual.estado !== "EN_MORA"}
                          onClick={() => reestructurar(planActual)}
                        >
                          Reestructurar
                        </Button>
                      </div>
                      {planActual.estado !== "EN_MORA" && (
                        <p className="text-xs text-muted-foreground">
                          Disponible únicamente cuando el plan se encuentra en estado EN_MORA.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          ) : (
            <EmptyState titulo="Selecciona un plan de pago" descripcion="Haz clic en una fila para ver cuotas y gestiones." />
          )}
        </div>
      </div>
    </div>
  );
}
