-- ===== Types =====
create type user_role       as enum ('ngo', 'village_rep', 'government');
create type shipment_status as enum ('reserved', 'dispatched', 'verified', 'cancelled');
create type transfer_status as enum ('proposed', 'approved', 'confirmed', 'cancelled');

-- ===== Reference data (readable text IDs make seeding and testing easy) =====
create table ngos (
  id         text primary key,                       -- 'ngo-alpha'
  name       text not null unique,
  contact    text,
  latitude   double precision not null,
  longitude  double precision not null,
  created_at timestamptz not null default now()
);

create table villages (
  id                  text primary key,              -- 'village-a'
  name                text not null unique,
  population          int  not null check (population >= 0),
  affected_population int  not null check (affected_population >= 0),
  severity            numeric(3,2) not null check (severity between 0 and 1),
  vulnerability       numeric(3,2) not null check (vulnerability between 0 and 1),
  accessible          boolean not null default true,
  latitude            double precision not null,
  longitude           double precision not null,
  last_delivery_at    timestamptz,
  updated_at          timestamptz not null default now(),
  check (affected_population <= population)
);

create table resources (
  id   text primary key,                             -- 'food' | 'water' | 'medical' | 'shelter'
  name text not null,
  unit text not null                                 -- packets | litres | kits | kits
);

create table profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text not null,
  role       user_role not null,
  ngo_id     text references ngos (id),
  village_id text references villages (id),
  verified   boolean not null default false,
  check (role <> 'ngo'         or ngo_id     is not null),
  check (role <> 'village_rep' or village_id is not null)
);

-- ===== Live state =====
create table requirements (
  id            bigint generated always as identity primary key,
  village_id    text not null references villages (id),
  resource_id   text not null references resources (id),
  required_qty  int  not null default 0 check (required_qty  >= 0),
  available_qty int  not null default 0 check (available_qty >= 0),
  incoming_qty  int  not null default 0 check (incoming_qty  >= 0),  -- written only by RPCs
  updated_at    timestamptz not null default now(),
  unique (village_id, resource_id)
);

create table inventory (
  id            bigint generated always as identity primary key,
  ngo_id        text not null references ngos (id),
  resource_id   text not null references resources (id),
  available_qty int  not null default 0 check (available_qty >= 0),
  updated_at    timestamptz not null default now(),
  unique (ngo_id, resource_id)
);

create table shipments (
  id            bigint generated always as identity primary key,
  ngo_id        text not null references ngos (id),
  village_id    text not null references villages (id),
  resource_id   text not null references resources (id),
  quantity      int  not null check (quantity > 0),
  status        shipment_status not null default 'reserved',
  eta           timestamptz,
  created_by    uuid references auth.users (id),
  created_at    timestamptz not null default now(),
  dispatched_at timestamptz,
  verified_at   timestamptz,
  verified_by   uuid references auth.users (id),
  cancelled_at  timestamptz
);

create table transfers (
  id                     bigint generated always as identity primary key,
  source_village_id      text not null references villages (id),
  destination_village_id text not null references villages (id),
  resource_id            text not null references resources (id),
  quantity               int  not null check (quantity > 0),
  status                 transfer_status not null default 'proposed',
  reason                 text,
  created_by             uuid references auth.users (id),
  approved_by            uuid references auth.users (id),
  confirmed_by           uuid references auth.users (id),
  created_at             timestamptz not null default now(),
  approved_at            timestamptz,
  confirmed_at           timestamptz,
  check (source_village_id <> destination_village_id)
);

create table audit_logs (
  id             bigint generated always as identity primary key,
  user_id        uuid,
  action         text not null,         -- shipment_reserved | shipment_blocked | delivery_verified | ...
  reference_type text,
  reference_id   text,
  details        jsonb,
  created_at     timestamptz not null default now()
);

-- ===== One source of truth for every number on screen =====
create view village_resource_status with (security_invoker = true) as
select r.village_id, v.name as village_name, r.resource_id, res.unit,
       r.required_qty, r.available_qty, r.incoming_qty,
       greatest(0, r.required_qty - r.available_qty)                  as shortage_qty,
       greatest(0, r.available_qty - r.required_qty)                  as surplus_qty,
       greatest(0, r.required_qty - r.available_qty - r.incoming_qty) as uncommitted_qty,
       least(r.required_qty, r.available_qty)                         as fulfilled_qty,
       r.updated_at
from requirements r
join villages  v   on v.id   = r.village_id
join resources res on res.id = r.resource_id;

-- Priority = 0.40 uncommitted-shortage ratio + 0.25 severity + 0.20 vulnerability
--          + 0.15 time since last delivery (72 h = 1.0; never delivered = 1.0), x100.
-- Prototype weights, not a validated humanitarian standard. 0 when need is fully covered.
create view village_priority with (security_invoker = true) as
select s.village_id, s.village_name, s.resource_id, v.accessible, s.shortage_qty, s.uncommitted_qty, p.score,
       case when s.shortage_qty = 0    then 'sufficient'
            when s.uncommitted_qty = 0 then 'incoming'      -- shortage fully covered by in-flight stock
            when p.score >= 75         then 'critical'
            when p.score >= 50         then 'high'
            else 'moderate' end as band
from village_resource_status s
join villages v on v.id = s.village_id
cross join lateral (
  select case when s.uncommitted_qty = 0 or s.required_qty = 0 then 0
         else round(100 * (
                0.40 * s.uncommitted_qty::numeric / s.required_qty
              + 0.25 * v.severity
              + 0.20 * v.vulnerability
              + 0.15 * coalesce(least(1, greatest(0, extract(epoch from now() - v.last_delivery_at)) / 259200), 1)
              ), 1) end as score
) p;

-- ===== RLS & read grants: every signed-in user can READ shared data (transparency is the product);
-- nobody writes from the browser. All writes go FastAPI -> RPC with the secret key. =====
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter table ngos         enable row level security;
alter table villages     enable row level security;
alter table resources    enable row level security;
alter table profiles     enable row level security;
alter table requirements enable row level security;
alter table inventory    enable row level security;
alter table shipments    enable row level security;
alter table transfers    enable row level security;
alter table audit_logs   enable row level security;

create policy read_all on ngos         for select to authenticated using (true);
create policy read_all on villages     for select to authenticated using (true);
create policy read_all on resources    for select to authenticated using (true);
create policy read_all on requirements for select to authenticated using (true);
create policy read_all on inventory    for select to authenticated using (true);
create policy read_all on shipments    for select to authenticated using (true);
create policy read_all on transfers    for select to authenticated using (true);
create policy read_all on audit_logs   for select to authenticated using (true);
create policy read_own on profiles     for select to authenticated using (id = auth.uid());

-- Realtime change feeds the dashboard listens to
alter publication supabase_realtime add table requirements, inventory, shipments, transfers, villages, audit_logs;

-- ===== Atomic shipment reservation (duplicate prevention) =====
-- Returns ok=false instead of raising so the 'shipment_blocked' audit row is kept.
-- Lock order everywhere: shipments -> requirements (by id) -> inventory (prevents deadlocks).
create or replace function reserve_shipment(
  p_actor uuid, p_ngo_id text, p_village_id text, p_resource_id text,
  p_qty int, p_eta timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_req         requirements%rowtype;
  v_inv         inventory%rowtype;
  v_uncommitted int;
  v_id          bigint;
begin
  if not exists (select 1 from profiles
                 where id = p_actor and role = 'ngo' and ngo_id = p_ngo_id and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if p_qty is null or p_qty <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_QUANTITY');
  end if;

  select * into v_req from requirements
   where village_id = p_village_id and resource_id = p_resource_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NO_REQUIREMENT');
  end if;

  select * into v_inv from inventory
   where ngo_id = p_ngo_id and resource_id = p_resource_id for update;
  if not found or v_inv.available_qty < p_qty then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_INVENTORY',
                              'available', coalesce(v_inv.available_qty, 0));
  end if;

  v_uncommitted := greatest(0, v_req.required_qty - v_req.available_qty - v_req.incoming_qty);
  if p_qty > v_uncommitted then
    insert into audit_logs (user_id, action, reference_type, reference_id, details)
    values (p_actor, 'shipment_blocked', 'village', p_village_id,
            jsonb_build_object('ngo_id', p_ngo_id, 'resource_id', p_resource_id,
                               'requested', p_qty, 'uncommitted', v_uncommitted));
    return jsonb_build_object('ok', false, 'reason', 'EXCEEDS_UNCOMMITTED_DEMAND',
                              'uncommitted', v_uncommitted);
  end if;

  update inventory    set available_qty = available_qty - p_qty, updated_at = now() where id = v_inv.id;
  update requirements set incoming_qty  = incoming_qty  + p_qty, updated_at = now() where id = v_req.id;

  insert into shipments (ngo_id, village_id, resource_id, quantity, eta, created_by)
  values (p_ngo_id, p_village_id, p_resource_id, p_qty, p_eta, p_actor)
  returning id into v_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'shipment_reserved', 'shipment', v_id::text,
          jsonb_build_object('ngo_id', p_ngo_id, 'village_id', p_village_id,
                             'resource_id', p_resource_id, 'quantity', p_qty));

  return jsonb_build_object('ok', true, 'shipment_id', v_id);
end $$;

-- ===== Idempotent shipment dispatch =====
create or replace function dispatch_shipment(p_actor uuid, p_shipment_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ship shipments%rowtype;
begin
  select * into v_ship from shipments where id = p_shipment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;
  if not exists (select 1 from profiles
                 where id = p_actor and role = 'ngo'
                   and ngo_id = v_ship.ngo_id and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if v_ship.status = 'dispatched' then
    return jsonb_build_object('ok', true, 'already_dispatched', true);
  end if;
  if v_ship.status <> 'reserved' then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_STATUS', 'status', v_ship.status);
  end if;

  update shipments set status = 'dispatched', dispatched_at = now()
   where id = p_shipment_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'shipment_dispatched', 'shipment', p_shipment_id::text,
          jsonb_build_object('ngo_id', v_ship.ngo_id, 'village_id', v_ship.village_id,
                             'resource_id', v_ship.resource_id, 'quantity', v_ship.quantity));

  return jsonb_build_object('ok', true, 'already_dispatched', false);
end $$;

-- ===== Atomic shipment cancellation (releases reservation) =====
create or replace function cancel_shipment(p_actor uuid, p_shipment_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ship shipments%rowtype;
begin
  select * into v_ship from shipments where id = p_shipment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;
  if not exists (select 1 from profiles
                 where id = p_actor and verified
                   and (role = 'government' or (role = 'ngo' and ngo_id = v_ship.ngo_id))) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if v_ship.status = 'cancelled' then
    return jsonb_build_object('ok', true, 'already_cancelled', true);
  end if;
  if v_ship.status = 'verified' then
    return jsonb_build_object('ok', false, 'reason', 'ALREADY_VERIFIED');
  end if;

  -- Lock order: shipments (held above) -> requirements -> inventory
  perform 1 from requirements
   where village_id = v_ship.village_id and resource_id = v_ship.resource_id for update;
  perform 1 from inventory
   where ngo_id = v_ship.ngo_id and resource_id = v_ship.resource_id for update;

  update requirements
     set incoming_qty = greatest(0, incoming_qty - v_ship.quantity),
         updated_at   = now()
   where village_id = v_ship.village_id and resource_id = v_ship.resource_id;

  update inventory
     set available_qty = available_qty + v_ship.quantity,
         updated_at    = now()
   where ngo_id = v_ship.ngo_id and resource_id = v_ship.resource_id;

  update shipments set status = 'cancelled', cancelled_at = now()
   where id = p_shipment_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'shipment_cancelled', 'shipment', p_shipment_id::text,
          jsonb_build_object('ngo_id', v_ship.ngo_id, 'village_id', v_ship.village_id,
                             'resource_id', v_ship.resource_id, 'quantity', v_ship.quantity,
                             'previous_status', v_ship.status));

  return jsonb_build_object('ok', true, 'already_cancelled', false);
end $$;

-- ===== Idempotent delivery verification =====
create or replace function confirm_delivery(p_actor uuid, p_shipment_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_ship shipments%rowtype;
begin
  select * into v_ship from shipments where id = p_shipment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;
  if not exists (select 1 from profiles
                 where id = p_actor and role = 'village_rep'
                   and village_id = v_ship.village_id and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if v_ship.status = 'verified' then
    return jsonb_build_object('ok', true, 'already_verified', true);   -- idempotent
  end if;
  if v_ship.status <> 'dispatched' then
    return jsonb_build_object('ok', false, 'reason', 'NOT_DISPATCHED', 'status', v_ship.status);
  end if;

  -- Lock order: shipments (held above) -> villages -> requirements
  perform 1 from villages where id = v_ship.village_id for update;
  perform 1 from requirements
   where village_id = v_ship.village_id and resource_id = v_ship.resource_id for update;

  update requirements
     set incoming_qty  = greatest(0, incoming_qty - v_ship.quantity),
         available_qty = available_qty + v_ship.quantity,
         updated_at    = now()
   where village_id = v_ship.village_id and resource_id = v_ship.resource_id;

  update shipments set status = 'verified', verified_at = now(), verified_by = p_actor
   where id = p_shipment_id;
  update villages set last_delivery_at = now(), updated_at = now() where id = v_ship.village_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'delivery_verified', 'shipment', p_shipment_id::text,
          jsonb_build_object('ngo_id', v_ship.ngo_id, 'village_id', v_ship.village_id,
                             'resource_id', v_ship.resource_id, 'quantity', v_ship.quantity));

  return jsonb_build_object('ok', true, 'already_verified', false);
end $$;

-- ===== Atomic surplus transfer (approval = government verification of usable stock) =====
create or replace function approve_transfer(
  p_actor uuid, p_source text, p_dest text, p_resource_id text, p_qty int, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_src requirements%rowtype;
  v_dst requirements%rowtype;
  v_id  bigint;
begin
  if not exists (select 1 from profiles where id = p_actor and role = 'government' and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if p_qty is null or p_qty <= 0 or p_source = p_dest then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_TRANSFER');
  end if;

  -- lock both rows in a deterministic order (by id) to avoid deadlocks
  perform 1 from requirements
   where resource_id = p_resource_id and village_id in (p_source, p_dest)
   order by id for update;
  select * into v_src from requirements where village_id = p_source and resource_id = p_resource_id;
  select * into v_dst from requirements where village_id = p_dest   and resource_id = p_resource_id;
  if v_src.id is null or v_dst.id is null then
    return jsonb_build_object('ok', false, 'reason', 'NO_REQUIREMENT');
  end if;
  if p_qty > v_src.available_qty - v_src.required_qty then
    return jsonb_build_object('ok', false, 'reason', 'INSUFFICIENT_SURPLUS',
                              'surplus', greatest(0, v_src.available_qty - v_src.required_qty));
  end if;
  if p_qty > v_dst.required_qty - v_dst.available_qty - v_dst.incoming_qty then
    return jsonb_build_object('ok', false, 'reason', 'EXCEEDS_UNCOMMITTED_DEMAND',
      'uncommitted', greatest(0, v_dst.required_qty - v_dst.available_qty - v_dst.incoming_qty));
  end if;

  update requirements set available_qty = available_qty - p_qty, updated_at = now() where id = v_src.id;
  update requirements set incoming_qty  = incoming_qty  + p_qty, updated_at = now() where id = v_dst.id;

  insert into transfers (source_village_id, destination_village_id, resource_id, quantity, status,
                         reason, created_by, approved_by, approved_at)
  values (p_source, p_dest, p_resource_id, p_qty, 'approved', p_reason, p_actor, p_actor, now())
  returning id into v_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'transfer_approved', 'transfer', v_id::text,
          jsonb_build_object('source_village_id', p_source, 'destination_village_id', p_dest,
                             'resource_id', p_resource_id, 'quantity', p_qty, 'reason', p_reason));
  return jsonb_build_object('ok', true, 'transfer_id', v_id);
end $$;

create or replace function confirm_transfer(p_actor uuid, p_transfer_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_tr transfers%rowtype;
begin
  select * into v_tr from transfers where id = p_transfer_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;
  if not exists (select 1 from profiles where id = p_actor and verified and
                 (role = 'government' or (role = 'village_rep' and village_id = v_tr.destination_village_id))) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;
  if v_tr.status = 'confirmed' then
    return jsonb_build_object('ok', true, 'already_confirmed', true);
  end if;
  if v_tr.status <> 'approved' then
    return jsonb_build_object('ok', false, 'reason', 'NOT_APPROVED', 'status', v_tr.status);
  end if;

  -- Lock order: transfers (held above) -> villages -> requirements
  perform 1 from villages where id = v_tr.destination_village_id for update;
  perform 1 from requirements
   where village_id = v_tr.destination_village_id and resource_id = v_tr.resource_id for update;

  update requirements
     set incoming_qty  = greatest(0, incoming_qty - v_tr.quantity),
         available_qty = available_qty + v_tr.quantity,
         updated_at    = now()
   where village_id = v_tr.destination_village_id and resource_id = v_tr.resource_id;
  update transfers set status = 'confirmed', confirmed_by = p_actor, confirmed_at = now()
   where id = p_transfer_id;
  update villages set last_delivery_at = now(), updated_at = now() where id = v_tr.destination_village_id;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'transfer_confirmed', 'transfer', p_transfer_id::text,
          jsonb_build_object('source_village_id', v_tr.source_village_id,
                             'destination_village_id', v_tr.destination_village_id,
                             'resource_id', v_tr.resource_id, 'quantity', v_tr.quantity));
  return jsonb_build_object('ok', true, 'already_confirmed', false);
end $$;

-- ===== Atomic village requirements & metadata update =====
create or replace function update_village_requirements(
  p_actor uuid,
  p_village_id text,
  p_resource_id text,
  p_required_qty int,
  p_available_qty int,
  p_affected_population int default null,
  p_severity numeric default null,
  p_vulnerability numeric default null,
  p_accessible boolean default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_village villages%rowtype;
  v_req     requirements%rowtype;
begin
  if not exists (select 1 from profiles
                 where id = p_actor and verified
                   and (role = 'government' or (role = 'village_rep' and village_id = p_village_id))) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;

  if p_required_qty is null or p_required_qty < 0 or p_available_qty is null or p_available_qty < 0 then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_QUANTITY');
  end if;

  if (p_severity is not null and (p_severity < 0 or p_severity > 1))
     or (p_vulnerability is not null and (p_vulnerability < 0 or p_vulnerability > 1)) then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_INPUT');
  end if;

  -- Lock order: villages -> requirements
  select * into v_village from villages where id = p_village_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;

  if not exists (select 1 from resources where id = p_resource_id) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;

  if p_affected_population is not null and (p_affected_population < 0 or p_affected_population > v_village.population) then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_AFFECTED_POPULATION',
                              'population', v_village.population);
  end if;

  select * into v_req from requirements
   where village_id = p_village_id and resource_id = p_resource_id for update;

  if p_affected_population is not null or p_severity is not null
     or p_vulnerability is not null or p_accessible is not null then
    update villages
       set affected_population = coalesce(p_affected_population, affected_population),
           severity            = coalesce(p_severity, severity),
           vulnerability       = coalesce(p_vulnerability, vulnerability),
           accessible          = coalesce(p_accessible, accessible),
           updated_at          = now()
     where id = p_village_id;
  end if;

  -- Never overwrite incoming_qty; only atomic shipment/transfer RPCs manage incoming stock.
  insert into requirements (village_id, resource_id, required_qty, available_qty, incoming_qty, updated_at)
  values (p_village_id, p_resource_id, p_required_qty, p_available_qty, 0, now())
  on conflict (village_id, resource_id) do update
    set required_qty  = excluded.required_qty,
        available_qty = excluded.available_qty,
        updated_at    = now()
  returning * into v_req;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'requirements_updated', 'village', p_village_id,
          jsonb_build_object('resource_id', p_resource_id,
                             'required_qty', p_required_qty,
                             'available_qty', p_available_qty,
                             'affected_population', p_affected_population,
                             'severity', p_severity,
                             'vulnerability', p_vulnerability,
                             'accessible', p_accessible));

  return jsonb_build_object(
    'ok', true,
    'village_id', p_village_id,
    'resource_id', p_resource_id,
    'requirement', to_jsonb(v_req)
  );
end $$;

-- ===== Atomic NGO inventory update =====
create or replace function update_ngo_inventory(
  p_actor uuid,
  p_ngo_id text,
  p_resource_id text,
  p_available_qty int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_inv      inventory%rowtype;
  v_prev_qty int;
begin
  if not exists (select 1 from profiles
                 where id = p_actor and role = 'ngo' and ngo_id = p_ngo_id and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;

  if p_available_qty is null or p_available_qty < 0 then
    return jsonb_build_object('ok', false, 'reason', 'INVALID_QUANTITY');
  end if;

  if not exists (select 1 from resources where id = p_resource_id) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;

  select * into v_inv from inventory
   where ngo_id = p_ngo_id and resource_id = p_resource_id for update;
  v_prev_qty := coalesce(v_inv.available_qty, 0);

  insert into inventory (ngo_id, resource_id, available_qty, updated_at)
  values (p_ngo_id, p_resource_id, p_available_qty, now())
  on conflict (ngo_id, resource_id) do update
    set available_qty = excluded.available_qty,
        updated_at    = now()
  returning * into v_inv;

  insert into audit_logs (user_id, action, reference_type, reference_id, details)
  values (p_actor, 'inventory_updated', 'ngo', p_ngo_id,
          jsonb_build_object('resource_id', p_resource_id,
                             'available_qty', p_available_qty,
                             'previous_qty', v_prev_qty));

  return jsonb_build_object(
    'ok', true,
    'ngo_id', p_ngo_id,
    'resource_id', p_resource_id,
    'available_qty', p_available_qty,
    'inventory', to_jsonb(v_inv)
  );
end $$;

-- ===== Controlled demo reset (government only) =====
create or replace function reset_demo(p_actor uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from profiles where id = p_actor and role = 'government' and verified) then
    return jsonb_build_object('ok', false, 'reason', 'NOT_AUTHORIZED');
  end if;

  delete from shipments;
  delete from transfers;
  delete from audit_logs;
  perform setval(pg_get_serial_sequence('shipments', 'id'), 1, false);
  perform setval(pg_get_serial_sequence('transfers', 'id'), 1, false);
  perform setval(pg_get_serial_sequence('audit_logs', 'id'), 1, false);

  update villages
     set affected_population = case id
           when 'village-a' then 1000
           when 'village-b' then  800
           when 'village-c' then 1500
           when 'village-d' then 1000
           when 'village-e' then  700
         end,
         severity = case id
           when 'village-a' then 0.40
           when 'village-b' then 0.40
           when 'village-c' then 0.70
           when 'village-d' then 0.90
           when 'village-e' then 0.80
         end,
         vulnerability = case id
           when 'village-a' then 0.30
           when 'village-b' then 0.30
           when 'village-c' then 0.50
           when 'village-d' then 0.70
           when 'village-e' then 0.60
         end,
         accessible       = true,
         last_delivery_at = null,
         updated_at       = now()
   where id in ('village-a', 'village-b', 'village-c', 'village-d', 'village-e');

  delete from requirements;
  insert into requirements (village_id, resource_id, required_qty, available_qty, incoming_qty) values
    ('village-a', 'food',   500, 1000, 0), ('village-b', 'food',   400, 800, 0),
    ('village-c', 'food',   600,  200, 0), ('village-d', 'food',   300,   0, 0),
    ('village-e', 'food',   200,    0, 0),
    ('village-a', 'water', 1000, 1000, 0), ('village-b', 'water',  800, 800, 0),
    ('village-c', 'water', 1200,  400, 0), ('village-d', 'water',  600,   0, 0),
    ('village-e', 'water',  400,    0, 0);

  delete from inventory;
  insert into inventory (ngo_id, resource_id, available_qty) values
    ('ngo-alpha', 'food', 300), ('ngo-alpha', 'water', 500),
    ('ngo-beta',  'food', 200), ('ngo-beta',  'water', 800),
    ('ngo-gamma', 'food', 400), ('ngo-gamma', 'water', 300);

  insert into audit_logs (user_id, action, reference_type, reference_id)
  values (p_actor, 'demo_reset', 'system', 'seed');

  return jsonb_build_object('ok', true);
end $$;

-- Browsers must not call these directly (they would spoof p_actor); only the backend may.
revoke execute on function reserve_shipment(uuid, text, text, text, int, timestamptz) from public, anon, authenticated;
revoke execute on function dispatch_shipment(uuid, bigint)                            from public, anon, authenticated;
revoke execute on function cancel_shipment(uuid, bigint)                              from public, anon, authenticated;
revoke execute on function confirm_delivery(uuid, bigint)                             from public, anon, authenticated;
revoke execute on function approve_transfer(uuid, text, text, text, int, text)        from public, anon, authenticated;
revoke execute on function confirm_transfer(uuid, bigint)                             from public, anon, authenticated;
revoke execute on function update_village_requirements(uuid, text, text, int, int, int, numeric, numeric, boolean) from public, anon, authenticated;
revoke execute on function update_ngo_inventory(uuid, text, text, int)                from public, anon, authenticated;
revoke execute on function reset_demo(uuid)                                         from public, anon, authenticated;

grant  execute on function reserve_shipment(uuid, text, text, text, int, timestamptz) to service_role;
grant  execute on function dispatch_shipment(uuid, bigint)                            to service_role;
grant  execute on function cancel_shipment(uuid, bigint)                              to service_role;
grant  execute on function confirm_delivery(uuid, bigint)                             to service_role;
grant  execute on function approve_transfer(uuid, text, text, text, int, text)        to service_role;
grant  execute on function confirm_transfer(uuid, bigint)                             to service_role;
grant  execute on function update_village_requirements(uuid, text, text, int, int, int, numeric, numeric, boolean) to service_role;
grant  execute on function update_ngo_inventory(uuid, text, text, int)                to service_role;
grant  execute on function reset_demo(uuid)                                         to service_role;
