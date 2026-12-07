'use client';
import { useEffect, useState, useRef } from 'react';
import HolidayScene from './holiday-scene';
import { CardScanner } from './card-scanner';
import { ArrowRight, ArrowLeft, Gift, Heart, Check, Plus, Trash2, ShieldCheck, Users, ChevronDown, Download, TreePine, MapPin } from 'lucide-react';
import { normalizeRut, normalizePhone, validBirth, validRut, normalizeDocument, validDocument } from '../lib/validation.mjs';
import { CAMPAIGN, LEGACY_SECTORS, SECTORS } from '../lib/registration-mode.mjs';
import { detectRegistrationVersion, RegistrationJustificationRequired, saveRegistration } from '../lib/registration-api.mjs';

type Child = { nombre: string; tipo_documento: string; documento: string; nacimiento: string; sexo: string; origen: string; institucion: string };
const emptyChild = (): Child => ({ nombre:'', tipo_documento:'RUT', documento:'', nacimiento:'', sexo:'', origen:'', institucion:'' });
const initialAdult = { nombre:'', rut:'', telefono:'', direccion:'', sector:'' };
export default function Home() {
 const [step,setStep]=useState(0), [adult,setAdult]=useState(initialAdult), [children,setChildren]=useState<Child[]>([emptyChild()]);
 const [consent,setConsent]=useState(false),[isAdult,setIsAdult]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState('');
 const [justification,setJustification]=useState(''), [needsJustification,setNeedsJustification]=useState(false);
 const [intakeVersion, setIntakeVersion] = useState<1 | 2 | null>(null);
 const [intakeUnavailable, setIntakeUnavailable] = useState(false);
 const [intakeAttempt, setIntakeAttempt] = useState(0);
 const formRef=useRef<HTMLFormElement>(null), headingRef=useRef<HTMLHeadingElement>(null), justificationRef=useRef<HTMLTextAreaElement>(null);
 const requestRef=useRef({id:'',signature:''});
 const sectors = intakeVersion === 1 ? LEGACY_SECTORS : SECTORS;
 const territoryLabel = intakeVersion === 1 ? 'sector' : 'territorio';
 const sectorName=sectors.find(s=>s.id===adult.sector)?.name??adult.sector;

 useEffect(() => {
  let active = true;
  void detectRegistrationVersion().then(version => {
   if (active) setIntakeVersion(version);
  }).catch(() => {
   if (active) setIntakeUnavailable(true);
  });
  return () => { active = false; };
 }, [intakeAttempt]);
 function go(n:number) {
  setError('');setStep(n);
  if (n < 2) { setJustification(''); setNeedsJustification(false); }
  setTimeout(()=>{headingRef.current?.focus();document.getElementById('inscripcion')?.scrollIntoView({behavior:'smooth',block:'start'});},30);
 }
 function validate() {
  if(!formRef.current?.reportValidity())return false;
  if(step===0) { if(!validRut(adult.rut)){setError('Revisa el RUT del apoderado, incluido su dígito verificador.');return false;} if(!/^\+56\d{9}$/.test(normalizePhone(adult.telefono))){setError('Ingresa un teléfono chileno de 9 dígitos, por ejemplo 9 1234 5678.');return false;} }
  if (step === 1) {
   const documents = new Set<string>();
   for (const [index, child] of children.entries()) {
    if (!validDocument(child.tipo_documento, child.documento)) {
     setError(`Revisa el documento del hijo o hija ${index + 1}.`); return false;
    }
    const number = normalizeDocument(child.tipo_documento, child.documento);
    const identity = `${child.tipo_documento}:${number}`;
    if (documents.has(identity) || (child.tipo_documento === 'RUT' && number === normalizeRut(adult.rut))) {
     setError('Ingresa el documento propio de cada hijo o hija.'); return false;
    }
    documents.add(identity);
    if (!validBirth(child.nacimiento) || child.nacimiento < `${Number(CAMPAIGN)-15}-01-01`) {
     setError('Para Navidad 2026, la fecha de nacimiento debe ser desde el 1 de enero de 2011 hasta hoy.'); return false;
    }
   }
  }
  return true;
 }
 function updateChild(i:number,key:keyof Child,value:string) { setChildren(children.map((c,j)=>j===i?{...c,[key]:value}:c)); }
 async function submit(e:React.FormEvent) {
  e.preventDefault();if(busy || !intakeVersion)return;if(!validate())return;
  if(step<2){go(step+1);return;}if(!consent||!isAdult){setError('Confirma tu mayoría de edad y la autorización de datos.');return;}
  setBusy(true);setError('');
  try {
   const registeredChildren = children.map(({ documento, tipo_documento, ...child }) =>
    intakeVersion === 1
     ? { ...child, rut: normalizeRut(documento) }
     : { ...child, tipo_documento, documento: normalizeDocument(tipo_documento, documento) },
   );
   const payload={campana:CAMPAIGN,adulto:{nombre:adult.nombre,direccion:adult.direccion,sector:adult.sector,rut:normalizeRut(adult.rut),telefono:normalizePhone(adult.telefono)},hijos:registeredChildren,consentimiento:consent,mayor_edad:isAdult,justificacion:justification.trim()};
   const signature=JSON.stringify(payload);
   if(requestRef.current.signature!==signature)requestRef.current={id:crypto.randomUUID(),signature};
   const savedReceipt=await saveRegistration({...payload,solicitud_id:requestRef.current.id}, undefined, intakeVersion);
   setReceipt(savedReceipt);setTimeout(()=>headingRef.current?.focus(),30);
  } catch(err) {
   if (err instanceof RegistrationJustificationRequired) {
    setNeedsJustification(true);
    requestAnimationFrame(() => justificationRef.current?.focus());
   }
   setError(err instanceof Error && err.name!=='TimeoutError' && err.name!=='TypeError'?err.message:'No pudimos confirmar el envío. Revisa tu conexión; si ya enviaste, consulta en la municipalidad antes de repetirlo.');
  }finally {setBusy(false);}
 }
 function download() { const text=`COMPROBANTE DE INSCRIPCIÓN\nNavidad en familia · San Joaquín\n\nNúmero: ${receipt}\nFecha: ${new Date().toLocaleString('es-CL')}\nAdulto responsable: ${adult.nombre}\nHijos inscritos: ${children.map(c=>c.nombre).join(', ')}\nCampaña: ${CAMPAIGN}\nTerritorio: ${sectorName}\n\nLa recepción de los datos no confirma la asignación ni la entrega de un regalo. Conserva este comprobante.\n`;const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`inscripcion-${receipt}.txt`;a.click();URL.revokeObjectURL(url); }
 return <>
  <div className="topbar"><span>Un encuentro para compartir, una Navidad para recordar.</span><span className="topbar-right"><Heart size={13}/> Hecho para nuestras familias</span></div>
  <header className="header wrap"><a className="brand" href="#inicio" aria-label="Navidad en familia, inicio"><span className="brand-symbol"><TreePine size={28} strokeWidth={1.5}/></span><span>Navidad <em>en familia</em><small>SAN JOAQUÍN · INSCRIPCIÓN MUNICIPAL</small></span></a><nav aria-label="Navegación principal"><a href="#como-funciona">Cómo inscribirse</a><a href="#preguntas">Preguntas frecuentes</a><a className="nav-cta" href="#inscripcion">Inscribir a mi familia <ArrowRight size={16}/></a></nav></header>
  <main id="inicio">
   <section className="hero wrap"><div className="hero-copy"><span className="hero-tag"><span/> PROGRAMA MUNICIPAL DE NAVIDAD</span><h1>Una Navidad<br/>para <em>compartir.</em></h1><p>La ilusión de los más pequeños nos reúne.<br className="desktop"/> Inscribe a tus hijos e hijas y demos juntos<br className="desktop"/> el primer paso hacia una Navidad en familia.</p><div className="hero-actions"><a className="button" href="#inscripcion">Inscribir a mi familia <ArrowRight size={19}/></a><a className="hero-secondary" href="#como-funciona">¿Cómo funciona? <span>↗</span></a></div><div className="hero-note"><ShieldCheck size={17}/><span>Gratuito</span><i/><span>Sin crear una cuenta</span></div><div className="hero-signature"><span className="signature-line"/><span>La magia empieza en comunidad.</span></div></div><div className="hero-visual"><HolidayScene/></div></section>
   <div className="facts wrap"><div><Users/><span>Para niños y niñas<strong>De 0 a 15 años</strong></span></div><div><MapPin/><span>Cerca de tu comunidad<strong>{intakeVersion === 2 ? '7 territorios de San Joaquín' : 'San Joaquín'}</strong></span></div><div><Heart/><span>Un adulto, una inscripción<strong>Todos tus hijos en un formulario</strong></span></div></div>
   <section id="como-funciona" className="how wrap"><div><span className="eyebrow">ASÍ DE SIMPLE</span><h2>Unos minutos para<br/>sumar ilusión.</h2></div><ol><li><span>01</span><h3>Cuéntanos de ti</h3><p>Ingresa tus datos como adulto responsable y tu territorio.</p></li><li><span>02</span><h3>Agrega a tus hijos</h3><p>Completa los datos de cada niño o niña que quieras inscribir.</p></li><li><span>03</span><h3>Revisa y envía</h3><p>Confirma la información y guarda tu comprobante de inscripción.</p></li></ol></section>
   <section id="inscripcion" className="registration"><div className="wrap register-grid"><aside className="register-intro"><span className="eyebrow">UN PASO MÁS CERCA DE LA MAGIA</span><h2>Empecemos<br/>por tu <em>familia.</em></h2><p>Un solo formulario para ti y tus hijos.<br/>Te acompañamos paso a paso.</p><div className="checklist"><h3>Lo que necesitas tener a mano</h3><p><Check size={16}/> Tu RUT y un documento de cada hijo o hija.</p><p><Check size={16}/> Sus fechas de nacimiento.</p><p><Check size={16}/> Tu dirección y teléfono de contacto.</p></div><div className="privacy-note"><ShieldCheck size={21}/><p>Tu información se utiliza para gestionar la inscripción y no se muestra públicamente.</p></div><div className="family-note"><Gift size={32} strokeWidth={1.2}/><span>Un formulario.<br/><strong>Toda tu familia.</strong></span><span className="family-star" aria-hidden="true">✳</span></div></aside>
    <div className="form-card">{receipt?<div className="success"><span className="success-icon"><Check size={32}/></span><span className="eyebrow">INFORMACIÓN RECIBIDA</span><h2 tabIndex={-1} ref={headingRef}>¡Gracias por inscribir<br/>a tu familia!</h2><p>Recibimos los datos de {children.length===1?'tu hijo o hija':`tus ${children.length} hijos`}. Guarda este comprobante para futuras consultas con la municipalidad.</p><div className="receipt"><small>NÚMERO DE COMPROBANTE</small><strong>{receipt}</strong></div><button className="button" onClick={download}><Download size={18}/> Descargar comprobante</button><p className="fine-print">La inscripción no confirma la asignación ni la entrega de un regalo. La municipalidad revisará la información recibida.</p><button className="text-button" onClick={()=>{setAdult(initialAdult);setChildren([emptyChild()]);setConsent(false);setIsAdult(false);setReceipt('');requestRef.current={id:'',signature:''};go(0);}}>Iniciar otra inscripción <ArrowRight size={16}/></button></div>:<>
     <ol className="steps" aria-label="Progreso de la inscripción">{['Adulto responsable','Hijos e hijas','Confirmación'].map((label,i)=><li key={label} className={i===step?'active':i<step?'done':''} aria-current={i===step?'step':undefined}><span>{i<step?<Check size={14}/>:i+1}</span><small>{label}</small></li>)}</ol>
     <form ref={formRef} onSubmit={submit}><div className="form-heading"><span className="eyebrow">PASO {step+1} DE 3</span><h3 tabIndex={-1} ref={headingRef}>{['Primero, tus datos.','Ahora, los más pequeños.','Todo listo para enviar.'][step]}</h3><p>{['Tú serás el contacto para esta inscripción.','Agrega de 1 a 6 hijos o hijas de 0 a 15 años.','Revisa los datos de tu familia antes de confirmar.'][step]}</p></div>
     <fieldset disabled={busy} className="form-fields">
     {step===0&&<><label>Nombre completo <b>*</b><input required autoComplete="name" minLength={3} maxLength={160} value={adult.nombre} placeholder="Nombres y apellidos" onChange={e=>setAdult({...adult,nombre:e.target.value})}/></label><div className="field-row"><label>RUT del apoderado <b>*</b><input required maxLength={12} value={adult.rut} placeholder="12.345.678-5" onBlur={()=>setAdult({...adult,rut:normalizeRut(adult.rut)})} onChange={e=>setAdult({...adult,rut:e.target.value})}/></label><label>Teléfono de contacto <b>*</b><input required type="tel" autoComplete="tel" maxLength={18} value={adult.telefono} placeholder="9 1234 5678" onChange={e=>setAdult({...adult,telefono:e.target.value})}/></label></div><CardScanner onRead={rut => setAdult(previous => ({ ...previous, rut }))} /><label>Dirección <b>*</b><input required autoComplete="street-address" minLength={5} maxLength={240} value={adult.direccion} placeholder="Calle, número y departamento, si corresponde" onChange={e=>setAdult({...adult,direccion:e.target.value})}/></label><label>{intakeVersion === 1 ? 'Sector' : 'Territorio'} de residencia <b>*</b><select required disabled={!intakeVersion} value={adult.sector} onChange={e=>setAdult({...adult,sector:e.target.value})}><option value="">{intakeVersion ? `Selecciona tu ${territoryLabel}` : 'Consultando disponibilidad…'}</option>{intakeVersion && sectors.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label className="checkbox"><input type="checkbox" required checked={isAdult} onChange={e=>setIsAdult(e.target.checked)}/><span>Declaro que tengo 18 años o más y soy el adulto responsable de los niños o niñas que inscribiré. <b>*</b></span></label></>}
     {step===1&&<>{children.map((c,i)=><section className="child-fields" key={i}><div className="child-heading"><h4><span>{i+1}</span> Hijo o hija {i+1}</h4>{children.length>1&&<button type="button" className="remove" aria-label={`Quitar hijo o hija ${i+1}`} onClick={()=>setChildren(children.filter((_,j)=>i!==j))}><Trash2 size={16}/> Quitar</button>}</div><label>Nombre completo <b>*</b><input required minLength={3} maxLength={160} value={c.nombre} placeholder="Nombres y apellidos" onChange={e=>updateChild(i,'nombre',e.target.value)}/></label>{intakeVersion === 2 && <label>Tipo de documento del niño o niña <b>*</b><select value={c.tipo_documento} onChange={e=>{const type=e.target.value;setChildren(previous=>previous.map((child,index)=>index===i?{...child,tipo_documento:type,documento:''}:child));}}><option value="RUT">RUT o RUN</option><option value="IPE">IPE</option><option value="PROVISORIO">Documento provisorio</option></select></label>}<div className="field-row"><label>{intakeVersion === 1 ? 'RUT del niño o niña' : 'Número de documento del niño o niña'} <b>*</b><input required maxLength={40} value={c.documento} onBlur={()=>updateChild(i,'documento',normalizeDocument(c.tipo_documento,c.documento))} onChange={e=>updateChild(i,'documento',e.target.value)}/></label><label>Fecha de nacimiento <b>*</b><input required type="date" min={`${Number(CAMPAIGN)-15}-01-01`} max={new Date().toISOString().slice(0,10)} value={c.nacimiento} onChange={e=>updateChild(i,'nacimiento',e.target.value)}/></label></div><div className="field-row"><label>Sexo <b>*</b><select required value={c.sexo} onChange={e=>updateChild(i,'sexo',e.target.value)}><option value="">Selecciona</option><option value="F">Femenino</option><option value="M">Masculino</option><option value="Otro">Otro</option></select></label><label>Canal de inscripción <b>*</b><select required value={c.origen} onChange={e=>updateChild(i,'origen',e.target.value)}><option value="">Selecciona</option><option>Junta de Vecinos</option><option>Jardín Infantil</option><option value="Dideco">DIDECO</option><option>Otro</option></select></label></div>{['Junta de Vecinos','Jardín Infantil'].includes(c.origen)&&<label>Nombre de la institución <b>*</b><input required minLength={3} maxLength={160} value={c.institucion} onChange={e=>updateChild(i,'institucion',e.target.value)} placeholder="Nombre de la junta o jardín infantil"/></label>}</section>)}{children.length<6&&<button type="button" className="add-child" onClick={()=>setChildren([...children,emptyChild()])}><Plus size={18}/> Agregar otro hijo o hija</button>}</>}
     {step===2&&<><div className="review"><div className="review-title"><h4>Adulto responsable</h4><button type="button" onClick={()=>go(0)}>Editar</button></div><strong>{adult.nombre}</strong><p>{normalizeRut(adult.rut)} · {normalizePhone(adult.telefono)}</p><p>{adult.direccion} · {sectorName}</p></div><div className="review"><div className="review-title"><h4>Hijos e hijas ({children.length})</h4><button type="button" onClick={()=>go(1)}>Editar</button></div>{children.map((c,i)=><div className="review-child" key={i}><strong>{c.nombre}</strong><p>{normalizeDocument(c.tipo_documento,c.documento)} · {c.nacimiento.split('-').reverse().join('/')} · {c.sexo==='M'?'Masculino':c.sexo==='F'?'Femenino':'Otro'}</p><p>{c.origen}{['Junta de Vecinos','Jardín Infantil'].includes(c.origen)?` · ${c.institucion}`:''}</p></div>)}</div>{needsJustification&&<label>Justificación de la inscripción <b>*</b><textarea ref={justificationRef} required maxLength={1000} rows={3} value={justification} onChange={e=>setJustification(e.target.value)} /></label>}<label className="checkbox"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>Declaro que la información es correcta y autorizo el uso de mis datos y los de los niños o niñas a mi cargo para gestionar esta inscripción municipal y el contacto asociado. <b>*</b></span></label><p className="fine-print">El envío registra la solicitud. La asignación y entrega de regalos quedan sujetas a la revisión de la municipalidad.</p></>}
     </fieldset>{intakeUnavailable && <div className="error" role="alert">No pudimos conectar con el registro municipal. <button className="text-button" type="button" onClick={() => { setIntakeUnavailable(false); setIntakeAttempt(attempt => attempt + 1); }}>Reintentar</button></div>}{error&&<div className="error" role="alert">{error}</div>}<div className="form-actions">{step>0?<button className="back" type="button" disabled={busy} onClick={()=>go(step-1)}><ArrowLeft size={16}/> Volver</button>:<small><b>*</b> Campos obligatorios</small>}<button className="button" disabled={busy || !intakeVersion} type="submit">{busy?'Enviando inscripción…':step===2?'Enviar inscripción':'Continuar'}{!busy&&<ArrowRight size={18}/>}</button></div><div className="form-foot"><ShieldCheck size={14}/>{busy?'Espera a recibir tu comprobante.':'Tu información se envía de forma segura.'}</div></form></>}
    </div></div></section>
   <section className="faq wrap" id="preguntas"><div><span className="eyebrow">TE ACOMPAÑAMOS</span><h2>Por si te lo<br/>estabas preguntando.</h2><p>Todo lo que necesitas saber<br/>antes de inscribir a tu familia.</p></div><div className="faq-items">{[['¿Necesito crear una cuenta?','No. Solo necesitas completar los datos del adulto responsable y de cada niño o niña. Al enviar recibirás un comprobante que puedes descargar.'],['¿Puedo inscribir a más de un hijo?','Sí. Puedes agregar hasta 6 hijos o hijas de 0 a 15 años en una misma solicitud, usando el botón «Agregar otro hijo o hija».'],['¿Qué datos necesito tener a mano?','El RUT del apoderado, los nombres y documentos de los niños, las fechas de nacimiento, el teléfono, la dirección y el territorio de residencia. Si inscribes a través de una junta de vecinos o jardín infantil, también su nombre.'],['¿La inscripción asegura un regalo?','La inscripción permite a la municipalidad recibir y revisar los datos de tu familia. No confirma la asignación ni la entrega de un regalo.'],['¿Qué pasa si me equivoqué o ya me inscribí?','Si el formulario te pide una justificación, indica por qué realizas la inscripción en ese territorio. La municipalidad revisará el envío. Conserva tu comprobante para cualquier consulta.']].map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={19}/></summary><p>{a}</p></details>)}</div></section>
   <section className="closing wrap"><span>✧</span><p>Porque la mejor parte de la Navidad<br/>es <em>hacerla juntos.</em></p><span>✧</span></section>
  </main><footer className="wrap"><a className="footer-brand" href="#inicio"><TreePine size={22}/> Navidad en familia</a><p>San Joaquín · Programa municipal de Navidad</p><a href="#inscripcion">Inscribir a mi familia <ArrowRight size={14}/></a></footer>
 </>;
}
