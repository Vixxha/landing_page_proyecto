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

La landing permite escanear el QR/PDF417 del reverso de la cédula del apoderado con la cámara o leerlo desde una foto. La imagen se procesa en el navegador. La solicitud guarda el RUT leído y los datos del formulario en Supabase, en la campaña **2026**.

Mientras la base use `familias_dashboard_inscribir`, el formulario ofrece los sectores y el registro por RUT de esa versión. La migración [003](source/supabase/003_guardian_observations.sql) habilita los siete territorios, RUT/IPE/documento provisorio y la justificación de duplicados entre territorios. Los registros observados quedan en la bandeja del dashboard. Los requisitos de la migración están en la [documentación de las fuentes](source/README.md).

## Desarrollo

Desde `source/`, instalar las dependencias con `npm ci` y ejecutar `npm run dev`. Para verificar, ejecutar `npm test`, `npm run typecheck` y `npm run build:static`. La salida estática se genera en `source/out/`.

Después de cambiar las fuentes, reconstruir, copiar `source/out/` a `site/` y actualizar `site-manifest.json`. No modificar archivos compilados sin actualizar sus hashes.

La publicación en Netlify debe confirmarse mediante un despliegue publicado y su URL final. Tener el repositorio en GitHub no demuestra que ya esté alojado.
