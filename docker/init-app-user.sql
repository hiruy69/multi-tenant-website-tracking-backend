-- Runs once on first postgres container init (via /docker-entrypoint-initdb.d/).
-- Creates a restricted app_user for the API/worker that cannot bypass RLS.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user WITH LOGIN PASSWORD 'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END$$;

GRANT CONNECT ON DATABASE tracking TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;

-- Any tables/sequences created later by the postgres role (i.e. migrations)
-- will automatically be accessible to app_user.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;
