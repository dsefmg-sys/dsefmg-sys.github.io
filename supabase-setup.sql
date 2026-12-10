-- ============================================================
-- Souza Energia — Leads · setup do Supabase (rode 1x)
-- Onde: supabase.com → seu projeto → SQL Editor → New query →
--        cole tudo e clique em RUN.
-- Depois: Settings → API → copie "Project URL" e "anon public"
--         key e cole no ⚙ do site.
-- ============================================================

create table if not exists public.leads (
  tel        text primary key,          -- telefone só dígitos (id do lead)
  nome       text not null default '',
  conc       text not null default 'OUTRO',  -- EDP | CEMIG | OUTRO
  etapa      text not null default 'Lead',
  feito      boolean not null default false,
  nota       text not null default '',
  lista      text not null default '',   -- etiqueta/lista do zap (1ª linha do TXT importado)
  atualizado timestamptz not null default now()
);

-- quem já rodou o setup antes: garante a coluna lista
alter table public.leads add column if not exists lista text not null default '';

-- O site usa a chave anônima sem login, então a tabela é aberta para
-- o anon. OK para um painel pessoal; QUALQUER um com o link do site
-- consegue ler/escrever — não coloque dados sensíveis além dos leads.
alter table public.leads enable row level security;

drop policy if exists "anon total" on public.leads;
create policy "anon total" on public.leads
  for all to anon using (true) with check (true);

-- (opcional) índice para o sync ordenar por atualização
create index if not exists leads_atualizado_idx on public.leads (atualizado);
