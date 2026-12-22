-- "I cooked this" and a 1-5 star rating on saved recipes.
alter table public.saved_recipes
  add column if not exists cooked_count int not null default 0 check (cooked_count >= 0),
  add column if not exists last_cooked_at timestamptz,
  add column if not exists rating smallint check (rating between 1 and 5);
