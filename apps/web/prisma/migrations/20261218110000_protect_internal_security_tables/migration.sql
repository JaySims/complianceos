-- Persist access protections for internal security tables.
-- Revoke API role privileges wherever those roles exist.

BEGIN;

ALTER TABLE public."DocumentUploadIntent"
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."AuthenticationRateLimit"
    ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES
ON TABLE
    public."DocumentUploadIntent",
    public."AuthenticationRateLimit"
FROM PUBLIC;

DO $$
DECLARE
    api_role text;
BEGIN
    FOREACH api_role IN ARRAY
        ARRAY['anon', 'authenticated', 'service_role']
    LOOP
        IF EXISTS (
            SELECT 1
            FROM pg_roles
            WHERE rolname = api_role
        ) THEN
            EXECUTE format(
                'REVOKE ALL PRIVILEGES ON TABLE
                 public."DocumentUploadIntent",
                 public."AuthenticationRateLimit"
                 FROM %I',
                api_role
            );
        END IF;
    END LOOP;
END
$$;

COMMIT;
