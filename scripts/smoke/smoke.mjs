// Smoke tests: npm run smoke  (desde la raíz). Sin dependencias (fetch nativo de Node 18+).
// 1) /health y /stats de cada servicio (shape EXACTO de /stats)
// 2) Flujo crítico genérico: crear en M1 → evento llega a M2 y M4 (Kafka o Plan B)
// 3) Plan B directo: POST /eventos a M2
const BASE = process.env.SMOKE_BASE; // ej. http://localhost:3000/api/m  (vía gateway). Vacío = directo a puertos.
const url = (n, path) => (BASE ? `${BASE}${n}${path}` : `http://localhost:${3000 + n}${path}`);
const CLAVES_STATS = ['servicio', 'modulo', 'total', 'activos', 'porEstado', 'montoTotal', 'eventosRecibidos', 'ultimaActualizacion'];

let ok = 0;
let fallos = 0;
const check = (cond, msg) => {
  if (cond) { ok++; console.log(`  ✔ ${msg}`); } else { fallos++; console.log(`  ✘ ${msg}`); }
};
const j = async (u, init) => {
  const r = await fetch(u, { ...init, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('\n== Salud y /stats ==');
const vivos = [];
for (const n of [1, 2, 3, 4, 5, 6]) {
  try {
    const h = await j(url(n, '/health'));
    check(h.status === 200 && h.body?.db === 'up', `M${n} /health (db=${h.body?.db}, kafka=${h.body?.eventos?.kafka})`);
    const s = await j(url(n, '/stats'));
    const faltan = CLAVES_STATS.filter((k) => !(k in (s.body ?? {})));
    const porEstadoOk = Array.isArray(s.body?.porEstado) && s.body.porEstado.every((e) => 'nombre' in e && 'cantidad' in e);
    check(s.status === 200 && faltan.length === 0 && porEstadoOk, `M${n} /stats shape${faltan.length ? ` (faltan: ${faltan})` : ''}`);
    vivos.push(n);
  } catch {
    check(false, `M${n} no responde en ${url(n, '')}`);
  }
}

if (vivos.includes(1)) {
  console.log('\n== Flujo crítico: M1 crea → M2/M4 reciben evento ==');
  const antes = {};
  for (const n of [2, 4]) if (vivos.includes(n)) antes[n] = (await j(url(n, '/eventos'))).body?.length ?? 0;
  const codigo = `SMK-${Date.now().toString(36)}`;
  const c = await j(url(1, '/registros'), { method: 'POST', body: JSON.stringify({ codigo, nombre: 'Smoke test', monto: 10 }) });
  check(c.status === 201, `POST M1 /registros → ${c.status}`);
  const id = c.body?.id;
  const mal = await j(url(1, `/registros/${id}/estado`), { method: 'PATCH', body: JSON.stringify({ estado: 'COMPLETADO' }) });
  check(mal.status === 400, `Regla de negocio: PENDIENTE → COMPLETADO rechazado (${mal.status})`);
  const q = await j(url(1, '/registros?limit=5'));
  check(q.status === 200, `Query opcional ?limit= sin 400 (lección 4) → ${q.status}`);
  await esperar(2500);
  for (const n of [2, 4]) {
    if (!vivos.includes(n)) continue;
    const despues = (await j(url(n, '/eventos'))).body?.length ?? 0;
    check(despues > antes[n], `M${n} recibió modulo1.registro.creado (${antes[n]} → ${despues})`);
  }
}

if (vivos.includes(2)) {
  console.log('\n== Plan B HTTP directo ==');
  const ev = { id: crypto.randomUUID(), tipo: 'modulo1.registro.creado', origen: 'smoke', datos: { id: 0 } };
  const r = await j(url(2, '/eventos'), { method: 'POST', body: JSON.stringify(ev) });
  check(r.status === 202 && r.body?.duplicado === false, `POST M2 /eventos → ${r.status}`);
  const r2 = await j(url(2, '/eventos'), { method: 'POST', body: JSON.stringify(ev) });
  check(r2.body?.duplicado === true, 'Idempotencia: mismo evento no se procesa dos veces');
}

console.log(`\nResultado: ${ok} OK · ${fallos} fallos\n`);
process.exit(fallos ? 1 : 0);
