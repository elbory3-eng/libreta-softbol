---
description: Reglas de base de datos y permisos
paths:
  - "supabase/**"
  - "tests/bd/**"
---

# Base de datos

- Una migración que ya corrió en Supabase no se edita: se agrega otra con el número siguiente.
- Toda tabla nueva lleva `liga_id`, RLS encendido, políticas y GRANT por columna.
- Toda función `security definer` lleva `set search_path = ''` y nombres con esquema.
- `anon` no recibe ningún permiso.
- Solo funciones del núcleo de Postgres: `gen_random_uuid()` y `sha256()`; nada de pgcrypto.
- Cada regla nueva trae una prueba que la intenta romper con el rol `authenticated`.
- Los errores de negocio son una palabra fija (`juego_no_en_vivo`) que está en
  `src/datos/contrato.js`.
