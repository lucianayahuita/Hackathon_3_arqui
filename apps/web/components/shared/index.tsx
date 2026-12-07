"use client";

/** Componentes compartidos por ambos fronts. Cambios: avisar a Axl y Luciana. */
import { Inbox, Printer, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageHeader({
  titulo,
  descripcion,
  icono: Icono,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  icono?: LucideIcon;
  acciones?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        {Icono && (
          <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <Icono className="size-6" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
          {descripcion && <p className="text-sm text-muted-foreground">{descripcion}</p>}
        </div>
      </div>
      {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
    </div>
  );
}

export function KpiCard({
  titulo,
  valor,
  detalle,
  icono: Icono,
  loading,
  tono = "primary",
}: {
  titulo: string;
  valor: ReactNode;
  detalle?: ReactNode;
  icono?: LucideIcon;
  loading?: boolean;
  tono?: "primary" | "ok" | "warn" | "danger";
}) {
  const tonos = {
    primary: "bg-primary/10 text-primary",
    ok: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    warn: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    danger: "bg-red-500/10 text-red-600 dark:text-red-400",
  };
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{titulo}</p>
          {loading ? <Skeleton className="mt-2 h-8 w-24" /> : <p className="mt-1 text-2xl font-semibold tabular-nums">{valor}</p>}
          {detalle && <p className="mt-1 text-xs text-muted-foreground">{detalle}</p>}
        </div>
        {Icono && (
          <div className={cn("rounded-lg p-2", tonos[tono])}>
            <Icono className="size-5" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({
  titulo = "Sin datos",
  descripcion,
  icono: Icono = Inbox,
  accion,
}: {
  titulo?: string;
  descripcion?: string;
  icono?: LucideIcon;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-10 text-center">
      <Icono className="size-8 text-muted-foreground" />
      <p className="font-medium">{titulo}</p>
      {descripcion && <p className="max-w-sm text-sm text-muted-foreground">{descripcion}</p>}
      {accion}
    </div>
  );
}

export function TableSkeleton({ filas = 5 }: { filas?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: filas }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  titulo,
  descripcion,
  confirmar = "Confirmar",
  destructivo,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: string;
  descripcion?: string;
  confirmar?: string;
  destructivo?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descripcion && <DialogDescription>{descripcion}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            variant={destructivo ? "destructive" : "default"}
            onClick={async () => {
              await onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmar}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Documento imprimible (comprobantes, reportes). Usa window.print(). */
export function PrintableDocument({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="printable rounded-xl border bg-card p-6">
      <div className="mb-4 flex items-center justify-between print:hidden">
        <h2 className="font-semibold">{titulo}</h2>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Printer /> Imprimir
        </Button>
      </div>
      <div>{children}</div>
    </div>
  );
}
