-- Read-only schema inventory for the IRONX Supabase project.
-- This script intentionally contains SELECT statements only.
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
