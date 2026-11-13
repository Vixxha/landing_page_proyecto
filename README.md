# Navidad en familia · Landing de inscripción

Repositorio independiente para la inscripción de familias. El dashboard se mantiene en otro repositorio y ambos consultan el mismo proyecto de Supabase.

## Publicar en Netlify

Importar este repositorio como un proyecto nuevo, rama `main`:

| Campo | Valor |
| --- | --- |
| Base directory | Dejar vacío (raíz del repositorio) |
| Build command | `node scripts/verify-site.mjs` |
| Publish directory | `site` |

La configuración está en `netlify.toml`. El sitio compilado se encuentra en `site/` y las fuentes Next.js/React en `source/`. El comando verifica la integridad del sitio antes de publicarlo; no necesita instalar dependencias. Solo se publica `site/`, sin archivos SQL ni fuentes.

## Guardado

Los envíos se guardan en Supabase mediante `familias_dashboard_inscribir`. El formulario completo queda en `familias_web_submissions` y los niños e inscripciones se incorporan a `navidad_children` y `navidad_registrations`, que consulta el dashboard. Aparecen en la campaña **2026**, inicialmente en **Sin asignar**.

El modo de prueba con guardado está activado: se admite **12345678-1** para el adulto y sus hijos; los registros se marcan **[PRUEBA]**. Los reintentos de la misma solicitud no duplican registros. La aplicación contiene únicamente una clave publicable, sin claves administrativas.

## Desarrollo

Desde `source/`, instalar las dependencias y ejecutar `npm run dev`. Para verificar, ejecutar `npm test`, `npm run typecheck` y `npm run build`. La exportación de Next.js genera `source/out/`; también se incluye un compilador estático de la misma página React en `source/scripts/build-static.mjs`.

Después de cambiar las fuentes, reconstruir, copiar `source/out/` a `site/` y actualizar `site-manifest.json`. No modificar archivos compilados sin actualizar sus hashes.

La publicación en Netlify debe confirmarse mediante un despliegue publicado y su URL final. Tener el repositorio en GitHub no demuestra que ya esté alojado.
