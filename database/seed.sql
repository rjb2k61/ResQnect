-- Simulated Assam-flood scenario (Morigaon district area). All data is fictional.
insert into resources (id, name, unit) values
  ('food', 'Food packets', 'packets'),
  ('water', 'Drinking water', 'litres'),
  ('medical', 'Medical kits', 'kits'),
  ('shelter', 'Shelter kits', 'kits')
on conflict (id) do nothing;

insert into ngos (id, name, contact, latitude, longitude) values
  ('ngo-alpha', 'Alpha Relief Trust',     'alpha@resqnect.demo', 26.14, 92.36),
  ('ngo-beta',  'Beta Humanitarian Aid',  'beta@resqnect.demo',  26.22, 92.50),
  ('ngo-gamma', 'Gamma Community Relief', 'gamma@resqnect.demo', 26.26, 92.25)
on conflict (id) do nothing;

insert into villages (id, name, population, affected_population, severity, vulnerability, latitude, longitude) values
  ('village-a', 'Village A', 2000, 1000, 0.40, 0.30, 26.18, 92.42),
  ('village-b', 'Village B', 1800,  800, 0.40, 0.30, 26.27, 92.28),
  ('village-c', 'Village C', 2500, 1500, 0.70, 0.50, 26.24, 92.31),
  ('village-d', 'Village D', 1200, 1000, 0.90, 0.70, 26.15, 92.38),
  ('village-e', 'Village E',  900,  700, 0.80, 0.60, 26.20, 92.47)
on conflict (id) do nothing;

insert into requirements (village_id, resource_id, required_qty, available_qty) values
  ('village-a', 'food',   500, 1000), ('village-b', 'food',   400, 800),
  ('village-c', 'food',   600,  200), ('village-d', 'food',   300,   0),
  ('village-e', 'food',   200,    0),
  ('village-a', 'water', 1000, 1000), ('village-b', 'water',  800, 800),
  ('village-c', 'water', 1200,  400), ('village-d', 'water',  600,   0),
  ('village-e', 'water',  400,    0)
on conflict (village_id, resource_id) do nothing;

insert into inventory (ngo_id, resource_id, available_qty) values
  ('ngo-alpha', 'food', 300), ('ngo-alpha', 'water', 500),
  ('ngo-beta',  'food', 200), ('ngo-beta',  'water', 800),
  ('ngo-gamma', 'food', 400), ('ngo-gamma', 'water', 300)
on conflict (ngo_id, resource_id) do nothing;

-- Demo accounts: create them first in Supabase -> Authentication -> Users -> Add user
-- (tick "Auto Confirm User"), then link them to roles here.
insert into profiles (id, full_name, role, ngo_id, village_id, verified)
select u.id, x.full_name, x.role::user_role, x.ngo_id, x.village_id, true
from auth.users u
join (values
  ('gov@resqnect.demo',   'District Control Room', 'government',  null,        null),
  ('alpha@resqnect.demo', 'Alpha Operator',        'ngo',         'ngo-alpha', null),
  ('beta@resqnect.demo',  'Beta Operator',         'ngo',         'ngo-beta',  null),
  ('gamma@resqnect.demo', 'Gamma Operator',        'ngo',         'ngo-gamma', null),
  ('repc@resqnect.demo',  'Village C Rep',         'village_rep', null,        'village-c'),
  ('repd@resqnect.demo',  'Village D Rep',         'village_rep', null,        'village-d'),
  ('repe@resqnect.demo',  'Village E Rep',         'village_rep', null,        'village-e')
) as x (email, full_name, role, ngo_id, village_id) on x.email = u.email
on conflict (id) do nothing;
