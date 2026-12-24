# Puesta en marcha de Diamante 7

Para quien administra la liga. No hace falta saber programar. Se hace una sola vez, en este orden, y
desde una computadora.

Los dos servicios que se usan, GitHub y Supabase, tienen plan gratis. Los nombres de los botones van en
inglés porque así salen en sus páginas; si alguno cambió de sitio, búscalo por el nombre.

## 1. GitHub

Aquí vive el programa y de aquí sale la página.

1. Entra a <https://github.com> y crea una cuenta si no tienes.
2. Toca **New repository**. Ponle nombre, por ejemplo `libreta-softbol`, elige **Public** y toca
   **Create repository**. No marques ninguna casilla de archivos.
   - Tiene que ser público para que la página salga gratis. No lleva datos de la liga ni claves.
3. Sube el código. Abre una terminal en la carpeta del proyecto y corre estas líneas, con tu usuario:

   ```
   git remote add origin https://github.com/TU-USUARIO/libreta-softbol.git
   git push -u origin main --tags
   ```

4. En el repositorio entra a **Settings**, **Pages**. En **Source** elige **GitHub Actions**.

La primera vez la acción «Publicar» sale en rojo. Es normal: todavía le faltan los datos del paso 3.

## 2. Supabase

Aquí se guardan los juegos y las cuentas.

1. Entra a <https://supabase.com>, crea una cuenta y toca **New project**. Ponle nombre y una clave para la
   base. Guarda esa clave en un lugar seguro: la app no la usa. Elige la región más cercana.
2. Cuando el proyecto esté listo, abre **SQL Editor** y toca **New query**.
3. Abre en tu computadora `supabase/migrations/0001_esquema.sql`, copia todo, pégalo y toca **Run**. Debe
   decir que terminó bien.
4. Haz lo mismo con `supabase/migrations/0002_permisos.sql`. El orden importa: primero el `0001`.
5. Entra a **Authentication**, **Sign In / Providers**:
   - En **User Signups** apaga **Confirm email** y toca **Save changes**.
   - En **Auth Providers** abre **Email**, pon **Minimum password length** en **8** y toca **Save**.

## 3. Conectar

1. En Supabase abre **Project Settings**:
   - En **Data API** copia la dirección del proyecto, que empieza con `https://` y termina en
     `.supabase.co`.
   - En **API Keys** copia la clave publicable, que empieza con `sb_publishable_`.
   - **Nunca copies la clave secreta** (`sb_secret_…` o `service_role`). Con ella cualquiera podría cambiarlo
     todo, y el repositorio es público.
2. En GitHub entra a **Settings**, **Secrets and variables**, **Actions**, y abre la pestaña **Variables**. Con
   **New repository variable** agrega estas dos:

   | Nombre                          | Valor                    |
   | ------------------------------- | ------------------------ |
   | `VITE_SUPABASE_URL`             | la dirección             |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | la clave `sb_publishable_` |

3. Abre **Actions**, elige **Publicar** y toca **Run workflow**. Tarda unos minutos. Cuando salga en verde,
   la dirección de la app aparece en **Settings**, **Pages**.
4. Si tienes un dominio propio, ponlo **antes** de mandar invitaciones, porque cada enlace lleva la dirección:
   - Donde manejas el dominio crea un registro **CNAME** hacia `TU-USUARIO.github.io`. En Cloudflare déjalo en
     **DNS only**.
   - En GitHub, **Settings**, **Pages**, escríbelo en **Custom domain** y marca **Enforce HTTPS** cuando te deje.

## 4. Primer administrador

Hazlo enseguida: la primera persona que crea la liga es quien la administra.

1. Abre la dirección de la app. Toca **Crear mi cuenta** y pon tu correo y una clave de 8 letras o más.
2. Abajo, en «¿Eres quien organiza?», toca **Crear la liga**. Pon el nombre, la modalidad y tu nombre.
3. En **Ajustes** revisa las reglas: entradas, robo de bases y nocaut.
4. En **Equipos** agrega los equipos y sus jugadores. Las fotos son opcionales; si juegan menores, pide
   permiso a sus padres.
5. En **Calendario** agrega los juegos, o genera la temporada completa.
6. En **Ajustes** crea una invitación para cada manager y mándala por WhatsApp. Cada enlace sirve para una
   sola persona y vence en 14 días.

Antes de repartir las invitaciones, comprueba tres cosas:

- Crea otra cuenta con otro correo y **sin** invitación. No debe ver nada de la liga.
- Instala la app en un Android (Chrome, menú, **Instalar aplicación**) y en un iPhone (Safari, compartir,
  **Agregar a inicio**).
- Sube una foto, copia la dirección de la imagen y ábrela una hora después en una ventana privada. No debe
  abrir.

## 5. Juego piloto

Un juego de verdad, con dos managers, y alguien anotando en papel al mismo tiempo.

Antes de empezar:

1. Cada manager abre el juego, pone su alineación y toca **Guardar alineación**.
2. Uno de los dos toca **Empezar juego**.
3. Con los dos teléfonos en la mano: anota una jugada y mira que salga en el otro en 10 segundos o menos. Apaga
   los datos de uno, anota otra, enciéndelos y mira que llegue sola.

Durante el juego:

- Cada manager anota cuando su equipo batea. Cuando está en el campo, ve lo que anota el otro.
- Arriba siempre dice cómo va el envío: «Todo guardado», «3 jugadas por enviar» o «Sin señal». Sin señal se
  sigue anotando igual.
- Un solo teléfono por equipo.
- Al terminar, espera a que los dos digan «Todo guardado» y toca **Cerrar juego**.

**Vuelve al papel y avisa** si pasa algo de esto:

- Una jugada que decía «Todo guardado» no aparece en el otro teléfono al recargar.
- El marcador no cuadra con el papel y corregir una jugada no lo arregla.
- Alguien logra cambiar una jugada del otro equipo. En ese caso quita la página ese mismo día: **Settings**,
  **Pages**, **Unpublish site**. Las jugadas no se borran.

Después del piloto falta comprobar dos cosas más: anotar una entrada usando solo el teclado y otra con el lector
de pantalla del teléfono, y volver una vez a la versión anterior, como se explica abajo.

Si todo cuadró, reparte las demás invitaciones. Las apps viejas se quitan dos semanas después, no antes.

## Si algo falla

**La app no conecta después de varios días sin usarla.** El plan gratis de Supabase se pausa cuando casi nadie lo
usa en 7 días. Antes de hacerlo te manda un correo de aviso. Para reactivarlo entra a Supabase, abre el proyecto
y toca **Resume project**; tarda unos minutos y no se pierde nada. Tienes hasta un año para hacerlo. Los viernes
abre la app para comprobar que conecta, y si llega el correo de aviso entra ese día a Supabase.

**Dice «Falta configurar la conexión con la base».** Falta una de las dos variables del paso 3, o se agregaron
después de publicar. Revísalas y corre **Publicar** otra vez.

**Alguien olvidó su clave.** La app no manda correos: se la cambia el administrador. Pruébalo una vez con una
cuenta de prueba antes del piloto. En Supabase abre **SQL Editor**, pega esto con su correo y una clave
nueva de 8 letras o más, y toca **Run**:

```sql
update auth.users
set encrypted_password = extensions.crypt('LA-CLAVE-NUEVA', extensions.gen_salt('bf'))
where email = 'correo@de-la-persona.com'
returning email;
```

Debe responder con ese correo; si no responde nada, el correo está mal escrito. Después borra la consulta para
que la clave no se quede guardada ahí.

**Un manager no puede ir a un juego.** Abre el juego, toca **Suplentes** y elige quién anota por ese equipo. Solo
vale para ese juego.

**Dice «No se pudo guardar».** Debajo está cada jugada con su motivo. **Reintentar** la manda otra vez;
**Descartar** la borra de ese teléfono.

**Dice «Faltan jugadas de…».** Al otro equipo le queda una mitad sin terminar, casi siempre porque su teléfono no
tiene señal. Espera a que llegue antes de cerrar el juego.

**Una versión nueva salió mala.** Abre una terminal en la carpeta del proyecto y corre estas dos líneas:

```
git revert --no-edit HEAD
git push
```

Eso deshace solo el último cambio; si fueron varios, repítelo o pide ayuda. La página se publica sola en unos
minutos. Los juegos guardados no se tocan.

**No se ve la versión nueva.** Cierra la app del todo y ábrela con señal, dos veces.
