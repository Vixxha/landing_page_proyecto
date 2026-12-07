-- Apply after the dashboard schemas through 006 and the landing intake through 002.
begin;

create schema familias_private;
revoke all on schema familias_private from public, anon, authenticated;

alter table public.familias_web_submissions
  add column status text not null default 'INSCRITO' check (status in ('INSCRITO','OBSERVADO'));
alter policy familias_web_staff_read on public.familias_web_submissions
  using (public.navidad_allowed('read', sector_id));

alter table public.navidad_observations
  alter column created_by drop not null,
  add column web_submission_id uuid references public.familias_web_submissions(id),
  add check ((created_by is not null) <> (web_submission_id is not null));
create index navidad_observations_web_submission_idx on public.navidad_observations(web_submission_id)
  where web_submission_id is not null;

create function familias_private.register_beneficiary(
  campaign text, territory text, id_type text, identity_number text, full_name text,
  birth date, guardian_name text, guardian_run text, guardian_without_run boolean, phone_number text, home_address text,
  duplicate_reason text, web_submission uuid
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  normalized text;
  tutor text;
  child_key text;
  existing public.navidad_children;
  child_in_other_territory boolean;
  guardian_in_other_territory boolean;
begin
  if not exists (select 1 from public.navidad_sectors where id = territory and not is_demo) then
    raise exception 'Selecciona un territorio municipal.';
  end if;
  if id_type = 'RUT' then normalized := public.navidad_run(identity_number);
  elsif id_type = 'IPE' then
    normalized := regexp_replace(coalesce(identity_number, ''), '[.[:space:]-]', '', 'g');
    if normalized !~ '^[0-9]{6,12}$' then normalized := null; end if;
  elsif id_type = 'PROVISORIO' then
    normalized := upper(regexp_replace(coalesce(identity_number, ''), '[[:space:]]', '', 'g'));
    if normalized !~ '^[A-Z0-9][A-Z0-9./-]{0,39}$' then normalized := null; end if;
  end if;
  if normalized is null then raise exception 'El documento del niño no es válido.'; end if;
  if coalesce(btrim(guardian_run), '') <> '' then
    tutor := public.navidad_run(guardian_run);
    if tutor is null then raise exception 'El RUT del apoderado no es válido.'; end if;
  end if;
  if guardian_without_run is null or guardian_without_run <> (tutor is null) then
    raise exception 'Ingresa el RUT del apoderado o indica que no tiene RUN.';
  end if;
  if coalesce(length(btrim(full_name)), 0) not between 1 and 160
     or coalesce(length(btrim(guardian_name)), 0) not between 1 and 160
     or length(coalesce(phone_number,'')) > 40 or length(coalesce(home_address,'')) > 240
     or birth is null or campaign !~ '^20[0-9]{2}$'
     or birth < make_date(campaign::integer - 15, 1, 1) or birth > make_date(campaign::integer, 12, 31) then
    raise exception 'Revisa los datos de la inscripción.';
  end if;
  -- Serialize submissions for the same guardian within the campaign, even for different children.
  if tutor is not null then
    perform pg_advisory_xact_lock(hashtext(campaign), hashtext(tutor));
  end if;
  child_key := id_type || ':' || normalized;
  perform pg_advisory_xact_lock(hashtextextended(child_key, 0));

  select * into existing from public.navidad_children c
  where (c.document_type = id_type and c.document_number = normalized) or c.id = child_key;
  if not found and id_type = 'RUT' then
    select * into existing from public.navidad_children c
    where c.document_type is null and c.id in (normalized, replace(normalized, '-', ''));
  end if;
  if existing.id is not null then
    if lower(existing.name) is distinct from lower(btrim(full_name)) or existing.birth_date is distinct from birth then
      raise exception 'La identidad ya fue registrada con otros datos. Solicita revisión municipal.';
    end if;
    child_key := existing.id;
    update public.navidad_children set document_type = id_type, document_number = normalized where id = child_key and document_type is null;
  else
    insert into public.navidad_children(id, name, birth_date, is_demo, document_type, document_number)
    values (child_key, btrim(full_name), birth, false, id_type, normalized);
  end if;

  if exists (select 1 from public.navidad_registrations where campaign_id = campaign and child_id = child_key and sector_id = territory)
     or exists (select 1 from public.navidad_observations where campaign_id = campaign and child_id = child_key and territory_id = territory) then
    raise exception 'Ya existe una inscripción para ese territorio y campaña.';
  end if;
  child_in_other_territory := exists (
    select 1 from public.navidad_registrations r
    where r.campaign_id = campaign and r.child_id = child_key and r.sector_id <> territory
  ) or exists (
    select 1 from public.navidad_observations o
    where o.campaign_id = campaign and o.child_id = child_key and o.territory_id <> territory
  );
  guardian_in_other_territory := tutor is not null and (
    exists (
      select 1 from public.navidad_registrations r
      where r.campaign_id = campaign and r.tutor_run = tutor and r.sector_id <> territory
    ) or exists (
      select 1 from public.navidad_observations o
      where o.campaign_id = campaign and o.tutor_run = tutor and o.territory_id <> territory
    )
  );
  if child_in_other_territory or guardian_in_other_territory then
    if coalesce(length(btrim(duplicate_reason)), 0) not between 1 and 1000 then
      if guardian_in_other_territory then
        raise exception 'El RUT del apoderado ya figura en otro territorio de esta campaña. Ingresa una justificación.' using detail = 'NAVIDAD_DUPLICATE_REASON_REQUIRED';
      end if;
      raise exception 'Ya existe una inscripción en otro territorio. Ingresa una justificación.' using detail = 'NAVIDAD_DUPLICATE_REASON_REQUIRED';
    end if;
    insert into public.navidad_observations(campaign_id, child_id, territory_id, guardian, tutor_run, tutor_without_run, phone, address, reason, created_by, web_submission_id)
    values (campaign, child_key, territory, btrim(guardian_name), tutor, guardian_without_run, btrim(coalesce(phone_number,'')),
      btrim(coalesce(home_address,'')), btrim(duplicate_reason), auth.uid(), web_submission);
    perform public.navidad_event('INSCRIPCION_OBSERVADA', campaign, territory);
    return 'OBSERVADO';
  end if;

  insert into public.navidad_registrations(campaign_id, child_id, sector_id, guardian, tutor_run, tutor_without_run, phone, address)
  values (campaign, child_key, territory, btrim(guardian_name), tutor, guardian_without_run, btrim(coalesce(phone_number,'')), btrim(coalesce(home_address,'')));
  perform public.navidad_event('INSCRIPCION_REGISTRADA', campaign, territory);
  return 'INSCRITO';
end
$$;
revoke all on function familias_private.register_beneficiary(text,text,text,text,text,date,text,text,boolean,text,text,text,uuid) from public, anon, authenticated;

-- Staff and public intake share one registration operation and retain their own entry permissions.
create or replace function public.navidad_register_beneficiary(
  campaign text, territory text, id_type text, identity_number text, full_name text,
  birth date, guardian_name text, guardian_run text, guardian_without_run boolean, phone_number text,
  home_address text, duplicate_reason text
) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not public.navidad_allowed('register', territory) then
    raise exception 'No tienes acceso a ese territorio.' using errcode = '42501';
  end if;
  return familias_private.register_beneficiary(campaign, territory, id_type, identity_number, full_name, birth,
    guardian_name, guardian_run, guardian_without_run, phone_number, home_address, duplicate_reason, null);
end
$$;

create function public.familias_dashboard_inscribir_v2(p_solicitud jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  g jsonb := p_solicitud->'adulto';
  campaign text := p_solicitud->>'campana';
  territory text := g->>'sector';
  guardian_rut text;
  explanation text := btrim(coalesce(p_solicitud->>'justificacion',''));
  receipt uuid;
  sanitized jsonb;
  children jsonb;
  previous jsonb;
  child jsonb;
  birth date;
  checked_status text;
  family_status text := 'INSCRITO';
  intake_error_detail text;
begin
  if p_solicitud is null or octet_length(p_solicitud::text) > 20000 then
    raise exception 'Solicitud no válida.';
  end if;
  begin receipt := (p_solicitud->>'solicitud_id')::uuid;
  exception when invalid_text_representation then raise exception 'Identificador de solicitud no válido.';
  end;
  if receipt is null then raise exception 'Falta el identificador de solicitud.'; end if;
  if p_solicitud->>'consentimiento' is distinct from 'true' or p_solicitud->>'mayor_edad' is distinct from 'true' then
    raise exception 'Confirma tu mayoría de edad y la autorización de datos.';
  end if;
  if campaign is distinct from '2026' or coalesce(p_solicitud->>'prueba','false') <> 'false'
     or not exists (select 1 from public.navidad_campaigns c where c.id = campaign) then
    raise exception 'La campaña disponible es Navidad 2026.';
  end if;
  if territory !~ '^territorio-[1-7]$' or not exists (
    select 1 from public.navidad_sectors t where t.id = territory and not t.is_demo
  ) then raise exception 'Selecciona un territorio municipal.'; end if;
  if jsonb_typeof(p_solicitud->'hijos') is distinct from 'array'
     or jsonb_array_length(p_solicitud->'hijos') not between 1 and 6 then
    raise exception 'Inscribe entre 1 y 6 hijos por solicitud.';
  end if;
  guardian_rut := public.navidad_run(g->>'rut');
  if guardian_rut is null then raise exception 'Revisa el RUT del apoderado.'; end if;
  if coalesce(length(btrim(g->>'nombre')),0) not between 3 and 160
     or coalesce(g->>'telefono','') !~ '^[+]56[0-9]{9}$'
     or coalesce(length(btrim(g->>'direccion')),0) not between 5 and 240
     or length(explanation) > 1000 then raise exception 'Revisa los datos del apoderado y la justificación.'; end if;

  -- Store only expected fields. The scanned image and barcode contents never enter the payload.
  select jsonb_agg(jsonb_build_object(
    'nombre', btrim(c->>'nombre'), 'tipo_documento', coalesce(c->>'tipo_documento','RUT'),
    'documento', case coalesce(c->>'tipo_documento','RUT')
      when 'RUT' then public.navidad_run(coalesce(c->>'documento',c->>'rut'))
      when 'IPE' then regexp_replace(coalesce(c->>'documento',''), '[.[:space:]-]', '', 'g')
      when 'PROVISORIO' then upper(regexp_replace(coalesce(c->>'documento',''), '[[:space:]]', '', 'g'))
    end,
    'nacimiento', c->>'nacimiento', 'sexo', c->>'sexo', 'origen', c->>'origen',
    'institucion', btrim(coalesce(c->>'institucion',''))
  ) order by ordinal)
  into children from jsonb_array_elements(p_solicitud->'hijos') with ordinality as kids(c,ordinal);
  sanitized := jsonb_build_object(
    'solicitud_id', receipt, 'campana', campaign, 'mayor_edad', true, 'consentimiento', true,
    'adulto', jsonb_build_object('rut', guardian_rut, 'nombre', btrim(g->>'nombre'),
      'telefono', g->>'telefono', 'direccion', btrim(g->>'direccion'), 'sector', territory),
    'hijos', children, 'justificacion', explanation
  );

  perform pg_advisory_xact_lock(hashtextextended(receipt::text, 0));
  select payload into previous from public.familias_web_submissions where id = receipt;
  if found then
    if previous is distinct from sanitized then raise exception 'La solicitud ya fue enviada con otros datos. Inicia otra inscripción.'; end if;
    return receipt;
  end if;
  insert into public.familias_web_submissions(id, campaign_id, sector_id, payload, is_demo)
  values (receipt, campaign, territory, sanitized, false);

  -- Use a stable order for child locks even if two families submit overlapping children.
  for child in select value from jsonb_array_elements(children)
    order by value->>'tipo_documento', value->>'documento' loop
    if coalesce(length(child->>'nombre'),0) not between 3 and 160
      or coalesce(child->>'sexo','') not in ('M','F','Otro')
      or coalesce(child->>'origen','') not in ('Junta de Vecinos','Jardín Infantil','Dideco','Otro')
      or length(child->>'institucion') > 160
      or (child->>'origen' in ('Junta de Vecinos','Jardín Infantil') and length(child->>'institucion') < 3)
      or child->>'documento' is null
      or (child->>'tipo_documento' = 'RUT' and child->>'documento' = guardian_rut) then
      raise exception 'Revisa los datos y el documento propio de cada hijo o hija.';
    end if;
    if coalesce(child->>'nacimiento','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Revisa la fecha de nacimiento.';
    end if;
    begin birth := (child->>'nacimiento')::date;
    exception when datetime_field_overflow or invalid_datetime_format then raise exception 'Revisa la fecha de nacimiento.';
    end;
    if birth > current_date or birth < make_date(campaign::integer - 15, 1, 1) then
      raise exception 'Revisa el rango de fechas de nacimiento de la campaña.';
    end if;

    begin
      checked_status := familias_private.register_beneficiary(
        campaign, territory, child->>'tipo_documento', child->>'documento', child->>'nombre', birth,
        btrim(g->>'nombre'), guardian_rut, false, g->>'telefono', btrim(g->>'direccion'), explanation, receipt
      );
    exception when raise_exception then
      get stacked diagnostics intake_error_detail = PG_EXCEPTION_DETAIL;
      if intake_error_detail = 'NAVIDAD_DUPLICATE_REASON_REQUIRED' then
        raise exception 'Se requiere una justificación para continuar.' using detail = 'FAMILIAS_JUSTIFICATION_REQUIRED';
      end if;
      -- Public submissions never return details about prior families or territories.
      raise exception 'No se pudo completar la inscripción. Revisa los datos y, si persiste, consulta en la municipalidad.';
    end;
    if checked_status = 'OBSERVADO' then family_status := 'OBSERVADO'; end if;
  end loop;

  update public.familias_web_submissions set status = family_status where id = receipt;
  return receipt;
end
$$;
revoke all on function public.familias_dashboard_inscribir_v2(jsonb) from public, anon, authenticated;
grant execute on function public.familias_dashboard_inscribir_v2(jsonb) to anon;

-- Older builds cannot bypass the same rules by calling the previous public endpoint.
create or replace function public.familias_dashboard_inscribir(p_solicitud jsonb) returns uuid
language sql security invoker set search_path = '' as $$
  select public.familias_dashboard_inscribir_v2(p_solicitud)
$$;
revoke execute on function public.familias_inscribir(jsonb) from anon;

create function public.familias_intake_version() returns integer
language sql stable security invoker set search_path = '' as $$ select 2 $$;
revoke all on function public.familias_intake_version() from public;
grant execute on function public.familias_intake_version() to anon;
notify pgrst, 'reload schema';
commit;
