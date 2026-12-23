---
description: Reglas de pantallas
paths:
  - "src/pantallas/**"
  - "src/juego/**"
  - "tests/e2e/**"
---

# Pantallas

- Español dominicano llano; sin palabras técnicas ni códigos de error a la vista.
- Toda lista tiene tres estados escritos: cargando, vacía y error.
- Usa las clases de `src/estilos.css`; ningún color escrito a mano.
- Todo campo tiene `<label for>`; todo botón de solo ícono tiene `aria-label`.
- Lo que cambia solo (marcador, estado del envío) va en una región `aria-live="polite"`.
- Un repintado en vivo no borra lo que la persona está escribiendo ni cierra una hoja abierta.
- Las acciones que no se pueden deshacer piden un segundo toque.
- En las pruebas, busca por rol y nombre visible antes que por clase.
