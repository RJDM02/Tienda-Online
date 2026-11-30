# Frontend de Videojuegos Habana

React con Vite. La compilación sigue generando `build/`, compatible con
`backend/scripts/deploy_update.sh` y con el alojamiento estático de Nginx.

## Instalación y comprobaciones

Node 20.19+ (rama 20) o Node 22.13+; el VPS usa 20.20.2.

Vite está fijado exactamente en **8.3.8**. En el VPS, QEMU no expone SSSE3 ni
SSE4.1; el analizador de imports incluido en Vite 8.4.0 falla allí con
`Wasm SIMD unsupported`. No actualizar esa versión sin validar primero la
compatibilidad y la auditoría de dependencias.

En un equipo x86-64, `npm run test:build-no-simd` compila con SSE4.1 y SSSE3
deshabilitados en V8 para reproducir esta limitación. Con 8.4.0 reproduce el
error; con 8.3.8 la compilación completa pasa. Esta comprobación no sustituye
la validación del candidato en el VPS y no modifica la configuración de su CPU.

```bash
npm ci
npm test -- --runInBand
npm run lint
npm run build
npm audit
```

Para comprobar el bundle en un navegador, después de compilar:

```bash
npx playwright install chromium
npm run test:browser
```

Si ya está instalado Google Chrome, se puede usar `PW_BROWSER_CHANNEL=chrome`
en lugar de descargar Chromium. Las pruebas de navegador simulan las respuestas
del API y bloquean las solicitudes externas: no crean ventas en producción.
Comprueban carga de rutas y permisos de navegación; las reglas de negocio se
validan con las suites de frontend y backend.

`npm start` abre el servidor de desarrollo en http://localhost:3000.
`npm run preview` sirve la compilación para revisarla localmente.
Estos servidores se enlazan a la interfaz local y no sustituyen Nginx.

`npm run build` ejecuta primero ESLint con `--max-warnings=0`: cualquier error o
advertencia detiene la publicación antes de compilar. Las pantallas se cargan
mediante `React.lazy`; las rutas protegidas conservan sus controles de acceso.
El grupo `framework` permite compartir React y el router entre las pantallas.

La optimización redujo el JavaScript necesario para abrir el inicio de 3,50 MB a
aproximadamente 603 KB (suma de los módulos requeridos por esa pantalla; no incluye
imágenes ni CSS). Las pruebas de navegador comprueban también navegación entre
pantallas, ausencia de descargas administrativas en el inicio y consultas sin
bucles después de actualizar el estado.

## Configuración de despliegue

Se conservan los archivos `.env`, `.env.production` y sus variantes locales.
Vite expone al navegador únicamente estas dos variables públicas existentes:

- `REACT_APP_API_BASE_URL`: origen del backend, sin `/api` al final.
- `REACT_APP_BUILD_ID`: identificador opcional de la publicación.

No colocar secretos en esas variables. Las opciones anteriores de CRA, como
`DISABLE_ESLINT_PLUGIN`, no se utilizan. ESLint se ejecuta con `npm run lint`.
El HTML de entrada está en `index.html`; `public/` contiene archivos estáticos.
Los componentes JSX usan extensión `.jsx`; se mantienen las importaciones sin extensión.

## Pruebas y dependencias

Jest y Babel tienen configuración independiente de Vite. Se conservan las pruebas
de sesiones, permisos, inventario, pedidos y devoluciones. Hay comprobaciones
adicionales para las imágenes de perfil y la lectura del Excel exportado.

SheetJS se instala desde su distribución oficial fijada en `package-lock.json`.
Los cambios de dependencias se revisan y prueban antes de publicar; no usar
`npm audit fix --force` como parte del despliegue.

Los `overrides` de `glob` y `minimatch` corrigen dependencias transitivas de Jest
y de su instrumentación de cobertura. Mantenerlos hasta que esas herramientas
adopten versiones corregidas; al cambiarlos, ejecutar también
`npm test -- --runInBand --coverage --coverageReporters=text-summary`.
La cobertura informada corresponde a los módulos ejercitados por las pruebas,
no a todas las pantallas de la aplicación.

El script de despliegue conserva `npm ci`, `npm run build` y `build/index.html`.
Antes de publicar, ejecutar también las pruebas del backend con su configuración
de base de datos de pruebas. Esta migración no requiere migraciones de Django.
