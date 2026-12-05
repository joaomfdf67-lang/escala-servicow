-- Cole no Supabase: SQL Editor > New query > Run

create table militares (
  id serial primary key,
  posto text not null check (posto in ('3º Sgt','Cb','Sd','Sd EV')),
  guerra text not null,
  situacao text not null default 'apto' check (situacao in ('apto','dispensa','baixa','ferias','missao'))
);
create table perfis (
  user_id uuid primary key references auth.users on delete cascade,
  militar_id int unique not null references militares(id),
  papel text not null default 'militar' check (papel in ('militar','operador','admin')),
  aprovado boolean not null default false
);
create table servicos (
  id serial primary key,
  data date not null,
  tipo_dia text not null default 'normal' check (tipo_dia in ('normal','fim_de_semana','feriado'))
);
create table escala_itens (
  id serial primary key,
  servico_id int not null references servicos(id) on delete cascade,
  militar_id int not null references militares(id),
  funcao text not null check (funcao in ('sgt','cabo','sd','rancho','motorista')),
  unique (servico_id, militar_id)
);

create view contagem with (security_invoker = true) as
select m.id as militar_id, count(e.id) as total,
  count(*) filter (where s.tipo_dia = 'fim_de_semana') as fds,
  count(*) filter (where s.tipo_dia = 'feriado') as feriados
from militares m
left join escala_itens e on e.militar_id = m.id
left join servicos s on s.id = e.servico_id
group by m.id;

create function eh_aprovado() returns boolean language sql security definer stable set search_path = public as
$$ select exists (select 1 from perfis where user_id = auth.uid() and aprovado) $$;
create function eh_operador() returns boolean language sql security definer stable set search_path = public as
$$ select exists (select 1 from perfis where user_id = auth.uid() and aprovado and papel in ('operador','admin')) $$;

-- lista (só posto e nome de guerra) de quem ainda não tem login, para o primeiro acesso
create function militares_livres() returns table (id int, posto text, guerra text)
language sql security definer set search_path = public as
$$ select id, posto, guerra from militares where id not in (select militar_id from perfis) order by guerra $$;

alter table militares enable row level security;
alter table perfis enable row level security;
alter table servicos enable row level security;
alter table escala_itens enable row level security;

create policy m_ler on militares for select to authenticated using (eh_aprovado());
create policy m_edit on militares for update to authenticated using (eh_operador());
create policy p_ler on perfis for select to authenticated using (user_id = auth.uid() or eh_operador());
create policy p_novo on perfis for insert to authenticated with check (user_id = auth.uid() and papel = 'militar' and not aprovado);
create policy p_edit on perfis for update to authenticated using (eh_operador());
create policy s_ler on servicos for select to authenticated using (eh_aprovado());
create policy s_edit on servicos for all to authenticated using (eh_operador()) with check (eh_operador());
create policy e_ler on escala_itens for select to authenticated using (eh_aprovado());
create policy e_edit on escala_itens for all to authenticated using (eh_operador()) with check (eh_operador());

-- DEPOIS de importar o efetivo.csv e criar o SEU login no site:
-- update perfis set papel = 'admin', aprovado = true
--   where militar_id = (select id from militares where guerra = 'NomeFicticio');
