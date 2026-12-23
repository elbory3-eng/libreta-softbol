---
name: agregar-migracion
description: Agrega un cambio de esquema, permiso o función SQL a la Libreta de Softbol. Úsala cuando haya que crear una tabla o columna, cambiar una política RLS, un trigger o una función de Supabase.
---

# Agregar migración

## Pasos

1. Mira el último número en `supabase/migrations/` y crea a mano el siguiente, por ejemplo
   `0003_descripcion.sql`. No edites las anteriores.
2. Solo cambios que no rompan la app publicada: primero agregar, después dejar de usar, y borrar en
   otra migración posterior.
3. Tabla nueva: `liga_id`, RLS, políticas y GRANT por columna a `authenticated`.
4. Agrega en `tests/bd/permisos.test.js` un caso que debe pasar y uno que debe ser rechazado.
5. Si hay un código de error nuevo, ponlo en `src/datos/contrato.js` y en `src/datos/memoria.js`.

## Verificar

```bash
npm test -- tests/bd          # espera: termina en 0
```

## No

- No la apliques en Supabase: eso lo hace el administrador siguiendo `docs/puesta-en-marcha.md`.
