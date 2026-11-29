CREATE TABLE support_requests (
    id UUID PRIMARY KEY,
    customer_id UUID NOT NULL REFERENCES accounts (id),
    master_id UUID REFERENCES accounts (id),
    creation_key UUID NOT NULL,
    subject VARCHAR(120) NOT NULL CHECK (length(btrim(subject)) > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (customer_id, creation_key)
);

CREATE INDEX support_requests_customer_idx ON support_requests (customer_id, updated_at DESC);
CREATE INDEX support_requests_master_idx ON support_requests (master_id, updated_at DESC);

CREATE TABLE support_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id UUID NOT NULL REFERENCES support_requests (id) ON DELETE CASCADE,
    author_id UUID NOT NULL REFERENCES accounts (id),
    message_key UUID NOT NULL,
    body VARCHAR(4000) NOT NULL,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (request_id, author_id, message_key)
);

CREATE INDEX support_messages_history_idx ON support_messages (request_id, id);

CREATE TABLE support_attachments (
    id UUID PRIMARY KEY,
    message_id BIGINT NOT NULL UNIQUE REFERENCES support_messages (id) ON DELETE CASCADE,
    file_name VARCHAR(180) NOT NULL,
    media_type VARCHAR(32) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760)
);

CREATE TABLE product_manuals (
    product_id TEXT PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
    title VARCHAR(120) NOT NULL CHECK (length(btrim(title)) > 0),
    language VARCHAR(40) NOT NULL CHECK (length(btrim(language)) > 0),
    file_name VARCHAR(180) NOT NULL,
    file_id UUID UNIQUE,
    bundled_file VARCHAR(180),
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 41943040),
    CHECK ((file_id IS NULL) <> (bundled_file IS NULL))
);
