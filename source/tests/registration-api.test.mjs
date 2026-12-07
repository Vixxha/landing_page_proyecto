import test from 'node:test';
import assert from 'node:assert/strict';
import {detectRegistrationVersion,RegistrationJustificationRequired,saveRegistration} from '../lib/registration-api.mjs';
const receipt='bda4d663-0879-4ebf-af02-f9f218c81770';
test('family is posted to the dashboard RPC and uses only the saved receipt',async()=>{
 const payload={solicitud_id:receipt,campana:'2026',adulto:{rut:'12345678-5',sector:'territorio-1'},hijos:[{tipo_documento:'PROVISORIO',documento:'QA-01'}],justificacion:''};
 let calls=0;
 const result=await saveRegistration(payload,async(url,options)=>{
  calls++;assert.ok(url.endsWith('/rpc/familias_dashboard_inscribir_v2'));
  assert.equal(options.method,'POST');assert.deepEqual(JSON.parse(options.body),{p_solicitud:payload});
  assert.ok(options.headers.apikey.startsWith('sb_publishable_'));
  return {ok:true,json:async()=>receipt};
 });
 assert.equal(calls,1);assert.equal(result,receipt);
});
test('the duplicate response asks for a justification without returning a receipt',async()=>{
 await assert.rejects(saveRegistration({},async()=>({ok:false,json:async()=>({
  code:'P0001',details:'FAMILIAS_JUSTIFICATION_REQUIRED',
 })})),RegistrationJustificationRequired);
});
test('network failures and validation errors never produce a success receipt',async()=>{
 await assert.rejects(saveRegistration({},async()=>{throw new Error('Sin conexión');}),/Sin conexión/);
 await assert.rejects(saveRegistration({},async()=>({ok:false,json:async()=>({code:'P0001',message:'Sector no válido'})})),/Sector no válido/);
 await assert.rejects(saveRegistration({},async()=>({ok:true,json:async()=>null})),/comprobante válido/);
});
test('version discovery uses the former form only when Supabase reports the version RPC is missing', async () => {
 const fetchVersion = (status, payload) => async url => {
  assert.ok(url.endsWith('/rpc/familias_intake_version'));
  return { ok: status === 200, status, json: async () => payload };
 };
 assert.equal(await detectRegistrationVersion(fetchVersion(200, 2)), 2);
 assert.equal(await detectRegistrationVersion(fetchVersion(404, { code: 'PGRST202' })), 1);
 await assert.rejects(detectRegistrationVersion(fetchVersion(503, {})), /conectar/);
});
test('the existing intake remains available before the database migration', async () => {
 const payload = { hijo: { rut: '8765432-6' } };
 const result = await saveRegistration(payload, async (url, options) => {
  assert.ok(url.endsWith('/rpc/familias_dashboard_inscribir'));
  assert.deepEqual(JSON.parse(options.body), { p_solicitud: payload });
  return { ok: true, json: async () => receipt };
 }, 1);
 assert.equal(result, receipt);
});
