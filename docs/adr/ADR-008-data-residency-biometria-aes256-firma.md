# ADR-008: Data Residency Local para Biometría y Cifrado AES-256-GCM

- **Estado:** Aceptado · **Autor:** Axl (con Elias)
- **Atributos:** Cumplimiento legal, privacidad biométrica, confidencialidad

## Contexto
La regulación local exige que los datos biométricos nunca salgan del país (prohibiendo APIs extranjeras de reconocimiento facial) y que los datos financieros sensibles se cifren con AES-256.

## Decisión
1. Aislar toda la biometría en `ms-modulo6` (`db_modulo6` dentro del país), almacenando `documentoHash` (SHA-256) y `plantillaBiometrica` cifrada con **AES-256-GCM** (`crypto` nativo). La similitud (coseno) se calcula localmente y los eventos `fraude.verificacion.completada` nunca exponen plantillas.
2. Cifrar con **AES-256-GCM** el documento del cliente en `ms-modulo1` y el destino de pago en `ms-modulo3`.

## Consecuencias
✅ Cumplimiento total de data residency y protección de datos sensibles sin dependencias externas. ⚠️ Las claves de cifrado deben gestionarse en KMS/Vault local por región.

## Evidencia en el prototipo
`contracts/modulo6.md`, `contracts/modulo1.md`, `contracts/modulo3.md`.
