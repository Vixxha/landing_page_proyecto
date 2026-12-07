# Navidad en familia · San Joaquín

Landing pública para inscribir a un apoderado y hasta seis niños o niñas en la campaña de Navidad 2026. Las fuentes están en esta carpeta y la versión estática se genera en `out/`.

## Inscripción

- El primer paso permite escribir el RUT del apoderado, escanear el QR/PDF417 de su cédula con la cámara o elegir una foto del reverso. La lectura ocurre en el navegador. Solo se envía el RUT reconocido junto con los datos de la inscripción.
- Con la migración 003 aplicada, cada niño tiene su propio RUT o RUN, IPE o documento provisorio. El territorio corresponde al catálogo municipal del dashboard.
- Si el apoderado o un niño ya figura en otro territorio de la misma campaña, el formulario pide una justificación. El registro se guarda como `OBSERVADO` y queda disponible en la bandeja del dashboard, fuera del conteo regular. En un mismo territorio, un apoderado puede inscribir a distintos niños.
- Las solicitudes se guardan en una sola transacción. Un reintento idéntico conserva el comprobante. La landing publica solo la recepción de solicitudes y devuelve únicamente su comprobante.
- El flujo nuevo valida el dígito verificador y no admite el RUT ficticio del modo de prueba anterior.

## Activación y publicación

1. En el proyecto Supabase `Municipalidad-jugetes`, aplicar primero las migraciones 003 a 006 del dashboard. La landing usa sus territorios, observaciones y permisos. Verificar que la campaña 2026 exista.
2. Si el proyecto ya recibe datos de esta landing, conservar los esquemas anteriores de la landing 001 y 002. Aplicar `supabase/003_guardian_observations.sql` después de verificar esas dependencias. La migración conserva las solicitudes anteriores y reemplaza el guardado público con las reglas compartidas con el dashboard. Los registros de sectores antiguos requieren conciliación territorial antes de participar en una comparación de territorios.
3. Ejecutar `supabase/verify-guardian-observations.sql` en una base de desarrollo. Sus cambios se revierten.
4. Publicar `out/`. Mientras Supabase conserve la entrada anterior, la landing sigue usando sus sectores y recibe inscripciones con RUT. El escáner del apoderado funciona con ambas versiones. Cuando Supabase informa que la migración 003 está disponible, la landing usa los siete territorios, RUT/IPE/documento provisorio y justificación para duplicados entre territorios.

## Desarrollo local

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run typecheck
npm.cmd run build:static
npm.cmd run preview:static
```

Abrir `http://127.0.0.1:3000/#inscripcion`. La cámara del navegador necesita un origen seguro en producción. El selector de fotos y el ingreso manual también están disponibles.
