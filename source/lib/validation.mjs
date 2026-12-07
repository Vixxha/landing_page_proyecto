export function normalizeRut(value) { const r = value.replace(/[.\s-]/g, '').toUpperCase(); return r.length > 1 ? `${r.slice(0,-1)}-${r.slice(-1)}` : r; }
export function validRut(value) { const r = normalizeRut(value).replace('-',''); if (!/^[0-9]{7,8}[0-9K]$/.test(r) || Number(r.slice(0,-1)) === 0) return false; let sum=0, multiplier=2; for(let i=r.length-2;i>=0;i--) { sum+=Number(r[i])*multiplier; multiplier=multiplier===7?2:multiplier+1; } const d=11-sum%11; return r.at(-1)===(d===11?'0':d===10?'K':String(d)); }
export function normalizePhone(value) { let n=value.replace(/\D/g,''); if(n.length===9)n='56'+n; return '+'+n; }
export function validBirth(value, today = new Date()) { if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false; const b=new Date(value+'T12:00:00'); if(Number.isNaN(b.valueOf()) || b.toISOString().slice(0,10)!==value)return false; const t=new Date(today.getFullYear(),today.getMonth(),today.getDate(),23,59); let age=t.getFullYear()-b.getFullYear(); if(t.getMonth()<b.getMonth() || (t.getMonth()===b.getMonth() && t.getDate()<b.getDate()))age--; return b<=t && age>=0 && age<=15; }

export function normalizeDocument(type, value) {
  if (type === 'RUT') return normalizeRut(value);
  if (type === 'IPE') return value.replace(/[.\s-]/g, '');
  return value.replace(/\s/g, '').toUpperCase();
}

export function validDocument(type, value) {
  const document = normalizeDocument(type, value);
  if (type === 'RUT') return validRut(document);
  if (type === 'IPE') return /^\d{6,12}$/.test(document);
  return type === 'PROVISORIO' && /^[A-Z0-9][A-Z0-9./-]{0,39}$/.test(document);
}

export function extractRut(payload) {
  const candidates = new Set();
  const add = value => { if (validRut(value)) candidates.add(normalizeRut(value)); };
  add(payload);
  const field = /(?:^|[?&\s{;,])["']?(?:run|rut|daq)["']?\s*[:=|]?\s*["']?([0-9.]{1,10}-?[0-9k])(?=$|[\s&;,"'|}])/gi;
  for (const match of payload.matchAll(field)) add(match[1]);
  if (URL.canParse(payload)) {
    for (const [name, value] of new URL(payload).searchParams) {
      if (/^(run|rut)$/i.test(name)) add(value);
    }
  }
  return candidates.size === 1 ? [...candidates][0] : null;
}
