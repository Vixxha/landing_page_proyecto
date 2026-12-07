const rpc = 'https://ovnvoodmxuygkxgczeka.supabase.co/rest/v1/rpc';
const key = 'sb_publishable_vIZSqnv2VSJic_WRpdXYKg_-vu38qH7';
export class RegistrationJustificationRequired extends Error {}

export async function detectRegistrationVersion(fetcher = globalThis.fetch) {
 const response = await fetcher(`${rpc}/familias_intake_version`, {
  headers: { apikey: key }, signal: AbortSignal.timeout(8000),
 });
 const data = await response.json();
 if (response.ok && data === 2) return 2;
 if (response.status === 404 && data?.code === 'PGRST202') return 1;
 throw new Error('No pudimos conectar con el registro municipal.');
}

export async function saveRegistration(payload, fetcher = globalThis.fetch, version = 2) {
 const endpoint = version === 1 ? 'familias_dashboard_inscribir' : 'familias_dashboard_inscribir_v2';
 const response = await fetcher(`${rpc}/${endpoint}`, {
  method:'POST',headers:{'Content-Type':'application/json',apikey:key},
  body:JSON.stringify({p_solicitud:payload}),signal:AbortSignal.timeout(25000),
 });
 const data = await response.json();
 if (!response.ok) {
  if (data?.details === 'FAMILIAS_JUSTIFICATION_REQUIRED') {
   throw new RegistrationJustificationRequired('Esta solicitud requiere revisión. Indica por qué estás inscribiendo a tu familia en este territorio.');
  }
  if (data?.code === 'PGRST202') throw new Error('El guardado todavía no está habilitado. Contacta a la municipalidad antes de volver a enviar.');
  throw new Error(data?.code === 'P0001' ? data.message : 'No pudimos guardar la inscripción. Inténtalo nuevamente en unos minutos.');
 }
 if(typeof data!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(data)) {
  throw new Error('No recibimos un comprobante válido. Consulta en el dashboard antes de volver a enviar.');
 }
 return data;
}
