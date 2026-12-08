export const VARIABLES = [
  'pagoServiciosPct', 'antiguedadTelefoniaMeses', 'recargasMes',
  'transaccionesBilletera', 'comprasEcommerce', 'devolucionesEcommerce',
] as const;
export type VariableScoring = (typeof VARIABLES)[number];
export type EntradasScoring = Record<VariableScoring, number>;
export type PesosScoring = Record<VariableScoring, number>;
export const MEDIAS: EntradasScoring = {
  pagoServiciosPct: 0.75,
  antiguedadTelefoniaMeses: 36,
  recargasMes: 5,
  transaccionesBilletera: 20,
  comprasEcommerce: 10,
  devolucionesEcommerce: 1,
};
export interface ResultadoMotor {
  score: number;
  banda: 'A' | 'B' | 'C' | 'D';
  shap: Array<{ variable: VariableScoring; valor: number; aporte: number }>;
}
export function bandaDe(score: number): ResultadoMotor['banda'] {
  if (score >= 750) return 'A';
  if (score >= 650) return 'B';
  if (score >= 550) return 'C';
  return 'D';
}
export function calcularScore(
  entradas: EntradasScoring,
  pesos: PesosScoring,
  intercepto: number,
  bono = 0,
  ajusteBuro = 0,
): ResultadoMotor {
  const shap = VARIABLES.map((variable) => ({
    variable,
    valor: entradas[variable],
    aporte: redondear(pesos[variable] * (entradas[variable] - MEDIAS[variable])),
  }));
  const logit = intercepto + shap.reduce((total, item) => total + item.aporte, 0);
  const probabilidad = 1 / (1 + Math.exp(-logit));
  const scoreBase = Math.round(300 + probabilidad * 550);
  const score = Math.max(300, Math.min(850, scoreBase + Math.min(30, Math.max(0, Math.trunc(bono))) + ajusteBuro));
  return { score, banda: bandaDe(score), shap };
}
function redondear(valor: number) { return Math.round(valor * 10000) / 10000; }
