const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planFrances, centavos, distribuirPago, sumarMeses, diasEntre } = require('../dist/cobranza/calculos');

test('amortización conserva cada centavo de capital y ajusta únicamente el cierre', () => {
  for (const monto of [100, 500.01, 1234.56]) for (const plazo of [1, 3, 12, 60]) for (const tasa of [0, 18, 32]) {
    const cuotas = planFrances(monto, tasa, plazo, new Date('2026-01-31T00:00:00Z'));
    assert.equal(cuotas.reduce((s, c) => s + centavos(c.capital), 0), centavos(monto));
    for (const c of cuotas) assert.equal(centavos(c.total), centavos(c.capital) + centavos(c.interes));
    assert.ok(cuotas.every(c => c.capital > 0));
    if (plazo > 2) assert.ok(Math.max(...cuotas.slice(0, -1).map(c => centavos(c.total))) - Math.min(...cuotas.slice(0, -1).map(c => centavos(c.total))) <= 1);
  }
});
test('fin de mes y año bisiesto no omiten febrero', () => {
  assert.equal(sumarMeses(new Date('2028-01-31Z'), 1).toISOString(), '2028-02-29T00:00:00.000Z');
  assert.equal(sumarMeses(new Date('2027-01-31Z'), 1).toISOString(), '2027-02-28T00:00:00.000Z');
  assert.equal(diasEntre(new Date('2026-12-08T23:59:59Z'), new Date('2026-12-09T00:00:01Z')), 1);
});
test('excedente cubre cuotas siguientes sin perder dinero', () => {
  assert.deepEqual(distribuirPago([{ id: 1, total: 100, pagado: 70 }, { id: 2, total: 100, pagado: 0 }], 50), [
    { cuotaId: 1, monto: 30, pagado: 100 }, { cuotaId: 2, monto: 20, pagado: 20 },
  ]);
});
test('rechaza sobrepago, montos inválidos y planes imposibles', () => {
  assert.throws(() => distribuirPago([{ id: 1, total: 100, pagado: 70 }], 30.01), /saldo/);
  assert.throws(() => distribuirPago([], 0), /positivo/);
  for (const args of [[0, 18, 12], [100, -1, 12], [100, 18, 0], [0.01, 18, 12]]) {
    assert.throws(() => planFrances(...args, new Date()));
  }
});
