"use client";

/**
 * Pantalla BASE de un módulo (CRUD de la entidad de ejemplo + eventos recibidos).
 * Cada dueño de front la copia a su app/moduloX/ y la adapta a la entidad real.
 * Patrones: useApi + mock, Skeleton/EmptyState, toasts, regla visible (botón deshabilitado).
 */
import { zodResolver } from "@hookform/resolvers/zod";
import { Ban, Info, Plus, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ConfirmDialog, EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { DataSourceBadge, EstadoBadge, ModoChip } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS } from "@/lib/mocks";
import { modulo, type ModKey } from "@/lib/modules";
import type { EstadoRegistro, EventoRecibido, Registro, StatsBase } from "@/lib/types";
import { useApi } from "@/lib/use-api";

// Espejo VISUAL de la regla del backend (la validación real está en el servicio).
const SIGUIENTE: Record<EstadoRegistro, EstadoRegistro | null> = {
  PENDIENTE: "EN_PROCESO",
  EN_PROCESO: "COMPLETADO",
  COMPLETADO: null,
  RECHAZADO: null,
};

const esquema = z.object({
  codigo: z.string().min(3, "Mínimo 3 caracteres"),
  nombre: z.string().min(3, "Mínimo 3 caracteres"),
  monto: z.number({ message: "Ingresa un número" }).min(0, "No puede ser negativo"),
});
type Form = z.infer<typeof esquema>;

const fecha = (iso: string) => new Date(iso).toLocaleString("es-BO", { dateStyle: "short", timeStyle: "short" });

export function ModuloBase({ mod }: { mod: ModKey }) {
  const m = modulo(mod);
  const registros = useApi<Registro[]>(mod, "/registros", MOCKS[mod].registros);
  const stats = useApi<StatsBase>(mod, "/stats", MOCKS[mod].stats);
  const eventos = useApi<EventoRecibido[]>(mod, "/eventos", MOCKS[mod].eventos);
  const [filtro, setFiltro] = useState("");
  const [crear, setCrear] = useState(false);
  const [baja, setBaja] = useState<Registro | null>(null);

  const form = useForm<Form>({ resolver: zodResolver(esquema), defaultValues: { codigo: "", nombre: "", monto: 0 } });

  const lista = useMemo(
    () => (registros.data ?? []).filter((r) => `${r.codigo} ${r.nombre}`.toLowerCase().includes(filtro.toLowerCase())),
    [registros.data, filtro],
  );

  const recargar = () => Promise.all([registros.reload(), stats.reload(), eventos.reload()]);

  async function onCrear(v: Form) {
    try {
      await api.post(mod, "/registros", v);
      toast.success("Registro creado · evento publicado");
      setCrear(false);
      form.reset();
      await recargar();
    } catch {
      /* el toast de error lo muestra api.ts */
    }
  }

  async function avanzar(r: Registro, estado: EstadoRegistro) {
    try {
      await api.patch(mod, `/registros/${r.id}/estado`, { estado });
      toast.success(`${r.codigo} → ${estado.replace("_", " ").toLowerCase()}`);
      await recargar();
    } catch {
      /* toast en api.ts */
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        titulo={m.titulo}
        descripcion={m.descripcion}
        icono={m.icono}
        acciones={
          <>
            <DataSourceBadge isMock={registros.isMock} loading={registros.loading} />
            <Button variant="outline" size="sm" onClick={recargar}>
              <RefreshCw /> Actualizar
            </Button>
            <Button size="sm" onClick={() => setCrear(true)} disabled={registros.isMock}>
              <Plus /> Nuevo
            </Button>
          </>
        }
      />

      {registros.isMock && (
        <Alert>
          <Info />
          <AlertTitle>Servicio sin conexión</AlertTitle>
          <AlertDescription>
            Se muestran datos simulados. Levanta ms-{m.slug} (puerto {m.puerto}) para operar en vivo.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard titulo="Activos" valor={stats.data?.activos ?? 0} loading={stats.loading} />
        <KpiCard titulo="Completados" valor={stats.data?.porEstado.find((e) => e.nombre === "COMPLETADO")?.cantidad ?? 0} tono="ok" loading={stats.loading} />
        <KpiCard titulo="Eventos recibidos" valor={stats.data?.eventosRecibidos ?? 0} tono="warn" loading={stats.loading} />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Registros</CardTitle>
            <CardDescription>Regla: PENDIENTE → EN PROCESO → COMPLETADO (validada en el backend).</CardDescription>
          </div>
          <div className="relative w-56">
            <Search className="absolute top-2 left-2 size-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="Buscar…" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
          </div>
        </CardHeader>
        <CardContent>
          {registros.loading ? (
            <TableSkeleton />
          ) : lista.length === 0 ? (
            <EmptyState titulo="No hay registros" descripcion="Crea el primero con el botón Nuevo." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                  <TableHead>Creado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((r) => {
                  const sig = SIGUIENTE[r.estado];
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs">{r.codigo}</TableCell>
                      <TableCell>{r.nombre}</TableCell>
                      <TableCell>
                        <EstadoBadge estado={r.estado} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.monto.toFixed(2)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{fecha(r.creadoEn)}</TableCell>
                      <TableCell className="space-x-1 text-right">
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={!sig || registros.isMock}
                          title={sig ? `Pasar a ${sig}` : "Estado final: sin transiciones"}
                          onClick={() => sig && avanzar(r, sig)}
                        >
                          {sig ? `→ ${sig.replace("_", " ").toLowerCase()}` : "Final"}
                        </Button>
                        <Button size="xs" variant="ghost" disabled={registros.isMock} onClick={() => setBaja(r)} aria-label="Dar de baja">
                          <Ban />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Eventos recibidos</CardTitle>
          <CardDescription>Consumidos desde Kafka o por el Plan B HTTP (POST /eventos).</CardDescription>
        </CardHeader>
        <CardContent>
          {eventos.loading ? (
            <TableSkeleton filas={3} />
          ) : (eventos.data ?? []).length === 0 ? (
            <EmptyState titulo="Sin eventos" descripcion="Este servicio aún no consumió eventos." />
          ) : (
            <ul className="divide-y">
              {eventos.data!.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="font-mono text-xs">{e.tipo}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <ModoChip modo={e.canal} /> {fecha(e.fecha)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={crear} onOpenChange={setCrear}>
        <DialogContent>
          <form onSubmit={form.handleSubmit(onCrear)} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Nuevo registro</DialogTitle>
              <DialogDescription>Al guardar se publica {m.slug}.registro.creado.</DialogDescription>
            </DialogHeader>
            {(
              [
                ["codigo", "Código", "text"],
                ["nombre", "Nombre", "text"],
                ["monto", "Monto (Bs)", "number"],
              ] as const
            ).map(([campo, label, tipo]) => (
              <div key={campo} className="space-y-1.5">
                <Label htmlFor={campo}>{label}</Label>
                <Input
                  id={campo}
                  type={tipo}
                  step="0.01"
                  {...form.register(campo, tipo === "number" ? { valueAsNumber: true } : {})}
                  aria-invalid={!!form.formState.errors[campo]}
                />
                {form.formState.errors[campo] && <p className="text-xs text-destructive">{form.formState.errors[campo]?.message}</p>}
              </div>
            ))}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCrear(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!baja}
        onOpenChange={(v) => !v && setBaja(null)}
        titulo={`Dar de baja ${baja?.codigo ?? ""}`}
        descripcion="Baja lógica: el registro queda inactivo y se conserva en la auditoría."
        confirmar="Dar de baja"
        destructivo
        onConfirm={async () => {
          if (!baja) return;
          try {
            await api.del(mod, `/registros/${baja.id}`);
            toast.success("Registro dado de baja");
            await recargar();
          } catch {
            /* toast en api.ts */
          }
        }}
      />
    </div>
  );
}
