# minitab

Tab para torneos de debate en formato BP (Parlamentario Británico) de hasta 5 salas. Hace el
sorteo con power pairing y sin repetir posiciones, reparte jueces, recoge resultados con
puntos de equipo y de orador, calcula las clasificaciones y decide qué ve el público.

Funciona entero en el navegador: no hay servidor ni base de datos. La web se publica gratis
con GitHub Pages desde la carpeta `docs/`.

Web: `https://TU-USUARIO.github.io/minitab/` (cambia TU-USUARIO por tu nombre en GitHub).

---

## 1. Crear el proyecto en GitHub

### 1.1 Crear el repositorio

1. Entra en [github.com](https://github.com) con tu cuenta (o créate una).
2. Arriba a la derecha, pulsa **+** → **New repository**.
3. En **Repository name**, escribe `minitab`.
4. Marca **Public**.
5. **No** marques *Add a README*, *.gitignore* ni *license*: ya vienen en esta carpeta.
6. Pulsa **Create repository**.

### 1.2 Subir los archivos

**Opción A: desde el navegador, sin instalar nada**

1. En la página del repositorio vacío, pulsa el enlace **uploading an existing file**.
2. Descomprime el zip y arrastra **el contenido** de la carpeta `minitab` (no la carpeta entera)
   a la ventana del navegador: `docs`, `tests`, `.github`, `package.json`, `README.md`,
   `LICENSE.md` y `.gitignore`.
   - En Mac, Finder oculta `.github` y `.gitignore`. Pulsa **Cmd + Mayús + .** para verlos
     antes de arrastrar.
   - En Windows, activa *Vista → Mostrar → Elementos ocultos*.
3. Abajo, pulsa **Commit changes**.

**Opción B: con git, si ya lo usas**

```bash
cd minitab
git init
git add .
git commit -m "Primera versión de minitab"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/minitab.git
git push -u origin main
```

### 1.3 Activar la web (GitHub Pages)

1. En el repositorio, pulsa **Settings** y, en la barra de la izquierda, **Pages**.
2. En *Build and deployment*, en **Source**, elige **Deploy from a branch**.
3. En **Branch**, elige `main` y la carpeta `/docs`. Pulsa **Save**.
4. En unos minutos (a veces hasta 10) la web estará en `https://TU-USUARIO.github.io/minitab/`.

### 1.4 Proteger tu rama `main`

Así cualquiera puede ver el código y proponer cambios, pero nadie más que tú puede tocar
`main`: ni subir cambios, ni fusionar pull requests, ni borrarla.

1. **Settings** → en la barra de la izquierda, **Rules** → **Rulesets**.
2. **New ruleset** → **New branch ruleset**.
3. **Ruleset name**: `proteger main`.
4. **Enforcement status**: **Active**.
5. **Bypass list** → **Add bypass** → elige **Repository admin** (eres tú) → **Add selected**.
6. **Target branches** → **Add target** → **Include default branch**.
7. En las reglas, deja marcadas **Restrict deletions** y **Block force pushes** (vienen
   marcadas) y marca también **Restrict updates**.
8. Pulsa **Create**.

Qué consigue cada parte:

- **Restrict updates**: solo quien está en la lista de bypass (tú) puede cambiar `main`. Eso
  incluye fusionar pull requests, así que los demás pueden proponer cambios, pero solo tú los
  aceptas.
- **Restrict deletions** y **Block force pushes**: nadie puede borrar `main` ni reescribir su
  historial.
- Opcional: marca **Require status checks to pass** y añade `pruebas`. Así no se podrá fusionar
  un cambio que rompa el sorteo (las pruebas se pasan solas en cada pull request).

### 1.5 Quién puede hacer qué

| Quién | Qué puede hacer |
|---|---|
| Tú | Todo. |
| La gente del club que añadas como colaboradora (**Settings → Collaborators → Add people**) | Crear ramas en tu repositorio y abrir pull requests. No puede tocar `main`. |
| Cualquier otra persona | Ver el código y usar la web. Para proponer cambios, hace un *fork* (una copia en su cuenta) y te abre un pull request. No puede crear ramas en tu repositorio. |

En un repositorio de una cuenta personal, los colaboradores siempre tienen permiso de escritura.
La regla de 1.4 es la que impide que lo usen en `main`.

---

## 2. Cómo se usa

### Antes del torneo

1. Abre la web. Si quieres probarla primero, en **Datos → Cargar un torneo de ejemplo**
   tienes 16 equipos y 6 jueces.
2. **Torneo**: nombre, aulas (una por línea) y rango de puntuaciones de orador. Aquí también
   decides qué ve el público: los puntos de orador de cada debate y las clasificaciones.
3. **Equipos**: añádelos uno a uno o pega una lista (`Equipo; Orador 1; Orador 2; Club`).
   Tienen que ser múltiplo de 4. Si no lo son, añade un equipo comodín: debate, pero no sale
   en las clasificaciones. Si un equipo ya no está (se va, no viene a la final...), desmarca
   **Disponible**: no entra en ningún sorteo, tampoco semifinales ni final, pero sigue en la
   clasificación.
4. **Jueces**: nombre y nivel de 0 a 5. Los de más nivel presiden y van a las salas con más
   puntos. Marca los trainees y los equipos que cada juez no puede juzgar.

### En cada ronda

1. **Equipos** y **Jueces**: desmarca **Disponible** a quien no esté.
2. **Rondas → Sortear la ronda N**. El sorteo hace power pairing y evita que nadie repita
   posición. Si las dos cosas no caben a la vez, el desplegable decide hasta dónde se puede
   tocar el power pairing:
   - *No mover a nadie*: power pairing estricto; si no hay más remedio, alguien repite.
   - *Solo intercambiar dos equipos seguidos en la clasificación* (por defecto).
   - *Dejar que uno se salte hasta a dos equipos*.

   Nunca sube nadie por delante de equipos con más puntos más allá de ese límite, y el
   borrador te dice a quién se ha movido.
3. Revisa el **borrador**. Arriba salen los avisos (alguien fuera de su grupo, conflictos de
   jueces...). Para cambiar algo a mano, **arrastra** (con el ratón o con el dedo):
   - Un juez a otra sala, para moverlo allí.
   - Un juez encima de otro, para intercambiarlos.
   - Un juez a la línea **Preside** de una sala, para que presida.
   - Un juez a **Jueces sin sala**, para quitarlo (y de ahí a una sala, para ponerlo).
   - Un equipo encima de otro, para intercambiarlos.

   Si arrastras cerca del borde de la ventana, la página se desplaza sola. **Esc** cancela.
   También funciona sin arrastrar: pulsa uno y luego el otro.
4. **Confirmar sorteo** y marca **Sorteo publicado**.
5. Proyecta la pantalla pública (**Abrir pantalla pública**, botón **Modo proyector**).
6. Cuando lleguen las papeletas, **Meter resultado** en cada sala. La sala sale en cuadrado,
   como la cámara: en cada banco, las puntuaciones de sus dos oradores y, si quieres, el puesto. Si dejas los puestos vacíos, salen solos de las sumas. Si
   puestos y sumas no cuadran, la web no te deja guardar.
7. Marca **Resultados publicados** si quieres que se vean. Si no los publicas, es una ronda
   silenciosa: cuentan para el sorteo, pero el público no los ve.
8. **Datos → Descargar copia**. Hazlo en cada ronda, por si acaso.

### Eliminatorias

En **Torneo → Eliminatorias** eliges qué pasa después de las rondas clasificatorias:

- **Final con los 4 primeros** (por defecto).
- **Semifinales con los 8 primeros, y final**. Las semis se cruzan como en Tabbycat: 1º, 4º, 5º
  y 8º en una sala; 2º, 3º, 6º y 7º en la otra. En cada semi apuntas qué dos equipos pasan, y
  la final la juegan esos cuatro.

Con todos los resultados metidos, **Rondas → Sortear las semifinales** (o **Sortear la final**).
Solo cuentan los **equipos disponibles**: si uno de los primeros no lo está (Disponible
desmarcado), entra el siguiente y el borrador te avisa. Si después de sortear desmarcas a alguien
del borrador, el borrador te avisa y no te deja confirmarlo hasta que vuelvas a sortear. Las
posiciones pueden salir por rotación (cada equipo a la que menos ha hecho, si se puede) o al azar.
Las eliminatorias no cuentan para las clasificaciones.

### Empates en la clasificación

La clasificación de equipos se ordena por:

1. puntos;
2. suma de puntos de orador;
3. número de primeros puestos;
4. número de segundos puestos.

Si aun así hay equipos empatados, en **Clasificación** aparece la pestaña **Desempate**, con un
número que indica cuántos empates quedan. Para cada empate te pregunta «¿Quién queda 5º?» y
pulsas el equipo que gana. Si hay más de dos empatados, vuelve a preguntar por el siguiente
puesto. Puedes **Elegir al azar** y **Deshacer**.

Si el empate decide quién pasa a la final o a las semis, sale arriba del todo, marcado, y Rondas
avisa antes de sortear con un botón **Ir a desempatar** que te lleva directo. Cuando lo
decides, ahí mismo te sale el botón para sortear. La decisión se guarda con el torneo y
también va a Drive. Si luego cambia algún resultado y el empate ya no es el mismo, deja de
valer y hay que volver a decidirlo.

---

## 3. Compartirlo con el club

- **Para usarlo**, basta con el enlace `https://TU-USUARIO.github.io/minitab/`. No hay que
  instalar nada y funciona en ordenador y en móvil.
- **Los datos se guardan en el navegador** de quien lleva el tab. Dos personas con el enlace
  no ven el mismo torneo, salvo que lo guardéis en **Google Drive** (sección 4). Sin Drive, para
  pasárselo a otra persona: **Datos → Descargar copia**, se lo mandas por privado y ella lo
  abre con **Datos → Abrir una copia**.
- **Nunca subas la copia al repositorio**: lleva todos los resultados, también los ocultos. Si
  usas git, el `.gitignore` ya evita subir por error los archivos `minitab-*.json`. Desde el
  navegador no hay esa protección: mira bien qué arrastras.
- **Para que los participantes lo vean en el móvil**:
  1. Pulsa **Datos → Descargar publico.json**. Ese archivo solo lleva lo que has marcado como
     público.
  2. En GitHub, entra en la carpeta `docs` → **Add file → Upload files** → sube `publico.json`
     (sustituye al anterior) → **Commit changes**.
  3. En un par de minutos se verá en `https://TU-USUARIO.github.io/minitab/publico.html`.

  Ese enlace sí es el mismo para todo el mundo. Como `main` está protegida, esto lo haces tú;
  si lo lleva otra persona del club, que te pase el `publico.json`.

---

## 4. Guardar el torneo en Google Drive (opcional)

Sirve para que varias personas del club trabajéis sobre el mismo torneo, cada una desde su
ordenador o móvil.

### Cómo funciona

- **Cada persona entra con su propia cuenta de Google**, no hay una cuenta del club. La web es
  pública, pero solo puede abrir los archivos que cada persona crea o elige con ella. Quien
  no tenga acceso a tu carpeta no ve nada.
- El torneo es un archivo `.json` en una carpeta de Drive. La compartes con el resto de
  adjudicadores como cualquier carpeta.
- **Los cambios se guardan solos.** Tardan un segundo en subirse, y a los demás les llegan en
  unos 15 segundos o al volver a la pestaña.
- **Si dos personas cambian cosas distintas a la vez, se juntan.** Por ejemplo, una mete el
  resultado del Aula 1 y otra el del Aula 2. Solo si las dos cambian lo mismo, la web pregunta
  con qué versión quedarse. Nunca se pisa nada sin avisar.
- Los borradores de sorteo no se suben. Se sube al pulsar **Confirmar**.
- El inicio de sesión de Google dura una hora. Si caduca, la web avisa y guarda los cambios en
  el navegador hasta que pulsas **Conectar**.

### Configurarlo (una sola vez, lo hace quien mantiene el repositorio)

Hace falta un proyecto gratuito de Google Cloud. Son unos 10 minutos.

1. Entra en <https://console.cloud.google.com> con tu cuenta. Arriba, en el selector de
   proyectos, pulsa **Proyecto nuevo**, ponle un nombre (por ejemplo `minitab`) y **Crear**.
2. **Activa las dos APIs.** Ve a **APIs y servicios → Biblioteca**. Busca **Google Drive API**
   y pulsa **Habilitar**. Haz lo mismo con **Google Picker API**.
3. **Pantalla de permisos.** Ve a **Google Auth Platform** (o **APIs y servicios → Pantalla de
   consentimiento de OAuth**) y pulsa **Empezar**:
   - **Información de la aplicación**: nombre `minitab` y tu correo.
   - **Audiencia**: **Externos**.
   - **Información de contacto**: tu correo.
   - Acepta y **Crear**.
4. **Usuarios de prueba.** En **Audiencia**, deja la app en **Prueba**. En **Usuarios de
   prueba**, añade el Gmail de cada adjudicador que vaya a usarlo, el tuyo incluido. Caben
   hasta 100.
   - Así no hace falta que Google revise la app.
   - Al conectar verán un aviso de «Google no ha verificado esta aplicación». Es normal: hay
     que pulsar **Continuar**.
   - En modo Prueba, Google pide volver a dar permiso cada 7 días.
5. **Permiso que pide.** En **Acceso a datos → Añadir o quitar permisos**, añade
   `https://www.googleapis.com/auth/drive.file` («ver, editar, crear y eliminar solo los
   archivos de Drive que uses con esta aplicación») y **Guarda**. Es el permiso más pequeño:
   la web no puede ver el resto de tu Drive.
6. **ID de cliente.** En **Clientes → Crear cliente**:
   - Tipo **Aplicación web**, nombre `minitab web`.
   - En **Orígenes autorizados de JavaScript**, añade `https://TU-USUARIO.github.io`, sin
     `/minitab` ni barra final. Si lo pruebas en tu ordenador, añade también
     `http://localhost:8000`.
   - **Crear**. Copia el **ID de cliente**, que termina en `.apps.googleusercontent.com`.
7. **Clave de API.** En **APIs y servicios → Credenciales → Crear credenciales → Clave de
   API**. Copia la clave, que empieza por `AIza`. Luego edítala para restringirla:
   - **Restricciones de aplicaciones → Sitios web**: añade `https://TU-USUARIO.github.io/*`
     y `https://docs.google.com/*`. La segunda la necesita el selector de archivos de Google.
   - **Restricciones de API → Restringir clave**: marca **Google Drive API** y **Google
     Picker API**.
   - **Guardar**.
8. **Número del proyecto.** En **IAM y administración → Configuración**, copia el **Número
   del proyecto**. Son solo cifras.
9. Abre `docs/js/app/config-drive.js` en tu copia del repositorio y rellena los tres datos:

   ```js
   export const CONFIG_DRIVE = {
     clientId: "1234567890-abc...apps.googleusercontent.com",
     apiKey: "AIza...",
     appId: "1234567890",
   };
   ```

   Haz Commit y Push. En un par de minutos aparece el apartado **Google Drive** en **Datos**.

Estos tres datos **no son secretos**: van dentro de cualquier web que use Google y se pueden
subir a un repositorio público. Lo que protege el torneo es que cada persona entra con su
cuenta y que la clave solo funciona desde tu web.

### Usarlo con el resto de adjudicadores

1. Tú, con el torneo abierto: **Datos → Google Drive → Crear en mi Drive (carpeta nueva)**.
   Entras con tu cuenta de Google y se crea en tu Drive una carpeta con el archivo del torneo
   dentro. Si ya tienes una carpeta compartida, usa **Guardar en una carpeta que ya tengo**.
2. Pulsa **Abrir la carpeta en Drive** → **Compartir** → añade a los adjudicadores como
   **Editor**. Si alguien solo debe mirar, añádelo como **Lector**.
3. Cada adjudicador entra en la web, va a **Datos → Abrir un torneo de Drive**, entra con su
   cuenta y elige el archivo. Lo encuentra en **Compartidos conmigo**.
4. A partir de ahí la web recuerda el archivo. Al volver a entrar solo hay que pulsar
   **Conectar**. Arriba a la derecha se ve si está todo guardado.

**Cargar ejemplo**, **Torneo nuevo** y **Abrir una copia** desconectan la web del archivo de
Drive. El archivo de Drive no se borra ni se cambia.

---

## 5. Cambiar el aspecto

Todo el estilo está en [`docs/css/estilo.css`](docs/css/estilo.css). Al principio están las
variables (colores de gobierno y oposición, fondo, letras, tamaños), y cada bloque lleva un
comentario con lo que pinta. Los colores son los de DebatUPV (verde #0B4D43 de su Instagram, con
el melocotón #FDCE96 para resaltar). Los bancos de gobierno y oposición van sin color.

- **Desde GitHub**: abre el archivo, pulsa el lápiz, cambia y **Commit changes**.
- **Para probarlo en tu ordenador antes de subirlo**: no basta con abrir `index.html` con doble
  clic, porque el navegador bloquea los módulos de JavaScript desde archivos sueltos. Levanta un
  servidor pequeño en la carpeta del proyecto:

  ```bash
  python3 -m http.server --directory docs 8000
  ```

  y abre `http://localhost:8000`.

---

## 6. Cómo funciona por dentro

```
docs/                       la web (lo que publica GitHub Pages)
  index.html                panel de administración
  publico.html              pantalla pública
  publico.json              lo que ve la pantalla pública en internet
  css/estilo.css            todo el estilo
  js/motor/                 el motor, sin pantalla: se puede probar solo
    modelo.js               datos del torneo (mismo JSON que la versión en Python)
    sorteo.js               power pairing, rotación de posiciones y final
    jueces.js               reparto de jueces
    hungaro.js              algoritmo húngaro (el reparto óptimo)
    resultados.js           validación de papeletas
    clasificacion.js        clasificaciones (siempre calculadas, nunca guardadas)
    publico.js              qué se publica y qué no
  js/app/                   el panel (pantalla)
    arrastrar.js            arrastrar y soltar jueces y equipos (ratón y táctil)
  js/publico-pagina.js      la pantalla pública
tests/motor.test.js         pruebas sobre cientos de torneos aleatorios
```

- **Sorteo**: basado en el de Tabbycat para BP. Hay una matriz de costes con los equipos en las
  filas y los asientos (sala × posición) en las columnas. Se ordena la clasificación y se corta
  en salas de 4: cada equipo cabe en las salas que le tocan por puesto (los empatados pueden ir
  en cualquiera de su tramo). Una posición cuesta más cuanto más la ha repetido (entropía de
  Rényi, exponente 4) y el algoritmo húngaro elige el reparto más barato. Lo de *que nadie repita
  posición* es nuestro: puede mover a un equipo de sala, pero como mucho saltándose al número de
  equipos que elijas, y solo si no hay otra forma.
- **Jueces**: el reparto por consenso de Tabbycat. Las salas con más puntos se llevan a los
  mejores jueces, se evitan los conflictos y se penaliza que un juez vuelva a ver a un equipo.
- **Visibilidad**: las clasificaciones no se guardan, se calculan a partir de los resultados.
  El público solo ve el cálculo hecho con las rondas publicadas.

Para pasar las pruebas (hace falta [Node.js](https://nodejs.org) 20 o superior):

```bash
npm test
```

### Proponer cambios (para colaboradores)

1. Crea una rama: `git checkout -b mi-cambio`. Desde la web de GitHub, al guardar un archivo
   elige *Create a new branch*.
2. Sube la rama y abre un **pull request** hacia `main`.
3. Las pruebas se pasan solas. El dueño del repositorio lo revisa y lo fusiona.

---

## Licencia

Los algoritmos de sorteo BP y de reparto de jueces están adaptados de
[Tabbycat](https://github.com/TabbycatDebate/tabbycat), que se distribuye con licencia
**GNU AGPL-3.0**. Por eso minitab usa la misma licencia: ver [LICENSE.md](LICENSE.md).
