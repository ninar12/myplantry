-- Shared pantry: a user can join another user's pantry with an invite code.
-- pantry_items stay keyed by the owner's user_id; members read/write the owner's rows.
alter table public.users
  add column if not exists pantry_owner_id text references public.users(id) on delete set null,
  add column if not exists pantry_invite_code text unique;

create index if not exists users_pantry_owner_id_idx on public.users(pantry_owner_id);

-- Who added each item, so a shared pantry can show a name tag. Null for older items.
alter table public.pantry_items
  add column if not exists added_by text references public.users(id) on delete set null;

-- Join another user's pantry by invite code, in one transaction: tag existing items
-- with who added them, move the joiner's items into the shared pantry, and link them.
-- Returns 'ok' or a reason code the API turns into a friendly message.
create or replace function public.join_shared_pantry(p_user_id text, p_code text)
returns text
language plpgsql
as $$
declare
  v_owner public.users%rowtype;
  v_me public.users%rowtype;
  v_size int;
begin
  select * into v_owner from public.users
    where pantry_invite_code = upper(trim(p_code))
    for update;
  if not found then return 'not_found'; end if;
  if v_owner.id = p_user_id then return 'self'; end if;
  if v_owner.pantry_owner_id is not null then return 'not_found'; end if;

  select * into v_me from public.users where id = p_user_id for update;
  if not found then return 'not_found'; end if;
  if v_me.pantry_owner_id is not null then return 'already_member'; end if;
  if exists (select 1 from public.users where pantry_owner_id = p_user_id) then
    return 'has_members';
  end if;

  select count(*) + 1 into v_size from public.users where pantry_owner_id = v_owner.id;
  if v_size >= 5 then return 'full'; end if;

  update public.pantry_items set added_by = user_id
    where user_id in (v_owner.id, p_user_id) and added_by is null;
  update public.pantry_items set user_id = v_owner.id where user_id = p_user_id;
  update public.users set pantry_owner_id = v_owner.id, pantry_invite_code = null
    where id = p_user_id;
  return 'ok';
end;
$$;

revoke all on function public.join_shared_pantry(text, text) from public, anon, authenticated;
