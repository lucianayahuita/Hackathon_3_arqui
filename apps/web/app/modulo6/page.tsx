"use client";

/**
 * Módulo 6 · Identidad, Fraude Biométrico Local (Data Residency) y Educación Gamificada.
 * Dueño: Axl (back: Elias · ms-modulo6 :3006).
 * Conectado al backend real vía /api/m6/* con fallback a MOCKS_NEOLEND.m6.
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
  Trophy,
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
import { useRol } from "@/lib/rol";
import type {
  CursoEducacion,
  PerfilGamificado,
  ProgresoCurso,
  StatsM6,
  VerificacionFraude,
} from "@/lib/types";
import { useApi } from "@/lib/use-api";

type CursoConProgreso = CursoEducacion & { miProgreso?: ProgresoCurso | null };

export default function Modulo6FraudeEducacionPage() {
  const rol = useRol();
  const rolUpper = (rol?.id ?? "").toUpperCase();
  const esSolicitante = rolUpper === "SOLICITANTE";
  const esAdmin = rolUpper === "ADMIN" || !rol;
  const puedeVerFraude = esAdmin || rolUpper === "ANALISTA";

  const {
    data: verificacionesApi,
    loading: loadingFraude,
    isMock: isMockFraude,
    reload: reloadFraude,
  } = useApi<VerificacionFraude[]>("m6", "/fraude/verificaciones", MOCKS_NEOLEND.m6.verificaciones);

  const {
    data: cursosApi,
    loading: loadingCursos,
    isMock: isMockCursos,
    reload: reloadCursos,
  } = useApi<CursoConProgreso[]>("m6", "/cursos", MOCKS_NEOLEND.m6.cursos);

  const {
    data: rankingApi,
    reload: reloadRanking,
  } = useApi<PerfilGamificado[]>("m6", "/ranking?limit=5", [MOCKS_NEOLEND.m6.perfil]);

  const {
    data: perfilApi,
    reload: reloadPerfil,
  } = useApi<PerfilGamificado>("m6", "/perfil", MOCKS_NEOLEND.m6.perfil);

  const {
    data: statsApi,
    loading: loadingStats,
    isMock: isMockStats,
    reload: reloadStats,
  } = useApi<StatsM6>("m6", "/stats", MOCKS_NEOLEND.m6.stats);

  const isMock = isMockStats && isMockFraude && isMockCursos;
  const stats = statsApi ?? MOCKS_NEOLEND.m6.stats;
  const cursos: CursoConProgreso[] = cursosApi ?? MOCKS_NEOLEND.m6.cursos;
  const verificaciones = verificacionesApi ?? MOCKS_NEOLEND.m6.verificaciones;
  const ranking = rankingApi ?? [MOCKS_NEOLEND.m6.perfil];
  const perfil = perfilApi ?? MOCKS_NEOLEND.m6.perfil;

  const [filtroRiesgo, setFiltroRiesgo] = useState("TODOS");
  const [docRobado, setDocRobado] = useState("");
  const [fuenteRobado, setFuenteRobado] = useState("Denuncia policial");
  const [docVerificar, setDocVerificar] = useState("8000001");
  const [enviando, setEnviando] = useState(false);

  const filtradas = useMemo(() => {
    return verificaciones.filter((v) => filtroRiesgo === "TODOS" || v.riesgo === filtroRiesgo);
  }, [verificaciones, filtroRiesgo]);

  function reloadAll() {
    reloadStats();
    reloadFraude();
    reloadCursos();
    reloadRanking();
    if (esSolicitante) reloadPerfil();
  }

  async function reportarIdentidadRobada(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (docRobado.trim().length < 4) {
      toast.error("El documento debe tener al menos 4 caracteres.");
      return;
    }
    setEnviando(true);
    try {
      await api.post("m6", "/fraude/identidades-robadas", {
        documento: docRobado.trim(),
        fuente: fuenteRobado.trim() || "Lista interna",
      });
      toast.success("Identidad robada registrada localmente (SHA-256 + AES-256-GCM).");
      setDocRobado("");
      reloadAll();
    } catch {
      /* toast de error mostrado automáticamente por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function ejecutarVerificacion() {
    if (!docVerificar.trim()) {
      toast.error("Ingresa un documento para verificar.");
      return;
    }
    setEnviando(true);
    try {
      const solicitudId = `SOL-${Date.now().toString().slice(-4)}`;
      const res = await api.post<VerificacionFraude>("m6", "/fraude/verificar", {
        solicitudId,
        documento: docVerificar.trim(),
        dispositivo: "web-portal",
      });
      toast.success(`Verificación ${solicitudId}: riesgo ${res.riesgo} (${res.duracionMs} ms).`);
      reloadAll();
    } catch {
      /* toast de error mostrado automáticamente por api.ts */
    } finally {
      setEnviando(false);
    }
  }

  async function avanzarCurso(curso: CursoConProgreso) {
    setEnviando(true);
    try {
      const res = await api.post<{ mensaje?: string; completado?: boolean }>(
        "m6",
        `/cursos/${curso.id}/progreso`,
        { modulos: 1 },
      );
      toast.success(res?.mensaje ?? `Avance registrado en "${curso.titulo}".`);
      reloadAll();
    } catch {
      /* toast de error (incluyendo 403 si no es SOLICITANTE o 409 si ya completó) lo muestra api.ts */
    } finally {
      setEnviando(false);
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
            <DataSourceBadge isMock={isMock} loading={loadingStats} />
            <Button variant="outline" size="sm" onClick={reloadAll}>
              <RefreshCw className="size-4" /> Actualizar
            </Button>
          </>
        }
      />

      {isMock && (
        <Alert>
          <ShieldAlert className="size-4" />
          <AlertTitle>Servicio ms-modulo6 sin conexión</AlertTitle>
          <AlertDescription>
            Mostrando datos simulados mientras <code className="font-mono">ms-modulo6 (:3006)</code> arranca.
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

      <Tabs defaultValue={esSolicitante ? "educacion" : "fraude"} className="space-y-4">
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
          {!puedeVerFraude && (
            <Alert>
              <ShieldAlert className="size-4" />
              <AlertTitle>Acceso restringido por rol</AlertTitle>
              <AlertDescription>
                La bandeja de fraude biométrico requiere rol <code className="font-mono">ANALISTA</code> o <code className="font-mono">ADMIN</code>.
              </AlertDescription>
            </Alert>
          )}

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
                  <div className="flex items-center gap-2">
                    <Input
                      value={docVerificar}
                      onChange={(e) => setDocVerificar(e.target.value)}
                      placeholder="CI a verificar"
                      className="h-8 w-32 font-mono text-xs"
                    />
                    <Button size="sm" variant="outline" disabled={enviando || !esAdmin} onClick={ejecutarVerificacion}>
                      <Fingerprint className="size-4" /> Verificar
                    </Button>
                  </div>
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
                  <EmptyState titulo="Sin verificaciones en este nivel" descripcion="Cambia el filtro de riesgo o ejecuta una verificación." />
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Solicitud</TableHead>
                        <TableHead>Documento (SHA-256)</TableHead>
                        <TableHead>Similitud</TableHead>
                        <TableHead>Riesgo</TableHead>
                        <TableHead>Duración</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtradas.map((v) => (
                        <TableRow key={v.id}>
                          <TableCell className="font-mono text-xs">{v.solicitudId}</TableCell>
                          <TableCell>
                            <p className="max-w-48 truncate font-mono text-xs text-foreground">{v.documentoHash}</p>
                            {Array.isArray(v.reglasActivadas) && v.reglasActivadas.length > 0 && (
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
                    <Label htmlFor="m6-doc">Documento de identidad (mín. 4)</Label>
                    <Input
                      id="m6-doc"
                      value={docRobado}
                      onChange={(e) => setDocRobado(e.target.value)}
                      placeholder="Ej. 9123456"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m6-fuente">Fuente del reporte</Label>
                    <Input
                      id="m6-fuente"
                      value={fuenteRobado}
                      onChange={(e) => setFuenteRobado(e.target.value)}
                      placeholder="Denuncia policial / SEGIP"
                    />
                  </div>
                  <Button type="submit" variant="destructive" className="w-full" disabled={enviando || !puedeVerFraude}>
                    Registrar en lista local
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* TAB 2: Educación Financiera Gamificada */}
        <TabsContent value="educacion" className="space-y-4">
          {!esSolicitante && (
            <Alert>
              <GraduationCap className="size-4" />
              <AlertTitle>Regla de rol para cursos</AlertTitle>
              <AlertDescription>
                Puedes explorar el catálogo y el ranking con tu rol actual; para avanzar módulos y recibir bonificaciones, cambia al rol <code className="font-mono">SOLICITANTE</code>.
              </AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Perfil + Ranking */}
            <div className="space-y-4 lg:col-span-4">
              {esSolicitante && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Award className="size-5 text-primary" /> Mi perfil gamificado
                    </CardTitle>
                    <CardDescription>
                      Completar cursos suma puntos al score (+30 máx.) y reduce la tasa (hasta -3%).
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
                    <div className="flex flex-wrap gap-1.5">
                      {(perfil.insignias ?? []).map((ins) => (
                        <Badge key={ins} variant="secondary" className="gap-1">
                          <Sparkles className="size-3 text-primary" /> {ins}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Trophy className="size-4 text-primary" /> Ranking de solicitantes
                  </CardTitle>
                  <CardDescription>Top perfiles por puntos en educación financiera.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {ranking.map((r, idx) => (
                    <div
                      key={r.documento}
                      className="flex items-center justify-between rounded-lg border border-border bg-background px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-muted-foreground">#{idx + 1}</span>
                        <div>
                          <p className="font-medium text-foreground">{r.documento}</p>
                          <p className="text-[11px] text-muted-foreground">{r.nivel}</p>
                        </div>
                      </div>
                      <span className="font-semibold text-primary tabular-nums">{r.puntosTotales} pts</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Catálogo de Cursos */}
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
              {loadingCursos ? (
                <TableSkeleton filas={3} />
              ) : (
                cursos.map((curso) => {
                  const pct = curso.miProgreso?.avancePct ?? 0;
                  const completado = pct >= 100 || Boolean(curso.miProgreso?.completadoEn);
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
                          disabled={completado || enviando || !esSolicitante}
                          className="w-full"
                          onClick={() => avanzarCurso(curso)}
                        >
                          {completado
                            ? "Completado y bonificado"
                            : esSolicitante
                              ? "Avanzar siguiente módulo"
                              : "Requiere rol SOLICITANTE"}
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
