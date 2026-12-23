---
description: Reglas del motor de anotación
paths:
  - "src/motor/**"
  - "tests/unit/**"
  - "tests/paridad/**"
---

# Motor

- Funciones puras: la misma entrada da la misma salida y nunca se modifica la entrada.
- `reproducir()` no lanza errores por jugadas raras: las pone en `ignoradas` o en `avisos`.
- Las claves de estadística son las del motor viejo (`AB`, `RBI`, `ER`, `O`…) para poder compararlos.
- El pitcheo se deriva del bateo. Nadie anota un out dos veces.
- La media entrada sale del campo `media` de la jugada, no de contar outs.
- Con una media incompleta no se declara el final automático.
- Un cambio en el motor exige que `tests/paridad/paridad.test.js` siga pasando. Si la diferencia es a
  propósito, se escribe en la lista de diferencias de esa prueba con su razón.
