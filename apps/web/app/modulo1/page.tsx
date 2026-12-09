"use client";

/**
 * Módulo 1 · Servicio de Créditos (CQRS + Event Sourcing).
 * Dueño: Axl (auditoría regulatoria en /modulo1/auditoria es de Luciana).
 * Conectado con useApi + MOCKS_NEOLEND.m1 como fallback mientras el back no responda.
 */
import {
  CheckCircle2,
  Clock,
  FileSearch,
  History,
  Landmark,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  BandaBadge,
  DataSourceBadge,
  EstadoBadge,
  FirmaBadge,
  formatUsd,
  RiesgoBadge,
  ScoreGauge,
  ShapBars,
} from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { useRol } from "@/lib/rol";
import type { CanalDesembolso, EventoCredito, SolicitudVista, StatsM1 } from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Modulo1CreditosPage() {
  const rol = useRol();
  const rolUpper = (rol?.id ?? "").toUpperCase();
  const esSolicitante = rolUpper === "SOLICITANTE";
  const esAnalista = !rol || rolUpper === "ADMIN" || rolUpper === "ANALISTA" || rol.nombre.toLowerCase().includes("analista");
  const rutaListado = esSolicitante ? "/solicitudes/mias" : "/solicitudes";

  const {
    data: solicitudesApi,
    loading,
    isMock: isMockLista,
    reload: reloadLista,
  } = useApi<SolicitudVista[]>("m1", rutaListado, MOCKS_NEOLEND.m1.solicitudes);
  const {
    data: statsApi,
    loading: loadingStats,
    isMock: isMockStats,
    reload: reloadStats,
  } = useApi<StatsM1>("m1", "/stats", MOCKS_NEOLEND.m1.stats);

  const isMock = isMockLista && isMockStats;
  const stats = statsApi ?? MOCKS_NEOLEND.m1.stats;

  function reload() {
    reloadLista();
    reloadStats();
  }

  // Permite reflejar cambios locales cuando el backend aún no está arriba (modo simulado)
  const [locales, setLocales] = useState<SolicitudVista[] | null>(null);
  const solicitudes = locales ?? solicitudesApi ?? MOCKS_NEOLEND.m1.solicitudes;

  const [busqueda, setBusqueda] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");
  const [seleccionada, setSeleccionada] = useState<SolicitudVista | null>(null);
  const [eventosStream, setEventosStream] = useState<EventoCredito[]>(MOCKS_NEOLEND.m1.eventosCredito);

  // Formulario Asistente de Solicitud (< 3 min)
  const [documento, setDocumento] = useState("");
  const [clienteNombre, setClienteNombre] = useState("");
  const [monto, setMonto] = useState("450");
  const [plazoMeses, setPlazoMeses] = useState("6");
  const [canal, setCanal] = useState<"APP" | "COMERCIO">("APP");
  const [canalPreferido, setCanalPreferido] = useState<CanalDesembolso>("BILLETERA");
  const [enviando, setEnviando] = useState(false);

  // Revisión manual
  const [motivoRevision, setMotivoRevision] = useState("");
  const [procesandoId, setProcesandoId] = useState<string | number | null>(null);

  const filtradas = useMemo(() => {
    return solicitudes.filter((s) => {
      const okEstado = filtroEstado === "TODOS" || s.estado === filtroEstado;
      const q = busqueda.trim().toLowerCase();
      const okQ =
        !q ||
        s.clienteNombre.toLowerCase().includes(q) ||
        String(s.id).includes(q) ||
        s.estado.toLowerCase().includes(q);
      return okEstado && okQ;
    });
  }, [solicitudes, filtroEstado, busqueda]);

  const enRevision = useMemo(
    () => solicitudes.filter((s) => s.estado === "REVISION_MANUAL"),
    [solicitudes],
  );

  const montoNum = Number(monto) || 0;
  const iraRevisionManual = montoNum > 500;

  async function abrirDetalle(sol: SolicitudVista) {
    setSeleccionada(sol);
    if (!isMock) {
      try {
        const evs = await api.get<EventoCredito[]>("m1", `/solicitudes/${sol.id}/eventos`, { silencioso: true });
        setEventosStream(evs);
      } catch {
        setEventosStream(MOCKS_NEOLEND.m1.eventosCredito);
      }
    } else {
      setEventosStream(
        MOCKS_NEOLEND.m1.eventosCredito.map((e) => ({ ...e, streamId: sol.id })),
      );
    }
  }

  async function crearSolicitud(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!documento.trim() || !clienteNombre.trim() || montoNum <= 0) {
      toast.error("Completa documento, nombre y un monto válido en USD.");
      return;
    }
    setEnviando(true);
    try {
      await api.post(
        "m1",
        "/solicitudes",
        {
          documento: documento.trim(),
          clienteNombre: clienteNombre.trim(),
          monto: montoNum,
          plazoMeses: Number(plazoMeses) || 6,
          canal,
        },
        { silencioso: isMock },
      );
      toast.success("Solicitud creada y enviada al pipeline de scoring.");
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        const nueva: SolicitudVista = {
          id: Math.max(100, ...solicitudes.map((s) => Number(s.id) || 100)) + 1,
          clienteDoc: `aes256:${documento.slice(0, 4)}...sim`,
          clienteNombre: clienteNombre.trim(),
          canal,
          monto: montoNum,
          plazoMeses: Number(plazoMeses) || 6,
          estado: iraRevisionManual ? "REVISION_MANUAL" : "APROBADA_AUTOMATICA",
          score: iraRevisionManual ? 718 : 754,
          banda: iraRevisionManual ? "B" : "A",
          riesgoFraude: "BAJO",
          motivo: iraRevisionManual ? "Monto > USD 500 escalado a revisión manual" : undefined,
          tasa: iraRevisionManual ? 24 : 18,
          creadoEn: new Date().toISOString(),
          decididoEn: iraRevisionManual ? null : new Date().toISOString(),
          tiempoDecisionMs: iraRevisionManual ? null : 1680,
        };
        setLocales([nueva, ...solicitudes]);
        setSeleccionada(nueva);
        toast.success(
          iraRevisionManual
            ? "Simulado: escalada a revisión manual (monto > USD 500)."
            : "Simulado: aprobada automáticamente en 1.68 s.",
        );
      }
    } finally {
      setEnviando(false);
      setDocumento("");
      setClienteNombre("");
    }
  }

  async function resolverRevision(sol: SolicitudVista, accion: "aprobar" | "rechazar") {
    if (motivoRevision.trim().length < 5) {
      toast.error("Ingresa un motivo de al menos 5 caracteres para registrar en el Event Store.");
      return;
    }
    setProcesandoId(sol.id);
    try {
      await api.post("m1", `/solicitudes/${sol.id}/${accion}`, { motivo: motivoRevision.trim() }, { silencioso: isMock });
      toast.success(accion === "aprobar" ? "Crédito aprobado manualmente." : "Solicitud rechazada.");
      setMotivoRevision("");
      setLocales(null);
      reload();
    } catch {
      if (isMock) {
        const nuevoEstado = accion === "aprobar" ? "APROBADA_MANUAL" : "RECHAZADA";
        setLocales(
          solicitudes.map((s) =>
            s.id === sol.id
              ? { ...s, estado: nuevoEstado, motivo: motivoRevision.trim(), decididoEn: new Date().toISOString() }
              : s,
          ),
        );
        setMotivoRevision("");
        toast.success(`Simulado: solicitud #${sol.id} marcada como ${nuevoEstado.replace(/_/g, " ")}.`);
      }
    } finally {
      setProcesandoId(null);
    }
  }

  const decisionMock = MOCKS_NEOLEND.m2.decisiones[0];

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Servicio de Créditos"
        descripcion="Solicitudes digitales en menos de 3 minutos, aprobación automática ≤ USD 500 y Event Sourcing inmutable."
        icono={Landmark}
        acciones={
          <>
            <DataSourceBadge isMock={isMock} loading={loading} />
            <Button variant="outline" size="sm" onClick={reload}>
              <RefreshCw className="size-4" /> Actualizar
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Modo conectado a mocks de NeoLend</AlertTitle>
          <AlertDescription>
            El microservicio <code className="font-mono">ms-modulo1 (:3001)</code> aún no responde en este entorno. Puedes probar todo el flujo con datos simulados.
          </AlertDescription>
        </Alert>
      )}

      {/* KPIs principales */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo="Solicitudes registradas"
          valor={stats.total}
          detalle={`${stats.activos} activas`}
          icono={Landmark}
          loading={loadingStats}
        />
        <KpiCard
          titulo="Aprobación automática"
          valor={`${stats.aprobacionAutomaticaPct ?? 0}%`}
          detalle="Meta: ≤ USD 500 sin humano"
          icono={CheckCircle2}
          tono="ok"
          loading={loadingStats}
        />
        <KpiCard
          titulo="Tiempo medio decisión"
          valor={`${((stats.tiempoMedioDecisionMs ?? 0) / 1000).toFixed(2)} s`}
          detalle="SLA objetivo < 90 s"
          icono={Clock}
          loading={loadingStats}
        />
        <KpiCard
          titulo="En revisión manual"
          valor={enRevision.length}
          detalle={`Monto aprobado: ${formatUsd(stats.montoAprobado ?? stats.montoTotal)}`}
          icono={FileSearch}
          tono="warn"
          loading={loadingStats}
        />
      </div>

      <Tabs defaultValue="solicitudes" className="space-y-4">
        <TabsList>
          <TabsTrigger value="solicitudes">Solicitudes y Event Store</TabsTrigger>
          <TabsTrigger value="nueva">
            <PlusCircle className="size-4" /> Nueva solicitud
          </TabsTrigger>
          <TabsTrigger value="revision">Bandeja de revisión ({enRevision.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: Listado + Event Store */}
        <TabsContent value="solicitudes" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por solicitante, ID o estado..."
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["TODOS", "APROBADA_AUTOMATICA", "REVISION_MANUAL", "DESEMBOLSADA", "RECHAZADA"].map((est) => (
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
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Cartera de solicitudes</CardTitle>
                <CardDescription>Selecciona una fila para inspeccionar su stream de Event Sourcing.</CardDescription>
              </CardHeader>
              <CardContent>
                {loading ? (
                  <TableSkeleton filas={5} />
                ) : filtradas.length === 0 ? (
                  <EmptyState
                    titulo="Sin solicitudes que coincidan"
                    descripcion="Ajusta los filtros o crea una nueva solicitud digital."
                  />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>ID</TableHead>
                        <TableHead>Solicitante</TableHead>
                        <TableHead>Monto</TableHead>
                        <TableHead>Score</TableHead>
                        <TableHead>Estado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtradas.map((sol) => (
                        <TableRow
                          key={sol.id}
                          onClick={() => abrirDetalle(sol)}
                          className="cursor-pointer transition-colors duration-150"
                          data-state={seleccionada?.id === sol.id ? "selected" : undefined}
                        >
                          <TableCell className="font-mono text-xs">#{sol.id}</TableCell>
                          <TableCell>
                            <p className="font-medium text-foreground">{sol.clienteNombre}</p>
                            <p className="text-xs text-muted-foreground">
                              {sol.canal} · {sol.plazoMeses} meses · {sol.tasa}%
                            </p>
                          </TableCell>
                          <TableCell className="font-medium tabular-nums">{formatUsd(sol.monto)}</TableCell>
                          <TableCell>
                            {sol.score ? (
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold tabular-nums">{sol.score}</span>
                                {sol.banda && <BandaBadge banda={sol.banda} />}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">En cálculo</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <EstadoBadge estado={sol.estado} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Stream de Event Sourcing */}
            <Card className="lg:col-span-5">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <History className="size-4 text-primary" /> Event Store
                    </CardTitle>
                    <CardDescription>
                      {seleccionada
                        ? `Stream #${seleccionada.id} · ${seleccionada.clienteNombre}`
                        : "Selecciona una solicitud para ver su historial inmutable."}
                    </CardDescription>
                  </div>
                  {seleccionada && <FirmaBadge valido={true} hash={eventosStream[eventosStream.length - 1]?.hash} />}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {seleccionada ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <EstadoBadge estado={seleccionada.estado} />
                      {seleccionada.riesgoFraude && <RiesgoBadge riesgo={seleccionada.riesgoFraude} />}
                      <span className="font-mono text-muted-foreground">{seleccionada.clienteDoc}</span>
                    </div>
                    <ol className="space-y-2.5">
                      {eventosStream.map((ev) => (
                        <li key={ev.id} className="rounded-lg border border-border bg-background p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-foreground">
                              v{ev.version} · {ev.tipo}
                            </span>
                            <span className="text-muted-foreground tabular-nums">
                              {new Date(ev.fecha).toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </div>
                          <p className="mt-1 text-muted-foreground">
                            Actor: {ev.actor.usuario} ({ev.actor.rol})
                          </p>
                          {ev.hash && (
                            <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                              SHA-256: {ev.hash}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <EmptyState
                    titulo="Ninguna solicitud seleccionada"
                    descripcion="Haz clic en una solicitud de la tabla para revisar sus eventos encadenados y firmas."
                  />
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: Asistente de solicitud < 3 min */}
        <TabsContent value="nueva">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Nueva solicitud de crédito digital</CardTitle>
                <CardDescription>
                  Solo se requiere documento de identidad, monto y plazo; NeoLend consulta fuentes alternativas automáticamente.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={crearSolicitud} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="m1-doc">Documento de identidad (CI)</Label>
                      <Input
                        id="m1-doc"
                        value={documento}
                        onChange={(e) => setDocumento(e.target.value)}
                        placeholder="Ej. 8942102"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m1-nombre">Nombre completo</Label>
                      <Input
                        id="m1-nombre"
                        value={clienteNombre}
                        onChange={(e) => setClienteNombre(e.target.value)}
                        placeholder="Ej. Ana Lucía Torrez"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="m1-monto">Monto solicitado (USD)</Label>
                      <Input
                        id="m1-monto"
                        type="number"
                        min={50}
                        max={10000}
                        step={10}
                        value={monto}
                        onChange={(e) => setMonto(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="m1-plazo">Plazo (meses)</Label>
                      <Input
                        id="m1-plazo"
                        type="number"
                        min={3}
                        max={36}
                        value={plazoMeses}
                        onChange={(e) => setPlazoMeses(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Canal de origen</Label>
                      <div className="flex gap-2">
                        {(["APP", "COMERCIO"] as const).map((c) => (
                          <Button
                            key={c}
                            type="button"
                            size="sm"
                            variant={canal === c ? "default" : "outline"}
                            onClick={() => setCanal(c)}
                          >
                            {c === "APP" ? "App móvil" : "Comercio afiliado"}
                          </Button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Canal de desembolso preferido</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {(["BILLETERA", "CUENTA", "CORRESPONSAL"] as const).map((cp) => (
                          <Button
                            key={cp}
                            type="button"
                            size="sm"
                            variant={canalPreferido === cp ? "default" : "outline"}
                            onClick={() => setCanalPreferido(cp)}
                          >
                            {cp.toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase())}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <Alert>
                    <AlertTitle>
                      {iraRevisionManual
                        ? "Aviso: escalará a revisión manual (> USD 500)"
                        : "Elegible para aprobación automática (≤ USD 500)"}
                    </AlertTitle>
                    <AlertDescription>
                      {iraRevisionManual
                        ? "Según RN-1.3, los montos superiores a USD 500 se derivan a un Analista de Riesgo con evidencia SHAP y fraude precargada."
                        : "Según RN-1.1, si el score alternativo es ≥ 650 y el riesgo de fraude no es ALTO, se aprueba sin intervención humana en < 90 s."}
                    </AlertDescription>
                  </Alert>

                  <Button type="submit" disabled={enviando} className="w-full sm:w-auto">
                    {enviando ? "Evaluando..." : `Enviar solicitud de ${formatUsd(montoNum)}`}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Reglas de decisión aplicadas</CardTitle>
                <CardDescription>Validadas estrictamente en el backend (ms-modulo1).</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>
                  <strong className="text-foreground">Cifrado AES-256-GCM:</strong> el documento de identidad se cifra antes de persistir en la proyección.
                </p>
                <p>
                  <strong className="text-foreground">Aprobación automática:</strong> montos ≤ USD 500 con score ≥ 650 y riesgo biométrico distinto de ALTO.
                </p>
                <p>
                  <strong className="text-foreground">Bloqueo por fraude:</strong> cualquier verificación con riesgo ALTO rechaza la solicitud automáticamente.
                </p>
                <p>
                  <strong className="text-foreground">Trazabilidad inmutable:</strong> cada etapa escribe un nuevo evento en <code className="font-mono">EventoCredito</code>.
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 3: Bandeja de revisión manual */}
        <TabsContent value="revision" className="space-y-4">
          {!esAnalista && (
            <Alert variant="destructive">
              <ShieldAlert className="size-4" />
              <AlertTitle>Permiso requerido: Analista de Riesgo</AlertTitle>
              <AlertDescription>
                Según RN-1.5, solo el rol <code className="font-mono">ANALISTA</code> puede aprobar o rechazar solicitudes en revisión manual (el backend responde 403).
              </AlertDescription>
            </Alert>
          )}

          {enRevision.length === 0 ? (
            <EmptyState
              titulo="Bandeja de revisión vacía"
              descripcion="No hay solicitudes mayores a USD 500 pendientes de evaluación humana."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-12">
              {enRevision.map((sol) => (
                <Card key={sol.id} className="lg:col-span-12">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle>
                          Solicitud #{sol.id} · {sol.clienteNombre}
                        </CardTitle>
                        <CardDescription>
                          {formatUsd(sol.monto)} a {sol.plazoMeses} meses · Canal {sol.canal} · Tasa estimada {sol.tasa}%
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <EstadoBadge estado={sol.estado} />
                        {sol.riesgoFraude && <RiesgoBadge riesgo={sol.riesgoFraude} />}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="grid gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-4">
                      <ScoreGauge score={sol.score ?? decisionMock.score} banda={sol.banda ?? decisionMock.banda} duracionMs={1420} />
                    </div>
                    <div className="space-y-3 lg:col-span-4">
                      <p className="text-sm font-medium text-foreground">Evidencia SHAP precargada</p>
                      <ShapBars items={decisionMock.shap} />
                    </div>
                    <div className="space-y-3 lg:col-span-4">
                      <Label htmlFor={`motivo-${sol.id}`}>Justificación del analista (obligatoria)</Label>
                      <Textarea
                        id={`motivo-${sol.id}`}
                        rows={4}
                        value={motivoRevision}
                        onChange={(e) => setMotivoRevision(e.target.value)}
                        placeholder="Documenta el criterio de aprobación o rechazo para el Event Store..."
                      />
                      <div className="flex gap-2">
                        <Button
                          className="flex-1"
                          disabled={!esAnalista || procesandoId === sol.id}
                          onClick={() => resolverRevision(sol, "aprobar")}
                        >
                          <CheckCircle2 className="size-4" /> Aprobar
                        </Button>
                        <Button
                          variant="destructive"
                          className="flex-1"
                          disabled={!esAnalista || procesandoId === sol.id}
                          onClick={() => resolverRevision(sol, "rechazar")}
                        >
                          <XCircle className="size-4" /> Rechazar
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
