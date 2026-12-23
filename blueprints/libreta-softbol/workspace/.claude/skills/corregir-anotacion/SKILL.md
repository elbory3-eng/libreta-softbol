---
name: corregir-anotacion
description: Investiga y arregla un marcador, promedio o estadística que salió mal en la Libreta de Softbol. Úsala cuando alguien diga que las carreras, impulsadas, outs, ERA o posiciones no cuadran.
---

# Corregir un número que no cuadra

## Pasos

1. Consigue las jugadas del juego y escríbelas como una lista en `tests/unit/regresiones.test.js`,
   con nombres inventados.
2. Escribe el resultado correcto según la regla de softbol y confirma que la prueba falla.
3. Mira primero `ignoradas`, `avisos` e `incompletas`: muchas veces falta una jugada, no hay fallo.
4. Arregla `src/motor/`; nunca sumes o restes el número en la pantalla.

## Verificar

```bash
npm test -- tests/unit tests/paridad     # espera: termina en 0
```

## No

- No guardes el total corregido en la base. Para un marcador oficial distinto existe el marcador
  oficial del administrador, con su motivo.
