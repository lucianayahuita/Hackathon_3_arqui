"use client";

/**
 * Auditoría regulatoria (MVP 4) — dueña front: Luciana · back: Jean (M1).
 * Traza por crédito desde el event store (append-only) con hash encadenado SHA-256
 * y firma Ed25519. La verificación la hace el backend: GET /auditoria/verificar.
 */
import { Info, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader, TableSkeleton } from "@/components/shared";
import { DataSourceBadge, FirmaBadge, formatUsd } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import type { EventoCredito, VerificacionAuditoria } from "@/lib/types";
import { useApi } from "@/lib/use-api";

const fecha = (iso: string) => new Date(iso).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "medium" });

type CreditoAuditado = {
  streamId: string;
  eventos: number;
  ultimaFecha: string;
  cliente: string | null;
  monto: number | null;
  estado: string | null;
};

const CREDITOS_MOCK: CreditoAuditado[] = [
  { streamId: "101", eventos: 3, ultimaFecha: new Date().toISOString(), cliente: "María Elena Quispe", monto: 420, estado: "APROBADA_AUTOMATICA" },
];

export default function AuditoriaPage() {
  const creditos = useApi<CreditoAuditado[]>("m1", "/auditoria/creditos", CREDITOS_MOCK);
  const [creditoId, setCreditoId] = useState("");
  const [elegido, setElegido] = useState<string | null>(null);
  // Sin elección, se audita el crédito con actividad más reciente.
  const buscado = elegido ?? creditos.data?.[0]?.streamId ?? "101";
  const traza = useApi<EventoCredito[]>(
    "m1",
    `/auditoria/creditos/${encodeURIComponent(buscado)}`,
    MOCKS_NEOLEND.m1.eventosCredito.filter((e) => String(e.streamId) === buscado),
  );
  const [verif, setVerif] = useState<VerificacionAuditoria | null>(null);
  const [verificando, setVerificando] = useState(false);

  async function verificar() {
    setVerificando(true);
    try {
      const r = await api.get<VerificacionAuditoria>("m1", "/auditoria/verificar", { silencioso: true });
      setVerif(r);
      if (r.valido) toast.success(`Cadena íntegra: ${r.eventos} eventos verificados`);
      else toast.error(`Alteración detectada: ${r.primerError?.motivo ?? "revisar la cadena"}`);
    } catch {
      setVerif(MOCKS_NEOLEND.m1.verificacionAuditoria);
    } finally {
      setVerificando(false);
    }
  }

  const eventos = traza.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Auditoría regulatoria"
        descripcion="Traza inmutable de cada decisión de crédito: eventos encadenados por hash SHA-256 y firmados con Ed25519."
        icono={ShieldCheck}
        acciones={
          <>
            <DataSourceBadge isMock={traza.isMock} loading={!traza.data} />
            <Button size="sm" onClick={verificar} disabled={verificando}>
              <ShieldCheck /> Verificar cadena completa
            </Button>
          </>
        }
      />

      {traza.isMock && (
        <Alert>
          <Info />
          <AlertTitle>Servicio de Créditos sin conexión</AlertTitle>
          <AlertDescription>Se muestra una traza simulada. Levanta ms-modulo1 (puerto 3001) para auditar en vivo.</AlertDescription>
        </Alert>
      )}

      {verif && (
        <Alert variant={verif.valido ? "default" : "destructive"}>
          <ShieldCheck />
          <AlertTitle>{verif.valido ? "Cadena íntegra" : "Alteración detectada"}</AlertTitle>
          <AlertDescription>
            <span className="tabular-nums">{verif.eventos}</span> eventos revisados
            {verif.primerError
              ? ` · primer error en el evento #${verif.primerError.id} (crédito ${verif.primerError.streamId}): ${verif.primerError.motivo}`
              : " · todas las firmas Ed25519 y hashes coinciden."}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Traza por crédito</CardTitle>
          <CardDescription>Los eventos nunca se modifican ni se borran: cada uno guarda el hash del anterior.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            className="flex max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (creditoId.trim()) setElegido(creditoId.trim());
            }}
          >
            <Input value={creditoId} onChange={(e) => setCreditoId(e.target.value)} placeholder="ID del crédito (UUID)" className="font-mono text-xs" />
            <Button type="submit" variant="outline">
              <Search /> Buscar
            </Button>
            <Button type="button" variant="ghost" size="icon" onClick={() => traza.reload()} aria-label="Actualizar">
              <RefreshCw />
            </Button>
          </form>

          {creditos.data && creditos.data.length > 0 && (
            <div className="flex flex-wrap gap-2" aria-label="Créditos con eventos">
              {creditos.data.slice(0, 8).map((c) => (
                <Button
                  key={c.streamId}
                  type="button"
                  size="sm"
                  variant={c.streamId === buscado ? "default" : "outline"}
                  onClick={() => setElegido(c.streamId)}
                >
                  {c.cliente ?? c.streamId.slice(0, 8)}
                  <span className="tabular-nums opacity-70">
                    {c.monto !== null ? ` · ${formatUsd(c.monto)}` : ""} · {c.eventos} ev.
                  </span>
                </Button>
              ))}
            </div>
          )}

          {!traza.data ? (
            <TableSkeleton />
          ) : eventos.length === 0 ? (
            <EmptyState titulo="Sin eventos" descripcion={`No hay eventos registrados para el crédito #${buscado}.`} />
          ) : (
            <ol className="space-y-3">
              {eventos.map((ev) => (
                <li key={ev.id} className="space-y-2 rounded-xl border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      <span className="text-muted-foreground tabular-nums">v{ev.version} · </span>
                      {ev.tipo}
                    </span>
                    <FirmaBadge valido={!!ev.firma && (verif ? verif.valido || verif.primerError?.id !== ev.id : true)} hash={ev.hash} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {ev.actor.usuario} ({ev.actor.rol}) · <span className="tabular-nums">{fecha(ev.fecha)}</span>
                  </p>
                  <pre className="overflow-x-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(ev.datos, null, 2)}</pre>
                  <dl className="grid gap-1 text-xs sm:grid-cols-[8rem_1fr]">
                    <dt className="text-muted-foreground">Hash previo</dt>
                    <dd className="truncate font-mono">{ev.hashPrevio}</dd>
                    <dt className="text-muted-foreground">Hash</dt>
                    <dd className="truncate font-mono">{ev.hash}</dd>
                    <dt className="text-muted-foreground">Firma</dt>
                    <dd className="truncate font-mono">{ev.firma}</dd>
                  </dl>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
