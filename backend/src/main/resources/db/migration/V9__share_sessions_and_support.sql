CREATE TABLE spring_session (
    primary_id CHAR(36) PRIMARY KEY,
    session_id CHAR(36) NOT NULL UNIQUE,
    creation_time BIGINT NOT NULL,
    last_access_time BIGINT NOT NULL,
    max_inactive_interval INTEGER NOT NULL,
    expiry_time BIGINT NOT NULL,
    principal_name VARCHAR(100)
);
CREATE INDEX spring_session_expiry_idx ON spring_session (expiry_time);
CREATE INDEX spring_session_principal_idx ON spring_session (principal_name);

CREATE TABLE spring_session_attributes (
    session_primary_id CHAR(36) NOT NULL REFERENCES spring_session (primary_id) ON DELETE CASCADE,
    attribute_name VARCHAR(200) NOT NULL,
    attribute_bytes BYTEA NOT NULL,
    PRIMARY KEY (session_primary_id, attribute_name)
);

CREATE TABLE support_live_tickets (
    id UUID PRIMARY KEY,
    session_id CHAR(36) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (clock_timestamp() + interval '30 seconds')
);
CREATE INDEX support_live_tickets_expiry_idx ON support_live_tickets (expires_at);

CREATE FUNCTION notify_support_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    queue_changed BOOLEAN := NEW.master_id IS NULL;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        queue_changed := queue_changed OR OLD.master_id IS DISTINCT FROM NEW.master_id;
    END IF;
    PERFORM pg_notify('acs_support_changes', format('%s,%s,%s',
        NEW.customer_id, NEW.master_id, queue_changed::text));
    RETURN NEW;
END;
$$;

CREATE TRIGGER support_request_changed
    AFTER INSERT OR UPDATE OF updated_at, master_id ON support_requests
    FOR EACH ROW EXECUTE FUNCTION notify_support_change();
