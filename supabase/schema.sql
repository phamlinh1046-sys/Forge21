-- Chạy một lần trong Supabase: SQL Editor > New query > dán toàn bộ > Run.
-- Mọi đọc/ghi đi qua API của ứng dụng bằng service role, nên RLS bật mà không mở policy nào:
-- trình duyệt của học viên không đọc hay sửa thẳng được bảng nào.

create table if not exists learners (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  company text not null,
  role text,
  program text not null,
  audience text,
  joined_at bigint not null,
  ext_left int not null default 2,
  ext jsonb not null default '{}',
  summary jsonb not null default '{}',
  rescue_used jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table if not exists submissions (
  user_id uuid not null references learners(id) on delete cascade,
  day int not null check (day between 1 and 21),
  status text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table if not exists chats (
  user_id uuid not null references learners(id) on delete cascade,
  day int not null,
  msgs jsonb not null default '[]',
  start bigint not null default 0,
  approved boolean not null default false,
  sessions int not null default 0,
  primary key (user_id, day)
);

create table if not exists checkins (
  id bigserial primary key,
  user_id uuid not null references learners(id) on delete cascade,
  type text,
  text text not null,
  at bigint not null
);
create index if not exists checkins_at on checkins (at desc);

create table if not exists config (
  id int primary key default 1 check (id = 1),
  name text not null default 'Khoá 1',
  gap_h int not null default 24,
  links jsonb not null default '{}'
);
insert into config (id) values (1) on conflict do nothing;

alter table learners enable row level security;
alter table submissions enable row level security;
alter table chats enable row level security;
alter table checkins enable row level security;
alter table config enable row level security;

-- Dự án Supabase mới không tự cấp quyền bảng cho service_role: cấp rõ ở đây.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
