-- Read-only: run with  npx supabase db query --remote --read-only -f supabase/tests/remote_structure_check.sql
select n.nspname || '.' || c.relname as "table",
       c.relrowsecurity               as rls_on,
       (select count(*) from pg_policies p where p.schemaname = n.nspname and p.tablename = c.relname) as policies,
       has_table_privilege('anon', c.oid, 'select')          as anon_can_select,
       has_table_privilege('authenticated', c.oid, 'select') as authed_can_select,
       has_table_privilege('authenticated', c.oid, 'delete') as authed_can_delete,
       exists (select 1 from pg_publication_tables pt
               where pt.pubname = 'supabase_realtime' and pt.schemaname = n.nspname and pt.tablename = c.relname) as realtime
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'private') and c.relkind = 'r'
order by 1;
