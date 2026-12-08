import assert from 'node:assert/strict';
import test from 'node:test';
import { bandaDe, calcularScore, EntradasScoring, MEDIAS, PesosScoring } from './motor-scoring';

const pesos: PesosScoring = {
  pagoServiciosPct: 2.4, antiguedadTelefoniaMeses: 0.018, recargasMes: 0.09,
  transaccionesBilletera: 0.025, comprasEcommerce: 0.035, devolucionesEcommerce: -0.16,
};
test('asigna las bandas en los límites contractuales', () => {
  assert.equal(bandaDe(750), 'A'); assert.equal(bandaDe(650), 'B');
  assert.equal(bandaDe(550), 'C'); assert.equal(bandaDe(549), 'D');
});
test('produce un resultado determinista entre 300 y 850', () => {
  const entradas: EntradasScoring = { ...MEDIAS, pagoServiciosPct: 0.95, transaccionesBilletera: 38 };
  const resultado = calcularScore(entradas, pesos, -2.1);
  assert.deepEqual(resultado, calcularScore(entradas, pesos, -2.1));
  assert.ok(resultado.score >= 300 && resultado.score <= 850);
});
test('calcula SHAP como peso por diferencia respecto a la media', () => {
  const resultado = calcularScore({ ...MEDIAS, recargasMes: 7 }, pesos, -2.1);
  assert.equal(resultado.shap.find((x) => x.variable === 'recargasMes')?.aporte, 0.18);
});
test('limita el bono educativo a 30 puntos', () => {
  const base = calcularScore(MEDIAS, pesos, -2.1, 0).score;
  assert.equal(calcularScore(MEDIAS, pesos, -2.1, 50).score, base + 30);
});
test('aplica exactamente la penalización SIN_BURO de 40 puntos', () => {
  const base = calcularScore(MEDIAS, pesos, -2.1).score;
  assert.equal(calcularScore(MEDIAS, pesos, -2.1, 0, -40).score, base - 40);
});
