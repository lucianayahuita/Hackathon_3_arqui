"use client";

/**
 * Módulo 4 · Servicio de Cobranza (planes de cuotas, pagos, mora, recordatorios, acuerdos y buró).
 * Dueño: Axl (back: Jean). Conectado con useApi + MOCKS_NEOLEND.m4 como fallback.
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
import {
  BandaBadge,
  DataSourceBadge,
  EstadoBadge,
  formatUsd,
} from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { useRol } from "@/lib/rol";
import type { CanalGestion, Cuota, PlanPago, StatsM4 } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Modulo4CobranzaPage() {
  const rol = useRol();
  const esCobranza =
    !rol || rol.id === "admin" || rol.id === "supervisor" || rol.nombre.toLowerCase().includes("cobranza");

  const {
    data: planesApi,
    loading,
    isMock,
    reload,
  } = useApi<PlanPago[]>("m4", "/planes", MOCKS_NEOLEND.m4.planes);
  const { data: statsApi, loading: loadingStats } = useApi<StatsM4>("m4", "/stats", MOCKS_NEOLEND.m4.stats);
  const stats = statsApi ?? MOCKS_NEOLEND.m4.stats;

  const [locales, setLocales] = useState<PlanPago[] | null>(null);
  const planes = locales ?? planesApi ?? MOCKS_NEOLEND.m4.planes;

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [seleccionadoId, setSeleccionadoId] = useState<number | null>(planes[0]?.id ?? null);
  const [canalRecordatorio, setCanalRecordatorio] = useState<CanalGestion>("WHATSAPP");
  const [nuevoPlazo, setNuevoPlazo] = useState("12");
  const [montoAcuerdo, setMontoAcuerdo] = useState("250");

  const filtrados = useMemo(() => {
    return planes.filter((p) => {
      const okEstado = filtroEstado === "TODOS" || p.estado === filtroEstado;
      const q = busqueda.trim().toLowerCase();
      const okQ = !q || p.cliente.toLowerCase().includes(q) || String(p.creditoId).includes(q);
      return okEstado && okQ;
    });
  }, [planes, filtroEstado, busqueda]);

  const planActual = planes.find((p) => p.id === seleccionadoId) ?? filtrados[0] ?? null;

  async function procesarMora() {
    try {
      await api.post("m4", "/mora/procesar", {}, { silencioso: isMock });
      toast.success("Mora recalculada y recordatorios automáticos despachados.");
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        toast.success("Simulado: mora recalculada (WhatsApp -3d, SMS día 0, Email +5d).");
      }
    }
  }

  async function generarReporteBuro() {
    try {
      await api.post("m4", "/reportes/buro", {}, { silencioso: isMock });
      toast.success("Reporte de cartera en mora generado para burós de crédito.");
    } catch {
      if (isMock) {
        toast.success("Simulado: reporte regulatorio de mora exportado para burós.");
      }
    }
  }

  async function registrarPago(plan: PlanPago, cuota: Cuota) {
    const pendiente = Math.max(0, cuota.total - cuota.pagado);
    try {
      await api.post("m4", "/pagos", { cuotaId: cuota.id, monto: pendiente, canal: "BILLETERA" }, { silencioso: isMock });
      toast.success(`Pago de ${formatUsd(pendiente)} registrado en cuota #${cuota.numero}.`);
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        setLocales(
          planes.map((p) => {
            if (p.id !== plan.id) return p;
            const cuotas = (p.cuotas ?? []).map((c) =>
              c.id === cuota.id ? { ...c, pagado: c.total, estado: "PAGADA" as const, diasMora: 0 } : c,
            );
            const todasPagadas = cuotas.length > 0 && cuotas.every((c) => c.estado === "PAGADA");
            return { ...p, cuotas, estado: todasPagadas ? "CANCELADO" : "VIGENTE" };
          }),
        );
        toast.success(`Simulado: cuota #${cuota.numero} pagada (${formatUsd(pendiente)}).`);
      }
    }
  }

  async function enviarRecordatorio(plan: PlanPago) {
    try {
      await api.post(
        "m4",
        `/planes/${plan.id}/recordatorio`,
        { canal: canalRecordatorio },
        { silencioso: isMock },
      );
      toast.success(`Recordatorio enviado por ${canalRecordatorio}.`);
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        setLocales(
          planes.map((p) =>
            p.id === plan.id
              ? {
                  ...p,
                  gestiones: [
                    {
                      id: Date.now(),
                      planId: p.id,
                      canal: canalRecordatorio,
                      mensaje: `Recordatorio manual por ${canalRecordatorio}`,
                      resultado: "ENTREGADO",
                      fecha: new Date().toISOString(),
                    },
                    ...(p.gestiones ?? []),
                  ],
                }
              : p,
          ),
        );
        toast.success(`Simulado: recordatorio registrado por ${canalRecordatorio}.`);
      }
    }
  }

  async function crearAcuerdo(plan: PlanPago) {
    const montoNum = Number(montoAcuerdo) || 0;
    if (montoNum <= 0) {
      toast.error("Ingresa un monto válido para el acuerdo de pago.");
      return;
    }
    try {
      await api.post("m4", `/planes/${plan.id}/acuerdos`, { monto: montoNum }, { silencioso: isMock });
      toast.success("Acuerdo de pago registrado.");
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        setLocales(
          planes.map((p) =>
            p.id === plan.id
              ? {
                  ...p,
                  acuerdos: [
                    {
                      id: Date.now(),
                      planId: p.id,
                      tipo: "ACUERDO_PAGO",
                      detalle: { monto: montoNum },
                      estado: "ACTIVO",
                      creadoPor: rol?.usuario ?? "Gestor Cobranza",
                      fecha: new Date().toISOString(),
                    },
                    ...(p.acuerdos ?? []),
                  ],
                }
              : p,
          ),
        );
        toast.success(`Simulado: acuerdo por ${formatUsd(montoNum)} registrado.`);
      }
    }
  }

  async function reestructurar(plan: PlanPago) {
    if (plan.estado !== "EN_MORA") {
      toast.error("RN-4.4: Solo se pueden reestructurar planes en estado EN_MORA.");
      return;
    }
    try {
      await api.post(
        "m4",
        `/planes/${plan.id}/reestructurar`,
        { nuevoPlazoMeses: Number(nuevoPlazo) || 12 },
        { silencioso: isMock },
      );
      toast.success("Plan reestructurado correctamente.");
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        setLocales(
          planes.map((p) =>
            p.id === plan.id ? { ...p, estado: "REESTRUCTURADO", plazoMeses: Number(nuevoPlazo) || 12 } : p,
          ),
        );
        toast.success(`Simulado: plan #${plan.id} reestructurado a ${nuevoPlazo} meses.`);
      }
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
            <DataSourceBadge isMock={isMock} loading={loading} />
            <Button variant="outline" size="sm" onClick={procesarMora}>
              <CalendarClock className="size-4" /> Procesar mora
            </Button>
            <Button variant="outline" size="sm" onClick={generarReporteBuro}>
              <FileWarning className="size-4" /> Reporte buró
            </Button>
            <Button variant="outline" size="sm" onClick={reload}>
              <RefreshCw className="size-4" />
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Modo conectado a mocks de NeoLend</AlertTitle>
          <AlertDescription>
            El microservicio <code className="font-mono">ms-modulo4 (:3004)</code> aún no responde. Las acciones de pago, recordatorio y reestructuración se simulan localmente.
          </AlertDescription>
        </Alert>
      )}

      {/* KPIs de Cobranza */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo="Planes en cartera"
          valor={stats.total}
          detalle={`${stats.activos} vigentes / seguimiento`}
          icono={ReceiptText}
          loading={loadingStats}
        />
        <KpiCard
          titulo="Morosidad actual"
          valor={`${stats.moraPct ?? 0}%`}
          detalle="Sobre saldo colocado"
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
          detalle="Pagos + acuerdos aplicados"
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
              <TableSkeleton filas={4} />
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
                      onClick={() => setSeleccionadoId(plan.id)}
                      className="cursor-pointer transition-colors duration-150"
                      data-state={planActual?.id === plan.id ? "selected" : undefined}
                    >
                      <TableCell>
                        <p className="font-medium text-foreground">{plan.cliente}</p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="font-mono">Créd. #{plan.creditoId}</span>
                          <BandaBadge banda={plan.segmento} />
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <p className="font-medium">{formatUsd(plan.monto)}</p>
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
                        Crédito #{planActual.creditoId} · {formatUsd(planActual.monto)} a {planActual.plazoMeses} cuotas ({planActual.tasa}%)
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
                        <TableHead>Mora</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acción</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(planActual.cuotas ?? []).map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="tabular-nums">{c.numero}</TableCell>
                          <TableCell className="tabular-nums">{formatUsd(c.total)}</TableCell>
                          <TableCell className="tabular-nums">{c.diasMora > 0 ? `${c.diasMora} días` : "Al día"}</TableCell>
                          <TableCell>
                            <EstadoBadge estado={c.estado} />
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={c.estado === "PAGADA"}
                              onClick={() => registrarPago(planActual, c)}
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
                    <Button size="sm" className="w-full" onClick={() => enviarRecordatorio(planActual)}>
                      <Send className="size-3.5" /> Enviar por {canalRecordatorio}
                    </Button>
                    <ul className="space-y-2 pt-1 text-xs">
                      {(planActual.gestiones ?? []).slice(0, 3).map((g) => (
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
                        <Button size="sm" variant="outline" disabled={!esCobranza} onClick={() => crearAcuerdo(planActual)}>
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
                          disabled={!esCobranza || planActual.estado !== "EN_MORA"}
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
