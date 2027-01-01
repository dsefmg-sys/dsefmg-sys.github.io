-- ============================================================
-- Souza Energia — Leads · FECHAR o RLS (rodar DEPOIS do login no painel)
-- Hoje a policy "anon total" deixa QUALQUER pessoa com a anon key
-- (publica no site) ler, escrever e apagar todos os leads.
-- Este script troca o acesso anonimo por acesso autenticado.
--
-- ORDEM OBRIGATORIA:
-- 1. Criar o usuario do dono em Authentication > Users (Supabase).
-- 2. Painel passar a fazer login (supabase.auth.signInWithPassword)
--    antes de ler/gravar leads.
-- 3. So entao rodar este script. Rodar antes = painel para de sincronizar.
-- ============================================================

drop policy if exists "anon total" on public.leads;
drop policy if exists "dono autenticado" on public.leads;
create policy "dono autenticado" on public.leads
  for all to authenticated using (true) with check (true);

-- Conferencia: deve listar so a policy acima, sem anon.
-- select policyname, roles, cmd from pg_policies where tablename = 'leads';
