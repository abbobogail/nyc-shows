-- Who's got tickets? database. Paste this whole file into Supabase > SQL Editor and press Run.
-- Safe to run again: it never deletes anyone's plans. It doesn't touch Crate Debate's tables (those start with cd_).
--
-- The website can't touch these tables directly. Everything goes through the wg_ functions at the
-- bottom, which check the sign-in token and only return what your group is allowed to see.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$ begin create extension if not exists http with schema extensions;  -- lets iPhones look up music
exception when others then raise notice 'http extension not available: %', sqlerrm; end $$;

create table if not exists wg_people (
  id uuid primary key default gen_random_uuid(),
  name text not null, avatar text not null, color text not null,
  pin_hash text,                       -- empty until someone copied from the old site sets a PIN
  fails int not null default 0, locked_until timestamptz,
  home_group uuid,                     -- the group they first joined; only its owner can reset their PIN
  old_id text unique,
  created_at timestamptz not null default now()
);
create table if not exists wg_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null, emoji text not null default '🎟️', note text not null default '',
  code text not null unique,
  owner uuid references wg_people on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists wg_members (
  group_id uuid not null references wg_groups on delete cascade,
  person_id uuid not null references wg_people on delete cascade,
  share boolean not null default true, -- false hides everything but their name and avatar from this group
  joined_at timestamptz not null default now(),
  primary key (group_id, person_id)
);
create index if not exists wg_members_person on wg_members (person_id);
create table if not exists wg_sessions (
  token_hash text primary key,
  person_id uuid not null references wg_people on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists wg_plans (
  person_id uuid not null references wg_people on delete cascade,
  show_id text not null, status text not null check (status in ('interested', 'going')),
  show jsonb, updated_at timestamptz not null default now(),
  primary key (person_id, show_id)
);
create table if not exists wg_about (
  person_id uuid primary key references wg_people on delete cascade,
  venue text not null default '', genres text not null default '', bio text not null default ''
);
create table if not exists wg_ratings (
  person_id uuid not null references wg_people on delete cascade,
  show_id text not null, stars int not null check (stars between 1 and 5), note text not null default '',
  primary key (person_id, show_id)
);
create table if not exists wg_music (
  person_id uuid not null references wg_people on delete cascade,
  artist_id text not null, artist text not null, item_id text not null, title text not null,
  album_id text not null default '', art text not null default '',
  rating text not null check (rating in ('love', 'like', 'meh', 'never')),
  updated_at timestamptz not null default now(),
  primary key (person_id, artist_id, item_id)
);
create index if not exists wg_music_artist on wg_music (artist_id);
create table if not exists wg_fests (
  person_id uuid not null references wg_people on delete cascade,
  fest_id text not null, name text not null, start_on date not null, end_on date not null,
  primary key (person_id, fest_id)
);
create table if not exists wg_extras (     -- who has a spare ticket
  person_id uuid not null references wg_people on delete cascade,
  show_id text not null, show jsonb, updated_at timestamptz not null default now(),
  primary key (person_id, show_id)
);
create table if not exists wg_lookups (key text primary key, data jsonb not null, at timestamptz not null default now());
create table if not exists wg_loads (id bigint generated always as identity primary key, chunk text not null);

do $$ declare t text; begin
  foreach t in array array['people','groups','members','sessions','plans','about','ratings','music','fests','extras','lookups','loads'] loop
    execute format('alter table wg_%I enable row level security', t);
    execute format('revoke all on wg_%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------- internal helpers (the website can't call these) ----------
create or replace function wg_hash(t text) returns text language sql immutable set search_path = public, extensions, pg_temp as
$$ select encode(digest(coalesce(t, ''), 'sha256'), 'hex') $$;

create or replace function wg_who(p_token text) returns uuid language sql stable security definer set search_path = public, extensions, pg_temp as
$$ select person_id from wg_sessions where token_hash = wg_hash(p_token) $$;

create or replace function wg_session(p uuid) returns text language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare t text := encode(gen_random_bytes(24), 'hex');
begin insert into wg_sessions (token_hash, person_id) values (wg_hash(t), p); return t; end $$;

-- 10 characters with no look-alikes, so codes can't be guessed and can be read out loud
create or replace function wg_code() returns text language sql volatile set search_path = public, extensions, pg_temp as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(gen_random_bytes(1), 0) % 31, 1), '') from generate_series(1, 10) $$;

create or replace function wg_text(t text, n int) returns text language sql immutable as
$$ select left(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:]]+', ' ', 'g')), n) $$;

create or replace function wg_no(t text) returns jsonb language sql immutable as $$ select jsonb_build_object('error', t) $$;

create or replace function wg_showid(t text) returns boolean language sql immutable as
$$ select coalesce(t ~ '^\d{4}-\d\d-\d\d[^[:space:]<>=+@''"]{1,150}$', false) $$;

create or replace function wg_show(p jsonb, p_id text) returns jsonb language sql immutable as $$
  select case when p is null or p->>'id' is distinct from p_id then null else jsonb_build_object(
    'id', p_id, 'date', left(p_id, 10), 'title', wg_text(p->>'title', 200), 'lineup', wg_text(p->>'lineup', 300),
    'venue', wg_text(p->>'venue', 80), 'genre', wg_text(p->>'genre', 40), 'kind', case when p->>'kind' = 'club' then 'club' else 'concert' end,
    'url', case when p->>'url' ~ '^https://[^[:space:]"''<>]+$' then left(p->>'url', 500) else '' end) end $$;

-- Checks a new name, avatar and PIN. Returns what's wrong, or null.
create or replace function wg_bad(p_name text, p_avatar text, p_color text, p_pin text) returns text language sql immutable as $$
  select case when char_length(wg_text(p_name, 100)) not between 1 and 24 then 'Pick a name up to 24 characters long.'
    when char_length(coalesce(p_avatar, '')) not between 1 and 8 then 'Pick an avatar.'
    when coalesce(p_color, '') !~ '^#[0-9A-Fa-f]{6}$' then 'Pick an avatar.'
    when coalesce(p_pin, '') !~ '^[0-9]{4}$' then 'Your PIN needs to be 4 digits.' end $$;

create or replace function wg_named(p_group uuid, p_name text, p_not uuid) returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from wg_members m join wg_people p on p.id = m.person_id
    where m.group_id = p_group and lower(p.name) = lower(wg_text(p_name, 24)) and p.id is distinct from p_not) $$;

-- What one person sees in one group. Anyone who isn't sharing with this group shows up as a name and avatar only.
create or replace function wg_view(me uuid, p_group uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g uuid; vis uuid[];
begin
  select group_id into g from wg_members where person_id = me and group_id = p_group;
  if g is null then select group_id into g from wg_members where person_id = me order by joined_at limit 1; end if;
  select coalesce(array_agg(person_id), array[]::uuid[]) into vis from wg_members where group_id = g and (share or person_id = me);
  vis := array_append(vis, me);
  return jsonb_build_object(
    'me', me, 'group', g,
    'groups', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'emoji', x.emoji, 'note', x.note, 'code', x.code,
        'own', x.owner = me, 'share', m.share, 'n', (select count(*) from wg_members c where c.group_id = x.id)) order by m.joined_at)
      from wg_members m join wg_groups x on x.id = m.group_id where m.person_id = me), '[]'),
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar, 'color', p.color, 'hid', not coalesce(m.share, true),
        'owner', p.id = (select owner from wg_groups where id = g),
        'reset', me = (select owner from wg_groups where id = g) and p.home_group = g and p.id <> me) order by p.created_at)
      from wg_people p left join wg_members m on m.person_id = p.id and m.group_id = g where m.person_id is not null or p.id = me), '[]'),
    'plans', coalesce((select jsonb_agg(jsonb_build_object('p', person_id, 's', show_id, 'st', status)) from wg_plans where person_id = any(vis)), '[]'),
    'past', coalesce((select jsonb_agg(show) from (select distinct on (show_id) show from (select show_id, show, updated_at from wg_plans where person_id = any(vis) and show is not null
      union all select show_id, show, updated_at from wg_extras where person_id = any(vis) and show is not null) u order by show_id, updated_at) s), '[]'),
    'about', coalesce((select jsonb_agg(jsonb_build_object('p', person_id, 'venue', venue, 'genres', genres, 'bio', bio)) from wg_about where person_id = any(vis)), '[]'),
    'ratings', coalesce((select jsonb_agg(jsonb_build_object('p', person_id, 's', show_id, 'n', stars, 'note', note)) from wg_ratings where person_id = any(vis)), '[]'),
    'extras', coalesce((select jsonb_agg(jsonb_build_object('p', person_id, 's', show_id)) from wg_extras where person_id = any(vis)), '[]'),
    'fests', coalesce((select jsonb_agg(jsonb_build_object('p', person_id, 'i', fest_id, 'n', name, 'a', start_on, 'b', end_on)) from wg_fests where person_id = any(vis)), '[]'));
end $$;

create or replace function wg_songs(me uuid, p_group uuid, p_artist text) returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('p', x.person_id, 'a', x.artist, 'i', x.item_id, 't', x.title, 'al', x.album_id, 'art', x.art, 'r', x.rating)), '[]')
  from wg_music x where x.artist_id = p_artist and (x.person_id = me or exists (select 1 from wg_members a join wg_members b on b.group_id = a.group_id
    where a.person_id = me and a.group_id = p_group and b.person_id = x.person_id and b.share)) $$;

-- ---------- what the website can call ----------
-- 1. What an invite link shows: the group's name, and who's in it, so people can find their avatar.
create or replace function wg_peek(p_code text) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare g wg_groups;
begin
  select * into g from wg_groups where code = lower(btrim(coalesce(p_code, '')));
  if not found then perform pg_sleep(0.5); return wg_no('That invite link doesn''t work any more. Ask for a new one.'); end if;
  return jsonb_build_object('id', g.id, 'name', g.name, 'emoji', g.emoji, 'code', g.code,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar, 'color', p.color, 'open', p.pin_hash is null) order by p.name)
      from wg_members m join wg_people p on p.id = m.person_id where m.group_id = g.id), '[]'));
end $$;

-- 2. Make a profile. Needs an invite, so strangers can't sign up.
create or replace function wg_join(p_code text, p_name text, p_avatar text, p_color text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare g uuid; bad text := wg_bad(p_name, p_avatar, p_color, p_pin); v uuid;
begin
  select id into g from wg_groups where code = lower(btrim(coalesce(p_code, ''))) for update;
  if g is null then perform pg_sleep(0.5); return wg_no('That invite link doesn''t work any more. Ask for a new one.'); end if;
  if bad is not null then return wg_no(bad); end if;
  if wg_named(g, p_name, null) then return wg_no('Someone in this group has that name. If it''s you, tap your avatar instead.'); end if;
  if (select count(*) from wg_members where group_id = g) >= 100 then return wg_no('This group is full.'); end if;
  insert into wg_people (name, avatar, color, pin_hash, home_group) values (wg_text(p_name, 24), p_avatar, p_color, crypt(p_pin, gen_salt('bf', 8)), g) returning id into v;
  insert into wg_members (group_id, person_id) values (g, v);
  return jsonb_build_object('token', wg_session(v), 'state', wg_view(v, g));
end $$;

-- 3. Sign in on another device. Five wrong PINs locks that avatar for 15 minutes.
--    People copied from the old site have no PIN yet, so the first one they enter becomes theirs.
create or replace function wg_login(p_code text, p_person uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare v wg_people; g uuid;
begin
  select m.group_id into g from wg_groups x join wg_members m on m.group_id = x.id where x.code = lower(btrim(coalesce(p_code, ''))) and m.person_id = p_person;
  if g is null then perform pg_sleep(0.5); return wg_no('That avatar isn''t in this group any more.'); end if;
  select * into v from wg_people where id = p_person for update;
  if v.locked_until > now() then return wg_no('Too many wrong PINs. Try again in 15 minutes.'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then return wg_no('Your PIN is 4 digits.'); end if;
  if v.pin_hash is null then
    update wg_people set pin_hash = crypt(p_pin, gen_salt('bf', 8)) where id = v.id;
  elsif v.pin_hash <> crypt(p_pin, v.pin_hash) then
    update wg_people set fails = case when fails >= 4 then 0 else fails + 1 end,
      locked_until = case when fails >= 4 then now() + interval '15 minutes' end where id = v.id;
    return wg_no('Wrong PIN.');
  else update wg_people set fails = 0, locked_until = null where id = v.id; end if;
  return jsonb_build_object('token', wg_session(v.id), 'state', wg_view(v.id, g));
end $$;

-- 4. Everything the site shows for the group you're looking at.
create or replace function wg_state(p_token text, p_group uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := wg_who(p_token);
begin
  if me is null then return wg_no('Please sign in again.') || '{"signedOut":true}'; end if;
  return wg_view(me, p_group);
end $$;

-- 5. Every change. The token decides whose data it touches.
create or replace function wg_act(p_token text, p_group uuid, p_action text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare me uuid := wg_who(p_token); g wg_groups; v uuid; it jsonb; t text; n int; more jsonb := '{}'; go uuid := p_group;
begin
  if me is null then return wg_no('Please sign in again.') || '{"signedOut":true}'; end if;
  if pg_column_size(p) > 200000 then return wg_no('That''s too much to save at once.'); end if;
  perform 1 from wg_people where id = me for update; -- one change at a time per person

  if p_action = 'plan' then
    if not wg_showid(p->>'show') then return wg_no('Unknown show.'); end if;
    if p->>'status' in ('interested', 'going') then
      if (select count(*) from wg_plans where person_id = me) >= 2000 then return wg_no('That''s a lot of shows. Remove a few first.'); end if;
      insert into wg_plans (person_id, show_id, status, show) values (me, p->>'show', p->>'status', wg_show(p->'info', p->>'show'))
        on conflict (person_id, show_id) do update set status = excluded.status, show = coalesce(excluded.show, wg_plans.show), updated_at = now();
    else delete from wg_plans where person_id = me and show_id = p->>'show'; end if;

  elsif p_action = 'extra' then
    if not wg_showid(p->>'show') then return wg_no('Unknown show.'); end if;
    if coalesce((p->>'on')::boolean, false) then
      if (select count(*) from wg_extras where person_id = me) >= 200 then return wg_no('That''s a lot of extra tickets. Remove a few first.'); end if;
      insert into wg_extras (person_id, show_id, show) values (me, p->>'show', wg_show(p->'info', p->>'show'))
        on conflict (person_id, show_id) do update set show = coalesce(excluded.show, wg_extras.show), updated_at = now();
    else delete from wg_extras where person_id = me and show_id = p->>'show'; end if;

  elsif p_action = 'about' then
    insert into wg_about values (me, wg_text(p->>'venue', 80), wg_text(p->>'genres', 200), wg_text(p->>'bio', 280))
      on conflict (person_id) do update set venue = excluded.venue, genres = excluded.genres, bio = excluded.bio;

  elsif p_action = 'rate' then
    if not exists (select 1 from wg_plans where person_id = me and show_id = p->>'show' and status = 'going') then return wg_no('Only shows you marked Going can be rated.'); end if;
    if p->>'stars' ~ '^[1-5]$' then
      insert into wg_ratings values (me, p->>'show', (p->>'stars')::int, wg_text(p->>'note', 280))
        on conflict (person_id, show_id) do update set stars = excluded.stars, note = excluded.note;
    else delete from wg_ratings where person_id = me and show_id = p->>'show'; end if;

  elsif p_action = 'fest' then
    if coalesce(p->>'i', '') !~ '^[^[:space:]<>=+@''"]{1,90}$' then return wg_no('Unknown festival.'); end if;
    if coalesce((p->>'on')::boolean, false) then
      if coalesce(p->>'a', '') !~ '^\d{4}-\d\d-\d\d$' or coalesce(p->>'b', '') !~ '^\d{4}-\d\d-\d\d$' or wg_text(p->>'n', 60) = '' then return wg_no('Add a name and both dates.'); end if;
      begin n := (p->>'b')::date - (p->>'a')::date; exception when others then return wg_no('Check the dates.'); end;
      if n not between 0 and 31 then return wg_no('Check the dates.'); end if;
      if (select count(*) from wg_fests where person_id = me) >= 60 then return wg_no('That''s a lot of festivals. Remove one first.'); end if;
      insert into wg_fests values (me, p->>'i', wg_text(p->>'n', 60), (p->>'a')::date, (p->>'b')::date)
        on conflict (person_id, fest_id) do update set name = excluded.name, start_on = excluded.start_on, end_on = excluded.end_on;
    else delete from wg_fests where person_id = me and fest_id = p->>'i'; end if;

  elsif p_action = 'music' then
    if coalesce(p->>'artist', '') !~ '^\d{1,15}$' or jsonb_typeof(p->'items') is distinct from 'array' then return wg_no('Unknown artist.'); end if;
    for it in select * from jsonb_array_elements(p->'items') limit 100 loop
      continue when coalesce(it->>'i', '') !~ '^[as]:[^<>=]{1,255}' or char_length(it->>'i') > 290;
      if it->>'r' in ('love', 'like', 'meh', 'never') then
        insert into wg_music values (me, p->>'artist', wg_text(p->>'name', 120), it->>'i', wg_text(it->>'t', 200),
          case when it->>'al' like 'a:%' then left(it->>'al', 290) else '' end,
          case when it->>'art' ~ '^https://[A-Za-z0-9_.-]+\.mzstatic\.com/[^[:space:]"''<>()]+$' then left(it->>'art', 500) else '' end, it->>'r', now())
          on conflict (person_id, artist_id, item_id) do update set rating = excluded.rating, title = excluded.title, album_id = excluded.album_id, art = excluded.art, updated_at = now();
      else delete from wg_music where person_id = me and artist_id = p->>'artist' and item_id = it->>'i'; end if;
    end loop;
    return jsonb_build_object('music', wg_songs(me, p_group, p->>'artist'));

  elsif p_action = 'profile' then
    t := wg_bad(p->>'name', p->>'avatar', p->>'color', '0000');
    if t is not null then return wg_no(t); end if;
    if exists (select 1 from wg_members m where m.person_id = me and wg_named(m.group_id, p->>'name', me)) then return wg_no('Someone in one of your groups has that name.'); end if;
    update wg_people set name = wg_text(p->>'name', 24), avatar = p->>'avatar', color = p->>'color' where id = me;
  elsif p_action = 'pin' then
    if coalesce(p->>'pin', '') !~ '^[0-9]{4}$' then return wg_no('Your PIN needs to be 4 digits.'); end if;
    update wg_people set pin_hash = crypt(p->>'pin', gen_salt('bf', 8)), fails = 0, locked_until = null where id = me;
    delete from wg_sessions where person_id = me and token_hash <> wg_hash(p_token); -- signs out other devices
  elsif p_action = 'signOut' then
    delete from wg_sessions where token_hash = wg_hash(p_token); return '{"ok":true}';

  elsif p_action = 'joinGroup' then
    select * into g from wg_groups where code = lower(btrim(coalesce(p->>'code', ''))) for update;
    if not found then return wg_no('That invite link doesn''t work any more. Ask for a new one.'); end if;
    if not exists (select 1 from wg_members where group_id = g.id and person_id = me) then
      if (select count(*) from wg_members where group_id = g.id) >= 100 then return wg_no('This group is full.'); end if;
      if (select count(*) from wg_members where person_id = me) >= 20 then return wg_no('You''re in 20 groups already. Leave one first.'); end if;
      insert into wg_members (group_id, person_id, share) values (g.id, me, coalesce((p->>'share')::boolean, true));
    end if;
    go := g.id;
  elsif p_action = 'newGroup' then
    if char_length(wg_text(p->>'name', 100)) not between 1 and 30 then return wg_no('Pick a group name up to 30 characters long.'); end if;
    if (select count(*) from wg_members where person_id = me) >= 20 then return wg_no('You''re in 20 groups already. Leave one first.'); end if;
    insert into wg_groups (name, emoji, code, owner) values (wg_text(p->>'name', 30), coalesce(nullif(left(p->>'emoji', 8), ''), '🎟️'), wg_code(), me) returning id into go;
    insert into wg_members (group_id, person_id) values (go, me);
  elsif p_action = 'share' then
    update wg_members set share = coalesce((p->>'on')::boolean, true) where person_id = me and group_id = (p->>'group')::uuid;
  elsif p_action = 'leave' then
    select * into g from wg_groups where id = (p->>'group')::uuid for update;
    if not exists (select 1 from wg_members where group_id = g.id and person_id = me) then return wg_no('You''re not in that group.'); end if;
    if (select count(*) from wg_members where person_id = me) < 2 then return wg_no('This is your only group, so you can''t leave it. Start or join another one first.'); end if;
    delete from wg_members where group_id = g.id and person_id = me;
    select person_id into v from wg_members where group_id = g.id order by joined_at limit 1;
    if v is null then delete from wg_groups where id = g.id; elsif g.owner = me then update wg_groups set owner = v where id = g.id; end if;
    go := null;

  elsif p_action in ('editGroup', 'newCode', 'remove', 'resetPin') then -- only the group's owner
    select * into g from wg_groups where id = (p->>'group')::uuid and owner = me for update;
    if not found then return wg_no('Only the group''s owner can do that.'); end if;
    v := nullif(p->>'person', '')::uuid;
    if p_action = 'editGroup' then
      if char_length(wg_text(p->>'name', 100)) not between 1 and 30 then return wg_no('Pick a group name up to 30 characters long.'); end if;
      update wg_groups set name = wg_text(p->>'name', 30), emoji = coalesce(nullif(left(p->>'emoji', 8), ''), emoji), note = wg_text(p->>'note', 140) where id = g.id;
    elsif p_action = 'newCode' then update wg_groups set code = wg_code() where id = g.id;
    elsif v = me or not exists (select 1 from wg_members where group_id = g.id and person_id = v) then return wg_no('They''re not in this group.');
    elsif p_action = 'remove' then
      delete from wg_members where group_id = g.id and person_id = v;
      update wg_groups set code = wg_code() where id = g.id; -- so the old link can't be used to come back
    else
      -- Only the owner of the group they first joined can do this, so nobody can start a group to take over a profile.
      if not exists (select 1 from wg_people where id = v and home_group = g.id) then return wg_no('They joined through another group, so its owner has to reset their PIN.'); end if;
      t := lpad((('x' || encode(gen_random_bytes(3), 'hex'))::bit(24)::int % 10000)::text, 4, '0');
      update wg_people set pin_hash = crypt(t, gen_salt('bf', 8)), fails = 0, locked_until = null where id = v;
      delete from wg_sessions where person_id = v;
      more := jsonb_build_object('pin', t);
    end if;
  else return wg_no('Unknown action.'); end if;
  return wg_view(me, go) || more;
end $$;

-- 6. Music ratings for one artist, or the albums one person loves. Only from people sharing with this group.
create or replace function wg_ears(p_token text, p_group uuid, p_artist text, p_person uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare me uuid := wg_who(p_token);
begin
  if me is null then return wg_no('Please sign in again.') || '{"signedOut":true}'; end if;
  if p_artist is not null then return jsonb_build_object('music', wg_songs(me, p_group, p_artist)); end if;
  if p_person <> me and not exists (select 1 from wg_members a join wg_members b on b.group_id = a.group_id where a.person_id = me and a.group_id = p_group and b.person_id = p_person and b.share)
    then return '{"music":[]}'; end if;
  return jsonb_build_object('music', coalesce((select jsonb_agg(jsonb_build_object('a', artist, 't', title, 'art', art) order by updated_at)
    from (select * from wg_music where person_id = p_person and rating = 'love' and item_id like 'a:%' order by updated_at desc limit 24) x), '[]'));
end $$;

-- 7. Looks music up at Apple for phones, which Apple won't always answer directly. Answers are kept for a day.
create or replace function wg_lookup(p_token text, p_path text, p jsonb) returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare q text; k text; d jsonb; s int; c text;
begin
  if wg_who(p_token) is null then return wg_no('Please sign in again.') || '{"signedOut":true}'; end if;
  if p_path not in ('search', 'lookup') then return wg_no('Unknown lookup.'); end if;
  select string_agg(x || '=' || urlencode(left(p->>x, 100)), '&' order by x) into q from unnest(array['country','term','media','entity','limit','id']) x where p->>x is not null;
  k := wg_hash(p_path || '?' || q);
  select data into d from wg_lookups where key = k and at > now() - interval '1 day';
  if d is not null then return jsonb_build_object('results', d); end if;
  begin
    perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '2500');
    select status, content into s, c from http_get('https://itunes.apple.com/' || p_path || '?' || q);
  exception when others then return wg_no('Apple didn''t answer (' || left(sqlerrm, 80) || ')'); end;
  if s <> 200 then return wg_no('Apple answered ' || s); end if;
  select coalesce(jsonb_agg((select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each(r) e where e.key in ('wrapperType','kind','artistId','artistName','collectionId',
    'collectionName','artworkUrl100','primaryGenreName','releaseDate','trackCount','collectionViewUrl','trackId','trackName','trackTimeMillis','trackViewUrl'))), '[]')
    into d from jsonb_array_elements(c::jsonb->'results') r;
  delete from wg_lookups where at < now() - interval '1 day';
  insert into wg_lookups (key, data) values (k, d) on conflict (key) do update set data = excluded.data, at = now();
  return jsonb_build_object('results', d);
end $$;

-- ---------- copying the old site over (SQL Editor only) ----------
create or replace function wg_load(p text) returns text language sql security definer set search_path = public, pg_temp as
$$ insert into wg_loads (chunk) values (p) returning 'part ' || id $$;

create or replace function wg_finish() returns table ("Group" text, "Invite code" text, "Owner" text, "People" bigint, "Plans" bigint) language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare d jsonb; g uuid; r jsonb; v uuid;
begin
  select convert_from(decode(string_agg(chunk, '' order by id), 'base64'), 'UTF8')::jsonb into d from wg_loads;
  if d is null then raise exception 'Nothing to copy. Run the lines from the Move tab first.'; end if;
  select id into g from wg_groups order by created_at limit 1;
  if g is null then insert into wg_groups (name, emoji, note, code) values ('bassheads', '🔊', 'Want daily alerts when new concerts are announced? Reach out to Abbo to get on the listserv.', wg_code()) returning id into g; end if;
  for r in select * from jsonb_array_elements(d->'people') loop
    continue when coalesce(r->>'id', '') = '' or wg_text(r->>'name', 24) = '';
    insert into wg_people (name, avatar, color, home_group, old_id, created_at)
      values (wg_text(r->>'name', 24), coalesce(nullif(left(r->>'avatar', 8), ''), '🙂'), case when r->>'color' ~ '^#[0-9A-Fa-f]{6}$' then r->>'color' else '#dccbff' end, g, r->>'id',
        case when r->>'joined' ~ '^\d{4}-\d\d-\d\dT' then (r->>'joined')::timestamptz else now() end) on conflict (old_id) do nothing;
    insert into wg_members (group_id, person_id, joined_at) select g, id, created_at from wg_people where old_id = r->>'id' on conflict do nothing;
  end loop;
  insert into wg_plans (person_id, show_id, status, show)
    select p.id, x->>'s', x->>'st', (select wg_show(s, x->>'s') from jsonb_array_elements(d->'past') s where s->>'id' = x->>'s' limit 1)
    from jsonb_array_elements(d->'plans') x join wg_people p on p.old_id = x->>'p' where wg_showid(x->>'s') and x->>'st' in ('interested', 'going') on conflict do nothing;
  insert into wg_about select p.id, wg_text(x->>'venue', 80), wg_text(x->>'genres', 200), wg_text(x->>'bio', 280) from jsonb_array_elements(d->'about') x join wg_people p on p.old_id = x->>'p' on conflict do nothing;
  insert into wg_ratings select p.id, x->>'s', (x->>'n')::int, wg_text(x->>'note', 280) from jsonb_array_elements(d->'ratings') x join wg_people p on p.old_id = x->>'p' where x->>'n' ~ '^[1-5]$' on conflict do nothing;
  insert into wg_music select p.id, x->>'aid', x->>'a', x->>'i', x->>'t', coalesce(x->>'al', ''), coalesce(x->>'art', ''), x->>'r', now()
    from jsonb_array_elements(d->'music') x join wg_people p on p.old_id = x->>'p' where x->>'r' in ('love', 'like', 'meh', 'never') on conflict do nothing;
  insert into wg_fests select p.id, x->>'i', x->>'n', (x->>'a')::date, (x->>'b')::date from jsonb_array_elements(d->'fests') x join wg_people p on p.old_id = x->>'p' where x->>'a' ~ '^\d{4}-\d\d-\d\d$' and x->>'b' ~ '^\d{4}-\d\d-\d\d$' on conflict do nothing;
  insert into wg_extras (person_id, show_id, show)
    select p.id, x->>'s', (select wg_show(s, x->>'s') from jsonb_array_elements(d->'past') s where s->>'id' = x->>'s' limit 1)
    from jsonb_array_elements(coalesce(d->'extras', '[]')) x join wg_people p on p.old_id = x->>'p' where wg_showid(x->>'s') on conflict do nothing;
  update wg_groups set owner = (select person_id from wg_members where group_id = g order by joined_at limit 1) where id = g and owner is null;
  delete from wg_loads;
  return query select x.name, x.code, p.name, (select count(*) from wg_members m where m.group_id = x.id), (select count(*) from wg_plans) from wg_groups x left join wg_people p on p.id = x.owner where x.id = g;
end $$;

-- To hand the first group to someone else:  select wg_make_owner('Their name');
create or replace function wg_make_owner(p_name text) returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare g uuid; v uuid;
begin
  select id into g from wg_groups order by created_at limit 1;
  select p.id into v from wg_members m join wg_people p on p.id = m.person_id where m.group_id = g and lower(p.name) = lower(btrim(p_name));
  if v is null then return 'Nobody in the first group is called ' || p_name; end if;
  update wg_groups set owner = v where id = g; return p_name || ' now owns the first group.';
end $$;

-- ---------- lock it down ----------
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'wg\_%' loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function wg_peek(text), wg_join(text, text, text, text, text), wg_login(text, uuid, text), wg_state(text, uuid),
  wg_act(text, uuid, text, jsonb), wg_ears(text, uuid, text, uuid), wg_lookup(text, text, jsonb) to anon, authenticated;

select 'The database is ready.' as "Result";
