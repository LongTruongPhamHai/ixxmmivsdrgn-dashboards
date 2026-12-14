-- Mục tiêu có "số năm ước tính" (vd 3–5 năm), và gộp nhóm learning vào career ("Career & Study").
alter table public.goals
  add column if not exists years_from smallint check (years_from between 0 and 50),
  add column if not exists years_to   smallint check (years_to between 0 and 50 and years_to >= years_from);
update public.goals set category = 'career' where category = 'learning';
