-- The database owner applies these grants after migration. The login is
-- provisioned separately. Read-only checks use the same privilege census.
\if :apply
BEGIN;
\else
BEGIN READ ONLY;
\endif

DO $$
DECLARE login_oid oid;
BEGIN
    SELECT oid INTO login_oid FROM pg_roles
    WHERE rolname = 'nexus_rust' AND rolcanlogin
      AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls);
    IF login_oid IS NULL OR EXISTS (
        SELECT FROM pg_auth_members WHERE member = login_oid
    ) OR EXISTS (
        SELECT FROM pg_shdepend
        WHERE refclassid = 'pg_authid'::regclass AND refobjid = login_oid AND deptype = 'o'
    ) THEN
        RAISE EXCEPTION 'nexus_rust must be a restricted login without memberships or ownership';
    END IF;
END $$;

\if :apply
REVOKE CREATE, TEMPORARY ON DATABASE :"DBNAME" FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
-- pg_search needs schema USAGE even for ordinary queries. Revoke its object grants.
REVOKE SELECT ON paradedb._typmod_cache, paradedb.index_layer_info, pdb.index_layer_info
    FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION paradedb._save_typmod(text[]) FROM PUBLIC;
GRANT CONNECT ON DATABASE :"DBNAME" TO nexus_rust;
GRANT USAGE ON SCHEMA public TO nexus_rust;
GRANT SELECT (id, name, owner_user_id, is_default, system_key, order_revision)
    ON public.libraries TO nexus_rust;
GRANT SELECT (library_id, user_id, role) ON public.memberships TO nexus_rust;
GRANT SELECT ON public.alembic_version TO nexus_rust;
GRANT EXECUTE ON FUNCTION public.library_index(uuid, boolean),
    public.library_capabilities(boolean, boolean, boolean, boolean) TO nexus_rust;
\endif

DO $$
BEGIN
    IF NOT has_database_privilege('nexus_rust', current_database(), 'CONNECT')
       OR has_database_privilege('nexus_rust', current_database(), 'CREATE, TEMPORARY')
       OR EXISTS (SELECT FROM pg_namespace WHERE nspname NOT LIKE 'pg_temp_%'
                  AND has_schema_privilege('nexus_rust', oid, 'CREATE'))
       OR NOT has_schema_privilege('nexus_rust', 'public', 'USAGE')
       OR NOT has_table_privilege('nexus_rust', 'public.alembic_version', 'SELECT')
       OR NOT has_function_privilege('nexus_rust', 'public.library_index(uuid,boolean)', 'EXECUTE')
       OR NOT has_function_privilege('nexus_rust',
           'public.library_capabilities(boolean,boolean,boolean,boolean)', 'EXECUTE')
       OR EXISTS (
           SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'paradedb', 'pdb')
             AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
             AND (
                 has_table_privilege('nexus_rust', c.oid, 'DELETE, TRUNCATE, TRIGGER')
                 OR has_any_column_privilege('nexus_rust', c.oid, 'INSERT, UPDATE, REFERENCES')
                 OR (c.oid NOT IN ('public.libraries'::regclass, 'public.memberships'::regclass,
                                   'public.alembic_version'::regclass)
                     AND has_any_column_privilege('nexus_rust', c.oid, 'SELECT'))
             )
       )
       OR EXISTS (
           SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'paradedb', 'pdb')
             AND CASE WHEN c.relkind = 'S'
                      THEN has_sequence_privilege('nexus_rust', c.oid, 'USAGE, UPDATE')
                 END
       )
       OR EXISTS (
           SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname IN ('public', 'paradedb', 'pdb') AND p.prosecdef
             AND has_schema_privilege('nexus_rust', n.oid, 'USAGE')
             AND has_function_privilege('nexus_rust', p.oid, 'EXECUTE')
       ) THEN
        RAISE EXCEPTION 'nexus_rust privileges differ from read-only library access';
    END IF;
END $$;
COMMIT;
