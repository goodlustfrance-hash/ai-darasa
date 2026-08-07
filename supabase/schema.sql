-- ============================================================
-- AI Darasa — Schéma PostgreSQL (Supabase)
-- À exécuter dans le SQL Editor de votre projet Supabase.
-- ============================================================

create extension if not exists "uuid-ossp";

-- ---------- Organisations (multi-tenant / marque blanche) ----------
create table if not exists organizations (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  logo_url text,
  primary_color text not null default '#8b5cf6',
  secondary_color text not null default '#06b6d4',
  domain text unique,          -- domaine autorisé pour l'embed iframe
  created_at timestamptz not null default now()
);

-- ---------- Utilisateurs (liés à auth.users) ----------
create type user_role as enum ('SUPER_ADMIN', 'PRO_ADMIN', 'STUDENT');

create table if not exists users (
  id uuid primary key references auth.users(id) on delete cascade,
  org_id uuid references organizations(id) on delete set null,
  role user_role not null default 'STUDENT',
  email text not null unique,
  name text not null,
  avatar_url text,
  created_at timestamptz not null default now()
);

-- ---------- Cours ----------
create table if not exists courses (
  id uuid primary key default uuid_generate_v4(),
  org_id uuid not null references organizations(id) on delete cascade,
  title text not null,
  description text not null default '',
  objectives jsonb not null default '[]',
  content_json jsonb not null default '{}',
  cover_gradient text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists modules (
  id uuid primary key default uuid_generate_v4(),
  course_id uuid not null references courses(id) on delete cascade,
  title text not null,
  "order" int not null default 0
);

create table if not exists lessons (
  id uuid primary key default uuid_generate_v4(),
  module_id uuid not null references modules(id) on delete cascade,
  title text not null,
  text_content text not null default '',
  audio_url text,                -- voix off Edge-TTS (Supabase Storage)
  subtitles_vtt_fr text,         -- sous-titres WebVTT français
  subtitles_vtt_en text,         -- sous-titres WebVTT anglais
  blocks_json jsonb not null default '[]',
  attachments_json jsonb not null default '[]',  -- supports de cours téléchargeables
  "order" int not null default 0
);

create table if not exists quizzes (
  id uuid primary key default uuid_generate_v4(),
  lesson_id uuid references lessons(id) on delete cascade,
  module_id uuid references modules(id) on delete cascade,
  questions_json jsonb not null default '[]',
  check (lesson_id is not null or module_id is not null)
);

-- ---------- Inscriptions & progression ----------
create table if not exists enrollments (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  progress_percentage int not null default 0 check (progress_percentage between 0 and 100),
  completed_lesson_ids jsonb not null default '[]',
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, course_id)
);

-- ---------- Certificats ----------
create table if not exists certificates (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references users(id) on delete cascade,
  course_id uuid not null references courses(id) on delete cascade,
  issued_at timestamptz not null default now(),
  pdf_url text,
  unique (user_id, course_id)
);

-- ---------- Index ----------
create index if not exists idx_courses_org on courses(org_id);
create index if not exists idx_modules_course on modules(course_id, "order");
create index if not exists idx_lessons_module on lessons(module_id, "order");
create index if not exists idx_enrollments_user on enrollments(user_id);
create index if not exists idx_enrollments_course on enrollments(course_id);

-- ---------- Trigger : profil auto à l'inscription ----------
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.users (id, email, name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'role')::user_role, 'STUDENT')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================
-- Row Level Security (multi-tenant)
-- ============================================================
alter table organizations enable row level security;
alter table users enable row level security;
alter table courses enable row level security;
alter table modules enable row level security;
alter table lessons enable row level security;
alter table quizzes enable row level security;
alter table enrollments enable row level security;
alter table certificates enable row level security;

-- Helpers
create or replace function current_role_of() returns user_role
language sql stable security definer set search_path = public
as $$ select role from users where id = auth.uid() $$;

create or replace function current_org_of() returns uuid
language sql stable security definer set search_path = public
as $$ select org_id from users where id = auth.uid() $$;

-- Super admin : accès total
create policy "super admin all orgs" on organizations
  for all using (current_role_of() = 'SUPER_ADMIN');
create policy "super admin all users" on users
  for all using (current_role_of() = 'SUPER_ADMIN');
create policy "super admin all courses" on courses
  for all using (current_role_of() = 'SUPER_ADMIN');

-- Chaque utilisateur voit / édite son profil
create policy "own profile read" on users
  for select using (id = auth.uid());
create policy "own profile update" on users
  for update using (id = auth.uid());

-- Membres : lecture de leur organisation
create policy "org members read org" on organizations
  for select using (id = current_org_of());

-- PRO_ADMIN : gestion de son organisation et de ses cours
create policy "pro admin update org" on organizations
  for update using (id = current_org_of() and current_role_of() = 'PRO_ADMIN');
create policy "pro admin manage courses" on courses
  for all using (org_id = current_org_of() and current_role_of() = 'PRO_ADMIN');
create policy "pro admin manage modules" on modules
  for all using (
    exists (
      select 1 from courses c
      where c.id = course_id
        and c.org_id = current_org_of()
        and current_role_of() = 'PRO_ADMIN'
    )
  );
create policy "pro admin manage lessons" on lessons
  for all using (
    exists (
      select 1 from modules m join courses c on c.id = m.course_id
      where m.id = module_id
        and c.org_id = current_org_of()
        and current_role_of() = 'PRO_ADMIN'
    )
  );

-- Étudiants : lecture des cours publiés de leur organisation
create policy "students read published courses" on courses
  for select using (is_published and org_id = current_org_of());
create policy "students read modules" on modules
  for select using (
    exists (
      select 1 from courses c
      where c.id = course_id and c.is_published and c.org_id = current_org_of()
    )
  );
create policy "students read lessons" on lessons
  for select using (
    exists (
      select 1 from modules m join courses c on c.id = m.course_id
      where m.id = module_id and c.is_published and c.org_id = current_org_of()
    )
  );
create policy "students read quizzes" on quizzes
  for select using (true);

-- Progression : chacun gère la sienne
create policy "own enrollments" on enrollments
  for all using (user_id = auth.uid());
create policy "own certificates" on certificates
  for all using (user_id = auth.uid());

-- ---------- Storage (logos, audios, documents) ----------
insert into storage.buckets (id, name, public)
values ('branding', 'branding', true), ('course-media', 'course-media', true)
on conflict (id) do nothing;
