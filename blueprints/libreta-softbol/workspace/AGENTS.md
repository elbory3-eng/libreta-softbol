# Libreta de Softbol — instrucciones para agentes

App web instalable para anotar en vivo los juegos de una liga de softbol y sacar sus estadísticas.

## Comandos

| Tarea | Comando |
|---|---|
| Instalar | `npm ci` |
| Construir | `npm run build` |
| Pruebas | `npm test` · un archivo: `npm test -- <ruta>` |
| Pruebas en navegador | `npm run test:e2e` |
| Código | `npm run lint` · `npm run format` · `npm run format:check` |
| Todo junto | `npm run verificar` |

## Innegociable

1. Una jugada se anula, nunca se borra; jugadores y equipos se archivan.
2. No se guardan totales: todo se calcula reproduciendo las jugadas.
3. Los permisos se deciden en la base de datos, no en la pantalla.
4. Ninguna clave secreta en el código ni en el repo.
5. Ninguna jugada se pierde en silencio.
6. `referencia/` y `blueprints/` son de solo lectura, salvo el campo `status` de `tasks.json`.

La arquitectura, los límites entre carpetas y los colores están en `CLAUDE.md`, en esta carpeta. El
orden de trabajo está en `blueprints/libreta-softbol/tasks.json`.
