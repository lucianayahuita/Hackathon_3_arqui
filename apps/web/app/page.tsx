"use client";

/**
 * Panel de analítica (pantalla de inicio). Dueña: Luciana.
 * NO es un microservicio: agrega GET /stats y GET /health de los 6 servicios vía gateway
 * y se refresca cada 5 s.
 */
import { Activity, Banknote, Clock, FileCheck2, RefreshCw, Server, ShieldCheck, TrendingDown, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { KpiCard, PageHeader } from "@/components/shared";
import {
  BarChartCard,
  CircuitBreakerBadge,
  DataSourceBadge,
  DonutChartCard,
  formatUsd,
  ProgressKpi,
  ServiceHealthCard,
} from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import { INICIO, MODULOS, type ModKey } from "@/lib/modules";
import type { Health, StatsBase, StatsM1, StatsM2, StatsM3, StatsM4, StatsM5, StatsM6 } from "@/lib/types";
import { puedeVer, useRol } from "@/lib/rol";
import { checkHealth } from "@/lib/use-api";

type Fila = { key: ModKey; stats: StatsBase; isMock: boolean; health: Health | null };

const etiqueta = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export default function PanelAnaliticaPage() {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [actualizando, setActualizando] = useState(false);
  const rol = useRol();

  const cargar = useCallback(async () => {
    setActualizando(true);
    const res = await Promise.all(
      MODULOS.map(async (m): Promise<Fila> => {
        const [stats, health] = await Promise.all([
          api.get<StatsBase>(m.key, "/stats", { silencioso: true }).catch(() => null),
          checkHealth(m.key),
        ]);
        return { key: m.key, stats: stats ?? MOCKS_NEOLEND[m.key].stats, isMock: !stats, health };
      }),
    );
    setFilas(res);
    setActualizando(false);
  }, []);

  useEffect(() => {
    void cargar();
    const id = setInterval(() => void cargar(), 5000);
    return () => clearInterval(id);
  }, [cargar]);

  const cargando = filas === null;
  const de = <T extends StatsBase>(k: ModKey) => (filas?.find((f) => f.key === k)?.stats ?? MOCKS_NEOLEND[k].stats) as T;
  const m1 = de<StatsM1>("m1");
  const m2 = de<StatsM2>("m2");
  const m3 = de<StatsM3>("m3");
  const m4 = de<StatsM4>("m4");
  const m5 = de<StatsM5>("m5");
  const m6 = de<StatsM6>("m6");

  const enLinea = (filas ?? []).filter((f) => f.health?.status === "ok").length;
  const algunMock = (filas ?? []).some((f) => f.isMock);
  const conDatosReales = (filas ?? []).filter((f) => !f.isMock).length;
  const tiempoDecision = m1.tiempoMedioDecisionMs ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={INICIO.titulo}
        descripcion="Estado consolidado de la plataforma NeoLend: originación, scoring, desembolsos, cobranza y cartera."
        icono={INICIO.icono}
        acciones={
          <>
            <DataSourceBadge isMock={algunMock} loading={cargando} />
            {puedeVer(rol, "/modulo1/auditoria") && (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/modulo1/auditoria" />}>
                <ShieldCheck /> Auditoría regulatoria
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={cargar} disabled={actualizando}>
              <RefreshCw className={actualizando ? "animate-spin" : ""} /> Actualizar
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard titulo="Solicitudes" valor={<span className="tabular-nums">{m1.total}</span>} icono={FileCheck2} loading={cargando} detalle={`${m1.enRevision ?? 0} en revisión manual`} />
        <KpiCard
          titulo="Aprobación automática"
          valor={<span className="tabular-nums">{m1.aprobacionAutomaticaPct ?? 0}%</span>}
          icono={Zap}
          tono="ok"
          loading={cargando}
          detalle="Montos ≤ USD 500 con score ≥ 650"
        />
        <KpiCard
          titulo="Tiempo medio de decisión"
          valor={<span className="tabular-nums">{(tiempoDecision / 1000).toFixed(1)} s</span>}
          icono={Clock}
          tono={tiempoDecision <= 90_000 ? "ok" : "danger"}
          loading={cargando}
          detalle="Meta: menos de 90 s"
        />
        <KpiCard
          titulo="Monto desembolsado"
          valor={<span className="tabular-nums">{formatUsd(m3.montoDesembolsado ?? m3.montoTotal)}</span>}
          icono={Banknote}
          loading={cargando}
          detalle={`Éxito ${m3.tasaExitoPct ?? 0}% por canal`}
        />
        <KpiCard
          titulo="Morosidad de cartera"
          valor={<span className="tabular-nums">{(m4.moraPct ?? 0).toFixed(1)}%</span>}
          icono={TrendingDown}
          tono={(m4.moraPct ?? 0) > 10 ? "warn" : "ok"}
          loading={cargando}
          detalle={`Vencido ${formatUsd(m4.montoVencido ?? 0)}`}
        />
        <KpiCard
          titulo="TIR promedio de fondos"
          valor={<span className="tabular-nums">{(m5.tirPromedio ?? 0).toFixed(1)}%</span>}
          icono={Activity}
          tono="ok"
          loading={cargando}
          detalle={`${m5.fondos ?? 0} fondos · ${formatUsd(m5.capitalColocado ?? 0)} colocados`}
        />
        <KpiCard
          titulo="Fraudes detectados"
          valor={<span className="tabular-nums">{m6.fraudesDetectados ?? 0}</span>}
          icono={Activity}
          tono={(m6.fraudesDetectados ?? 0) > 0 ? "danger" : "ok"}
          loading={cargando}
          detalle={`Tasa ${m6.tasaFraudePct ?? 0}% · biometría local`}
        />
        <KpiCard
          titulo="Servicios en línea"
          valor={<span className="tabular-nums">{`${enLinea}/${MODULOS.length}`}</span>}
          icono={Server}
          tono={enLinea === MODULOS.length ? "ok" : "danger"}
          loading={cargando}
          detalle="Según GET /health"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DonutChartCard
          titulo="Solicitudes por estado"
          descripcion="Servicio de Créditos"
          loading={cargando}
          datos={m1.porEstado.map((e) => ({ nombre: etiqueta(e.nombre), cantidad: e.cantidad }))}
        />
        <BarChartCard
          titulo="Scores por banda"
          descripcion={`Promedio ${m2.scorePromedio ?? "—"} pts · modelo ${m2.modeloActivo ?? "—"}`}
          loading={cargando}
          datos={(m2.porBanda ?? m2.porEstado).map((e) => ({ nombre: `Banda ${e.nombre}`, cantidad: e.cantidad }))}
        />
        <BarChartCard
          titulo="Desembolsos por canal"
          descripcion="Billetera, cuenta bancaria y corresponsal"
          loading={cargando}
          datos={(m3.porCanal ?? []).map((e) => ({ nombre: etiqueta(e.nombre), cantidad: e.cantidad }))}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Integración con el buró</p>
            <CircuitBreakerBadge estado={m2.estadoBuro ?? "CERRADO"} />
          </div>
          <p className="text-2xl font-semibold tabular-nums">{m2.cacheHitPct ?? 0}%</p>
          <p className="text-xs text-muted-foreground">
            Respuestas desde caché · scoring medio <span className="tabular-nums">{m2.duracionMediaMs ?? 0} ms</span> (meta &lt; 60 s)
          </p>
        </div>
        <ProgressKpi titulo="Servicios en línea" valor={enLinea} total={MODULOS.length} detalle="Health check de los 6 microservicios" />
        <ProgressKpi
          titulo="Módulos con datos reales"
          valor={conDatosReales}
          total={MODULOS.length}
          detalle="El resto muestra datos simulados"
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Salud de los microservicios</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MODULOS.map((m) => (
            <Link key={m.key} href={m.href} className="rounded-xl transition-colors duration-150 hover:bg-muted/40">
              <ServiceHealthCard
                titulo={m.titulo}
                puerto={m.puerto}
                health={filas?.find((f) => f.key === m.key)?.health ?? null}
                loading={cargando}
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
