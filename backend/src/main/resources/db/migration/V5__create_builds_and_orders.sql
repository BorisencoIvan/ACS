CREATE TABLE pc_builds (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL CHECK (length(btrim(name)) > 0),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX pc_builds_account_idx ON pc_builds (account_id, created_at DESC);

CREATE TABLE pc_build_parts (
    build_id UUID NOT NULL REFERENCES pc_builds (id) ON DELETE CASCADE,
    slot TEXT NOT NULL CHECK (slot IN ('cpu', 'motherboard', 'ram', 'gpu', 'ssd', 'psu')),
    product_id TEXT REFERENCES products (id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    PRIMARY KEY (build_id, slot)
);

CREATE INDEX pc_build_parts_product_idx ON pc_build_parts (product_id);

CREATE TABLE orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts (id),
    checkout_key UUID NOT NULL,
    contact_name VARCHAR(80) NOT NULL CHECK (length(btrim(contact_name)) > 0),
    phone VARCHAR(30) NOT NULL,
    delivery_method TEXT NOT NULL CHECK (delivery_method IN ('PICKUP', 'DELIVERY')),
    address VARCHAR(240) NOT NULL,
    status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    total NUMERIC(30, 2) NOT NULL CHECK (total >= 0),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (account_id, checkout_key),
    CHECK ((delivery_method = 'PICKUP' AND address = '') OR
           (delivery_method = 'DELIVERY' AND length(btrim(address)) > 0))
);

CREATE INDEX orders_account_history_idx ON orders (account_id, created_at DESC, id DESC);

CREATE TABLE order_items (
    order_id BIGINT NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0),
    product_id TEXT REFERENCES products (id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, position)
);

CREATE INDEX order_items_product_idx ON order_items (product_id);
