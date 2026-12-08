// Seed de Identidad, Fraude y Educación
import { PrismaClient } from '@prisma/client';
import { hashDocumento, mezclar, plantillaDesdeHash, similitudCoseno } from '../src/comun/biometria';
import { cifrar } from '../src/comun/cifrado';

const prisma = new PrismaClient();
const fuentes = ['Denuncia policial', 'Reporte ASFI', 'Banco aliado', 'Lista interna NeoLend'];

const cursos = [
  { titulo: 'Presupuesto personal', descripcion: 'Organiza ingresos y gastos del mes', modulos: 4, puntos: 120, bonoScore: 10, bonoTasaPct: 0.5, insignia: 'Presupuesto al día' },
  { titulo: 'Ahorro inteligente', descripcion: 'Metas de ahorro y fondo de emergencia', modulos: 5, puntos: 150, bonoScore: 15, bonoTasaPct: 0.5, insignia: 'Ahorrador estrella' },
  { titulo: 'Uso responsable del crédito', descripcion: 'Tasas, cuotas y cómo leer tu plan de pagos', modulos: 6, puntos: 200, bonoScore: 20, bonoTasaPct: 1, insignia: 'Crédito responsable' },
  { titulo: 'Billeteras digitales seguras', descripcion: 'Pagos móviles sin riesgos', modulos: 3, puntos: 100, bonoScore: 10, bonoTasaPct: 0.5, insignia: 'Pagos seguros' },
  { titulo: 'Evita el sobreendeudamiento', descripcion: 'Cuánto puedes pagar sin ahogarte', modulos: 5, puntos: 180, bonoScore: 20, bonoTasaPct: 1, insignia: 'Deuda bajo control' },
  { titulo: 'Emprende con finanzas sanas', descripcion: 'Separa las cuentas del negocio y del hogar', modulos: 6, puntos: 250, bonoScore: 25, bonoTasaPct: 1, insignia: 'Emprendedor' },
];

const perfiles: [string, number[], Record<number, number>][] = [
  ['María Quispe', [1, 2], { 3: 3 }],
  ['Juan Mamani', [1], { 2: 2 }],
  ['Rosa Condori', [1, 2, 3, 4], {}],
  ['Carlos Choque', [4], {}],
  ['Ana Flores', [1, 2, 3, 5, 6], {}],
  ['Luis Vargas', [], { 1: 2 }],
  ['Sofía Rojas', [3, 5], {}],
  ['Pedro Huanca', [], { 4: 1 }],
  ['Elena Ticona', [2, 6], {}],
  ['Miguel Apaza', [3, 4, 5, 6], {}],
];

const nivelPara = (p: number) => (p >= 700 ? 'ORO' : p >= 300 ? 'PLATA' : 'BRONCE');

async function main() {
  await prisma.progresoCurso.deleteMany();
  await prisma.perfilGamificado.deleteMany();
  await prisma.curso.deleteMany();
  await prisma.verificacionFraude.deleteMany();
  await prisma.identidadRobada.deleteMany();
  await prisma.auditoria.deleteMany();
  await prisma.eventoRecibido.deleteMany();

  const robadas: { id: number; plantilla: number[]; fuente: string }[] = [];
  for (let i = 1; i <= 20; i++) {
    const doc = `80000${String(i).padStart(2, '0')}`;
    const h = hashDocumento(doc);
    const plantilla = i === 20
      ? mezclar(plantillaDesdeHash(hashDocumento('7000777')), plantillaDesdeHash(hashDocumento('ruido-20')), 0.83)
      : plantillaDesdeHash(h);
    const fuente = fuentes[i % fuentes.length];
    const r = await prisma.identidadRobada.create({
      data: { documentoHash: h, plantillaBiometrica: cifrar(JSON.stringify(plantilla)), fuente, reportadaEn: new Date(Date.now() - i * 86_400_000) },
    });
    robadas.push({ id: r.id, plantilla, fuente });
  }

  const casos: { doc: string; reglasExtra?: string[]; riesgo?: string }[] = [
    ...Array.from({ length: 18 }, (_, i) => ({ doc: `61${String(23450 + i * 37)}` })),
    { doc: '7000777' },
    { doc: '7000777' },
    { doc: '6555001', reglasExtra: ['VELOCIDAD_DOCUMENTO (3 en 10 min)'], riesgo: 'MEDIO' },
    { doc: '6555002', reglasExtra: ['VELOCIDAD_DISPOSITIVO (4 en 10 min)'], riesgo: 'MEDIO' },
    { doc: '8000003' },
    { doc: '8000007' },
  ];

  for (let i = 0; i < casos.length; i++) {
    const c = casos[i];
    const h = hashDocumento(c.doc);
    const v = plantillaDesdeHash(h);
    const sims = robadas.map((r) => ({ identidadId: r.id, fuente: r.fuente, similitud: Math.round(similitudCoseno(v, r.plantilla) * 10000) / 10000 }));
    const max = Math.max(...sims.map((s) => s.similitud));
    const reglas = [...(c.reglasExtra ?? [])];
    if (max >= 0.9) reglas.unshift('DOCUMENTO_REPORTADO', 'BIOMETRIA_IDENTIDAD_ROBADA');
    else if (max >= 0.75) reglas.unshift('COINCIDENCIA_BIOMETRICA_PARCIAL');
    const riesgo = c.riesgo ?? (max >= 0.9 ? 'ALTO' : max >= 0.75 ? 'MEDIO' : 'BAJO');
    await prisma.verificacionFraude.create({
      data: {
        solicitudId: `H-${2001 + i}`,
        documentoHash: h,
        dispositivo: `disp-${(i % 7) + 1}`,
        similitudMax: Math.max(0, max),
        coincidencias: sims.filter((s) => s.similitud >= 0.75).sort((a, b) => b.similitud - a.similitud),
        reglasActivadas: reglas,
        riesgo,
        duracionMs: 40 + ((i * 13) % 90),
        fecha: new Date(Date.now() - (casos.length - i) * 45 * 60_000),
      },
    });
  }

  const creados: (typeof cursos[number] & { id: number })[] = [];
  for (const c of cursos) creados.push(await prisma.curso.create({ data: c }) as typeof c & { id: number });

  for (const [usuario, completos, parciales] of perfiles) {
    let puntos = 0;
    let bonoScore = 0;
    let bonoTasa = 0;
    const insignias: string[] = [];
    for (const n of completos) {
      const c = creados[n - 1];
      await prisma.progresoCurso.create({
        data: { documento: usuario, cursoId: c.id, modulosCompletados: c.modulos, avancePct: 100, puntos: c.puntos, completadoEn: new Date(Date.now() - n * 86_400_000) },
      });
      puntos += c.puntos;
      bonoScore += c.bonoScore;
      bonoTasa = Math.min(3, bonoTasa + c.bonoTasaPct);
      insignias.push(c.insignia);
    }
    for (const [n, mods] of Object.entries(parciales)) {
      const c = creados[Number(n) - 1];
      const p = Math.round((c.puntos * mods) / c.modulos);
      await prisma.progresoCurso.create({
        data: { documento: usuario, cursoId: c.id, modulosCompletados: mods, avancePct: Math.round((mods / c.modulos) * 100), puntos: p },
      });
      puntos += p;
    }
    if (completos.length >= 1) insignias.push('Primer curso completado');
    if (completos.length >= 3) insignias.push('Constancia (3 cursos)');
    const nivel = nivelPara(puntos);
    if (nivel !== 'BRONCE') insignias.push(nivel === 'ORO' ? 'Nivel Oro' : 'Nivel Plata');
    await prisma.perfilGamificado.create({
      data: { documento: usuario, puntosTotales: puntos, nivel, insignias, bonoScoreTotal: bonoScore, bonoTasaTotal: bonoTasa },
    });
  }

  console.log(`Seed OK: 20 identidades robadas · ${casos.length} verificaciones · ${cursos.length} cursos · ${perfiles.length} perfiles`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
