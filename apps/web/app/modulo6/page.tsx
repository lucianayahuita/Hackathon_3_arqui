"use client";

/**
 * Módulo 6 · Identidad, Fraude Biométrico Local (Data Residency) y Educación Gamificada.
 * Dueño: Axl (back: Elias). Conectado con useApi + MOCKS_NEOLEND.m6 como fallback.
 */
import {
  Award,
  BookOpen,
  Fingerprint,
  GraduationCap,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserX,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { EmptyState, KpiCard, PageHeader, TableSkeleton } from "@/components/shared";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataSourceBadge, RiesgoBadge } from "@/components/widgets";
import { api } from "@/lib/api";
import { MOCKS_NEOLEND } from "@/lib/mocks";
import type {
  CursoEducacion,
  PerfilGamificado,
  ProgresoCurso,
  StatsM6,
  VerificacionFraude,
} from "@/lib/types";
import { useApi } from "@/lib/use-api";

export default function Modulo6FraudeEducacionPage() {
  const {
    data: verificacionesApi,
    loading: loadingFraude,
    isMock,
    reload,
  } = useApi<VerificacionFraude[]>("m6", "/fraude/verificaciones", MOCKS_NEOLEND.m6.verificaciones);
  const { data: cursosApi, loading: loadingCursos } = useApi<CursoEducacion[]>(
    "m6",
    "/cursos",
    MOCKS_NEOLEND.m6.cursos,
  );
  const { data: statsApi, loading: loadingStats } = useApi<StatsM6>("m6", "/stats", MOCKS_NEOLEND.m6.stats);
  const stats = statsApi ?? MOCKS_NEOLEND.m6.stats;
  const cursos = cursosApi ?? MOCKS_NEOLEND.m6.cursos;

  const [verificacionesLocal, setVerificacionesLocal] = useState<VerificacionFraude[] | null>(null);
  const verificaciones = verificacionesLocal ?? verificacionesApi ?? MOCKS_NEOLEND.m6.verificaciones;

  const [progresos, setProgresos] = useState<ProgresoCurso[]>(MOCKS_NEOLEND.m6.progreso);
  const [perfil, setPerfil] = useState<PerfilGamificado>(MOCKS_NEOLEND.m6.perfil);

  const [filtroRiesgo, setFiltroRiesgo] = useState("TODOS");
  const [docRobado, setDocRobado] = useState("");
  const [fuenteRobado, setFuenteRobado] = useState("SEGIP_ALERTA");

  const filtradas = useMemo(() => {
    return verificaciones.filter((v) => filtroRiesgo === "TODOS" || v.riesgo === filtroRiesgo);
  }, [verificaciones, filtroRiesgo]);

  async function reportarIdentidadRobada(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!docRobado.trim()) {
      toast.error("Ingresa un documento o hash para registrar en la base local.");
      return;
    }
    try {
      await api.post(
        "m6",
        "/fraude/identidades-robadas",
        { documento: docRobado.trim(), fuente: fuenteRobado.trim() || "LISTA_INTERNA" },
        { silencioso: isMock },
      );
      toast.success("Identidad robada registrada localmente (AES-256-GCM).");
      setDocRobado("");
      reload();
    } catch {
      if (isMock) {
        toast.success(`Simulado: documento ${docRobado.trim()} cifrado y agregado a IdentidadRobada local.`);
        setDocRobado("");
      }
    }
  }

  async function simularVerificacion() {
    try {
      await api.post(
        "m6",
        "/fraude/verificar",
        { solicitudId: 105, documento: "8942102" },
        { silencioso: isMock },
      );
      toast.success("Verificación biométrica local ejecutada.");
      setVerificacionesLocal(null);
      reload();
    } catch {
      if (isMock) {
        const nueva: VerificacionFraude = {
          id: Date.now(),
          solicitudId: 105 + verificaciones.length,
          documentoHash: "sha256:c4ca4238...b92",
          similitudMax: 0.18,
          coincidencias: [],
          reglasActivadas: [],
          riesgo: "BAJO",
          duracionMs: 380,
          fecha: new Date().toISOString(),
        };
        setVerificacionesLocal([nueva, ...verificaciones]);
        toast.success("Simulado: verificación biométrica local completada en 380 ms (riesgo BAJO).");
      }
    }
  }

  async function avanzarCurso(curso: CursoEducacion) {
    const actual = progresos.find((p) => p.cursoId === curso.id);
    const paso = Math.ceil(100 / Math.max(1, curso.modulos));
    const siguientePct = Math.min(100, (actual?.avancePct ?? 0) + paso);

    try {
      await api.post("m6", `/cursos/${curso.id}/progreso`, { avancePct: siguientePct }, { silencioso: isMock });
      toast.success(
        siguientePct === 100
          ? `Curso completado: +${curso.bonoScore} pts de score y -${curso.bonoTasaPct}% en tasa.`
          : `Avance actualizado al ${siguientePct}%.`,
      );
      reload();
    } catch {
      if (isMock) {
        const yaCompletado = actual?.avancePct === 100;
        if (yaCompletado) {
          toast.error("RN-6.5: Este curso ya fue completado y bonificado anteriormente.");
          return;
        }
        setProgresos((prev) => {
          const existe = prev.some((p) => p.cursoId === curso.id);
          const item: ProgresoCurso = {
            id: actual?.id ?? Date.now(),
            documento: perfil.documento,
            cursoId: curso.id,
            avancePct: siguientePct,
            completadoEn: siguientePct === 100 ? new Date().toISOString() : null,
            puntos: Math.round((curso.puntos * siguientePct) / 100),
          };
          return existe ? prev.map((p) => (p.cursoId === curso.id ? item : p)) : [...prev, item];
        });
        if (siguientePct === 100) {
          setPerfil((prev) => {
            const puntosTotales = prev.puntosTotales + curso.puntos;
            const nivel = puntosTotales >= 350 ? "ORO" : puntosTotales >= 180 ? "PLATA" : "BRONCE";
            return {
              ...prev,
              puntosTotales,
              nivel,
              insignias: prev.insignias.includes(curso.titulo)
                ? prev.insignias
                : [...prev.insignias, `Certificado: ${curso.titulo.split(" ")[0]}`],
            };
          });
          toast.success(
            `Simulado: curso completado al 100% (+${curso.bonoScore} score → M2, -${curso.bonoTasaPct}% tasa → M1).`,
          );
        } else {
          toast.success(`Simulado: avance en "${curso.titulo}" al ${siguientePct}%.`);
        }
      }
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        titulo="Identidad, Fraude y Educación"
        descripcion="Biometría procesada localmente (data residency) contra identidades robadas y educación financiera gamificada."
        icono={ShieldCheck}
        acciones={
          <>
            <DataSourceBadge isMock={isMock} loading={loadingFraude} />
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
            El microservicio <code className="font-mono">ms-modulo6 (:3006)</code> aún no responde. Puedes probar verificaciones locales y avance de cursos en modo simulado.
          </AlertDescription>
        </Alert>
      )}

      {/* KPIs superiores */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          titulo="Verificaciones biométricas"
          valor={stats.total}
          detalle="100% procesamiento local"
          icono={Fingerprint}
          loading={loadingStats}
        />
        <KpiCard
          titulo="Fraudes detectados"
          valor={stats.fraudesDetectados ?? 0}
          detalle={`Tasa: ${stats.tasaFraudePct ?? 0}% (bloqueo automático)`}
          icono={UserX}
          tono="danger"
          loading={loadingStats}
        />
        <KpiCard
          titulo="Cursos completados"
          valor={stats.cursosCompletados ?? 0}
          detalle={`${stats.usuariosActivos ?? 0} solicitantes activos`}
          icono={GraduationCap}
          tono="ok"
          loading={loadingStats}
        />
        <KpiCard
          titulo="Residencia de datos"
          valor="Nacional"
          detalle="AES-256-GCM · Sin APIs externas"
          icono={Lock}
          tono="primary"
        />
      </div>

      <Tabs defaultValue="fraude" className="space-y-4">
        <TabsList>
          <TabsTrigger value="fraude">
            <Fingerprint className="size-4" /> Fraude Biométrico Local
          </TabsTrigger>
          <TabsTrigger value="educacion">
            <GraduationCap className="size-4" /> Educación Gamificada
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Fraude Biométrico */}
        <TabsContent value="fraude" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Verificaciones en tiempo real</CardTitle>
                    <CardDescription>
                      Similitud coseno ≥ 0.90 o velocidad sospechosa activa riesgo ALTO y bloquea el crédito en M1.
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="outline" onClick={simularVerificacion}>
                    <Fingerprint className="size-4" /> Ejecutar verificación
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {["TODOS", "BAJO", "MEDIO", "ALTO"].map((r) => (
                    <Button
                      key={r}
                      size="sm"
                      variant={filtroRiesgo === r ? "default" : "outline"}
                      onClick={() => setFiltroRiesgo(r)}
                    >
                      {r === "TODOS" ? "Todos" : `Riesgo ${r.toLowerCase()}`}
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent>
                {loadingFraude ? (
                  <TableSkeleton filas={4} />
                ) : filtradas.length === 0 ? (
                  <EmptyState titulo="Sin verificaciones en este nivel" descripcion="Cambia el filtro de riesgo." />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Solicitud</TableHead>
                        <TableHead>Documento (Hash)</TableHead>
                        <TableHead>Similitud</TableHead>
                        <TableHead>Riesgo</TableHead>
                        <TableHead>Duración</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtradas.map((v) => (
                        <TableRow key={v.id}>
                          <TableCell className="font-mono text-xs">#{v.solicitudId}</TableCell>
                          <TableCell>
                            <p className="font-mono text-xs text-foreground">{v.documentoHash}</p>
                            {v.reglasActivadas.length > 0 && (
                              <p className="mt-0.5 text-[11px] text-rose-700 dark:text-rose-400">
                                {v.reglasActivadas.join(" · ")}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="font-medium tabular-nums">
                            {(v.similitudMax * 100).toFixed(0)}%
                          </TableCell>
                          <TableCell>
                            <RiesgoBadge riesgo={v.riesgo} />
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {v.duracionMs} ms
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            {/* Reporte de Identidad Robada */}
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <UserX className="size-4 text-rose-600" /> Reportar identidad robada
                </CardTitle>
                <CardDescription>
                  Almacenada solo en <code className="font-mono">db_modulo6</code> con hash SHA-256 y vector cifrado AES-256-GCM.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={reportarIdentidadRobada} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="m6-doc">Documento de identidad</Label>
                    <Input
                      id="m6-doc"
                      value={docRobado}
                      onChange={(e) => setDocRobado(e.target.value)}
                      placeholder="Ej. 4512980"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m6-fuente">Fuente del reporte</Label>
                    <Input
                      id="m6-fuente"
                      value={fuenteRobado}
                      onChange={(e) => setFuenteRobado(e.target.value)}
                      placeholder="SEGIP_ALERTA / DENUNCIA_POLICIAL"
                    />
                  </div>
                  <Button type="submit" variant="destructive" className="w-full">
                    Registrar en lista local
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: Educación Financiera Gamificada */}
        <TabsContent value="educacion" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            {/* Perfil Gamificado */}
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="size-5 text-primary" /> Perfil gamificado
                </CardTitle>
                <CardDescription>
                  Completar cursos suma puntos al score (hasta +30) y reduce la tasa de interés (hasta -3%).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-baseline justify-between rounded-xl border border-border bg-background p-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Nivel actual</p>
                    <p className="text-xl font-bold text-foreground">{perfil.nivel}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Puntos</p>
                    <p className="text-2xl font-bold text-primary tabular-nums">{perfil.puntosTotales}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Insignias obtenidas</p>
                  <div className="flex flex-wrap gap-1.5">
                    {perfil.insignias.map((ins) => (
                      <Badge key={ins} variant="secondary" className="gap-1">
                        <Sparkles className="size-3 text-primary" /> {ins}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Catálogo de Cursos */}
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {loadingCursos ? (
                <TableSkeleton filas={3} />
              ) : (
                cursos.map((curso) => {
                  const prog = progresos.find((p) => p.cursoId === curso.id);
                  const pct = prog?.avancePct ?? 0;
                  const completado = pct === 100;
                  return (
                    <Card key={curso.id} className="flex flex-col justify-between">
                      <CardHeader>
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-base leading-snug">{curso.titulo}</CardTitle>
                          <BookOpen className="size-4 shrink-0 text-primary" />
                        </div>
                        <CardDescription>
                          {curso.modulos} módulos · +{curso.bonoScore} pts score · -{curso.bonoTasaPct}% tasa
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Progreso</span>
                            <span className="font-medium tabular-nums">{pct}%</span>
                          </div>
                          <Progress value={pct} />
                        </div>
                        <Button
                          size="sm"
                          variant={completado ? "outline" : "default"}
                          disabled={completado}
                          className="w-full"
                          onClick={() => avanzarCurso(curso)}
                        >
                          {completado ? "Completado y bonificado" : "Avanzar siguiente módulo"}
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
