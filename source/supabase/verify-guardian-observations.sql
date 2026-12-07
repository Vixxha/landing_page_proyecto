-- Run in a development database after the dashboard and landing migrations.
begin;

create temporary table landing_cases (kind text primary key, payload jsonb not null);
insert into landing_cases(kind, payload)
select v.kind, jsonb_build_object(
  'solicitud_id', gen_random_uuid(), 'campana', '2026', 'mayor_edad', true, 'consentimiento', true,
  'adulto', jsonb_build_object('nombre','Apoderado QA','rut',v.rut,'telefono','+56912345678',
    'direccion','Pasaje QA 123','sector',v.territory,'foto','ignorar'),
  'hijos', jsonb_build_array(jsonb_build_object(
    'nombre',v.child_name,'tipo_documento','PROVISORIO','documento',v.document,
    'nacimiento','2019-06-15','sexo','Otro','origen','Otro','foto','ignorar'
  ))
)
from (values
  ('first','12.345.678-5','territorio-1','Landing QA 1','LANDING-QA-1'),
  ('sibling','12345678-5','territorio-1','Landing QA 2','LANDING-QA-2'),
  ('cross','12345678-5','territorio-2','Landing QA 3','LANDING-QA-3'),
  ('same_child','12345678-5','territorio-1','Landing QA 1','LANDING-QA-1')
) v(kind,rut,territory,child_name,document);
grant select on landing_cases to anon;

set local role anon;
do $$
declare first_case jsonb := (select payload from landing_cases where kind = 'first');
  cross_case jsonb := (select payload from landing_cases where kind = 'cross');
  detail text;
begin
  if public.familias_dashboard_inscribir_v2(first_case) <> (first_case->>'solicitud_id')::uuid
    or public.familias_dashboard_inscribir_v2(first_case) <> (first_case->>'solicitud_id')::uuid then
    raise exception 'Receipt or idempotency failed';
  end if;
  perform public.familias_dashboard_inscribir_v2((select payload from landing_cases where kind = 'sibling'));
  begin
    perform public.familias_dashboard_inscribir_v2(cross_case);
    raise exception 'Cross-territory guardian did not require justification';
  exception when raise_exception then
    get stacked diagnostics detail = PG_EXCEPTION_DETAIL;
    if detail is distinct from 'FAMILIAS_JUSTIFICATION_REQUIRED' then raise; end if;
  end;
  perform public.familias_dashboard_inscribir_v2(cross_case || jsonb_build_object('justificacion','Cambio de territorio QA'));
  begin
    perform public.familias_dashboard_inscribir_v2((select payload from landing_cases where kind = 'same_child'));
    raise exception 'Same child was accepted twice in one territory';
  exception when raise_exception then
    if sqlerrm not like 'No se pudo completar la inscripción.%' then raise; end if;
  end;
  begin
    perform 1 from public.familias_web_submissions;
    raise exception 'Anonymous read was allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$
declare receipt uuid := (select (payload->>'solicitud_id')::uuid from landing_cases where kind = 'cross');
begin
  if (select status from public.familias_web_submissions where id = receipt) is distinct from 'OBSERVADO' then
    raise exception 'Observed family status was not stored';
  end if;
  if not exists (select 1 from public.navidad_observations where web_submission_id = receipt
    and tutor_run = '12345678-5' and reason = 'Cambio de territorio QA' and status = 'OBSERVADO') then
    raise exception 'Observed record is missing from the dashboard queue';
  end if;
  if exists (select 1 from public.navidad_registrations where child_id = 'PROVISORIO:LANDING-QA-3') then
    raise exception 'Observed application was counted as regular';
  end if;
  if (select count(*) from public.navidad_registrations where child_id in ('PROVISORIO:LANDING-QA-1','PROVISORIO:LANDING-QA-2')
    and tutor_run = '12345678-5' and sector_id = 'territorio-1') <> 2 then
    raise exception 'A guardian could not register separate children in one territory';
  end if;
  if exists (select 1 from public.familias_web_submissions
    where id in (select (payload->>'solicitud_id')::uuid from landing_cases)
    and (payload->'adulto' ? 'foto' or payload->'hijos'->0 ? 'foto')) then
    raise exception 'Unexpected fields from the request were persisted';
  end if;
end $$;

rollback;
