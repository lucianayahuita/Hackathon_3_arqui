// Genera services/ms-modulo1..6 a partir de services/ms-template.
// Uso: node scripts/generar-servicios.mjs [--force]
// Solo Axl lo corre (al renombrar el dominio cuando llegue el kata). NO pisa servicios existentes sin --force.
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const force = process.argv.includes('--force');

// Topología GENÉRICA (ajustar al kata): quién publica a quién.
const servicios = [
  { n: 1, nombre: 'Servicio Central (M1)', dueno: 'Jean', consume: [], planB: [2, 4] },
  { n: 2, nombre: 'Servicio M2', dueno: 'Laura', consume: ['modulo1.registro.creado', 'modulo1.registro.estado-cambiado'], planB: [] },
  { n: 3, nombre: 'Servicio M3', dueno: 'Elias', consume: [], planB: [5, 6] },
  { n: 4, nombre: 'Servicio M4', dueno: 'Jean', consume: ['modulo1.registro.creado', 'modulo1.registro.estado-cambiado'], planB: [] },
  { n: 5, nombre: 'Servicio M5', dueno: 'Laura', consume: ['modulo3.registro.creado', 'modulo3.registro.estado-cambiado'], planB: [] },
  { n: 6, nombre: 'Servicio M6', dueno: 'Elias', consume: ['modulo3.registro.creado', 'modulo3.registro.estado-cambiado'], planB: [] },
];

const tpl = join(raiz, 'services', 'ms-template');
for (const s of servicios) {
  const dir = join(raiz, 'services', `ms-modulo${s.n}`);
  if (existsSync(dir) && !force) {
    console.log(`= ms-modulo${s.n} ya existe (usa --force para regenerar)`);
    continue;
  }
  cpSync(tpl, dir, {
    recursive: true,
    filter: (src) => !/[\\/](node_modules|dist)([\\/]|$)/.test(src) && !/[\\/]\.env$/.test(src) && !/AGENTS\.md$/.test(src),
  });

  const pkgPath = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.name = `ms-modulo${s.n}`;
  pkg.description = `${s.nombre} — dueño: ${s.dueno}`;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

  const lockPath = join(dir, 'package-lock.json');
  if (existsSync(lockPath)) {
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    lock.name = pkg.name;
    if (lock.packages?.['']) lock.packages[''].name = pkg.name;
    writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  }

  const env = `# ${s.nombre} — dueño back: ${s.dueno}
SERVICE_NAME="${s.nombre}"
MODULE_KEY=modulo${s.n}
PORT=${3000 + s.n}
DATABASE_URL="postgresql://hack:hack@localhost:5433/db_modulo${s.n}?schema=public"
# kafka = Redpanda con fallback HTTP; http = Plan B directo
EVENTS_MODE=kafka
KAFKA_BROKERS=localhost:9092
KAFKA_TOPICS_CONSUME=${s.consume.join(',')}
EVENT_SUBSCRIBERS=${s.planB.map((p) => `http://localhost:${3000 + p}`).join(',')}
`;
  writeFileSync(join(dir, '.env.example'), env);
  writeFileSync(join(dir, '.env'), env);
  console.log(`+ ms-modulo${s.n} (:${3000 + s.n}) ${s.nombre}`);
}
