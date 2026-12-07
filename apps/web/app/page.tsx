"use client";

/**
 * Panel de analítica (pantalla de inicio). Dueña: Luciana.
 * NO es un microservicio: agrega GET /stats de todos los servicios vía gateway.
 */
import { Activity, CircleDollarSign, Layers, RefreshCw, Server } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { KpiCard, PageHeader } from "@/components/shared";
import { BarChartCard, DataSourceBadge, DonutChartCard, ProgressKpi, ServiceHealthCard } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS } from "@/lib/mocks";
import { INICIO, MODULOS, type ModKey } from "@/lib/modules";
import type { Health, StatsBase } from "@/lib/types";
import { checkHealth } from "@/lib/use-api";

type Fila = { key: ModKey; stats: StatsBase; isMock: boolean; health: Health | null };

const bs = new Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB", maximumFractionDigits: 0 });

export default function PanelAnaliticaPage() {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    const res = await Promise.all(
      MODULOS.map(async (m): Promise<Fila> => {
        const [stats, health] = await Promise.all([
          api.get<StatsBase>(m.key, "/stats", { silencioso: true }).catch(() => null),
          checkHealth(m.key),
        ]);
        return { key: m.key, stats: stats ?? MOCKS[m.key].stats, isMock: !stats, health };
      }),
    );
    setFilas(res);
    setCargando(false);
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const f = filas ?? [];
  const total = f.reduce((a, x) => a + x.stats.activos, 0);
  const monto = f.reduce((a, x) => a + x.stats.montoTotal, 0);
  const eventos = f.reduce((a, x) => a + x.stats.eventosRecibidos, 0);
  const enLinea = f.filter((x) => x.health?.status === "ok").length;
  const porEstado = new Map<string, number>();
  f.forEach((x) => x.stats.porEstado.forEach((e) => porEstado.set(e.nombre, (porEstado.get(e.nombre) ?? 0) + e.cantidad)));
  const completados = porEstado.get("COMPLETADO") ?? 0;
  const algunMock = f.some((x) => x.isMock);

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={INICIO.titulo}
        descripcion="Indicadores consolidados de todos los microservicios (GET /stats)."
        icono={INICIO.icono}
        acciones={
          <>
            <DataSourceBadge isMock={algunMock} loading={cargando} />
            <Button variant="outline" size="sm" onClick={cargar} disabled={cargando}>
              <RefreshCw className={cargando ? "animate-spin" : ""} /> Actualizar
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard titulo="Registros activos" valor={total} icono={Layers} loading={cargando} detalle="Suma de todos los módulos" />
        <KpiCard titulo="Monto total" valor={bs.format(monto)} icono={CircleDollarSign} tono="ok" loading={cargando} />
        <KpiCard titulo="Eventos procesados" valor={eventos} icono={Activity} tono="warn" loading={cargando} detalle="Kafka + Plan B HTTP" />
        <KpiCard
          titulo="Servicios en línea"
          valor={`${enLinea}/${MODULOS.length}`}
          icono={Server}
          tono={enLinea === MODULOS.length ? "ok" : "danger"}
          loading={cargando}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <BarChartCard
            titulo="Registros activos por módulo"
            loading={cargando}
            datos={f.map((x) => ({ nombre: MODULOS.find((m) => m.key === x.key)!.corto, cantidad: x.stats.activos }))}
          />
        </div>
        <DonutChartCard titulo="Distribución por estado" loading={cargando} datos={[...porEstado].map(([nombre, cantidad]) => ({ nombre, cantidad }))} />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <ProgressKpi titulo="Tasa de completados" valor={completados} total={total} />
        <ProgressKpi titulo="Servicios en línea" valor={enLinea} total={MODULOS.length} detalle="Según GET /health" />
        <ProgressKpi
          titulo="Módulos con datos reales"
          valor={f.filter((x) => !x.isMock).length}
          total={MODULOS.length}
          detalle="El resto muestra datos simulados"
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-muted-foreground">Salud de los servicios</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MODULOS.map((m) => (
            <Link key={m.key} href={m.href}>
              <ServiceHealthCard titulo={m.titulo} puerto={m.puerto} health={f.find((x) => x.key === m.key)?.health ?? null} loading={cargando} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
