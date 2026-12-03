PRAGMA foreign_keys = ON;

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    tenant INTEGER NOT NULL,
    email TEXT NOT NULL,
    display_name TEXT,
    external_id TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    stored_roles TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (tenant, email)
);
CREATE TABLE groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant INTEGER NOT NULL,
    name TEXT NOT NULL,
    external_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE group_user (
    group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (group_id, user_id)
);

INSERT INTO users (id, tenant, email, display_name) VALUES
    ('a-alice', 1, 'alice@example.test', 'Alice'),
    ('a-bob', 1, 'bob@example.test', 'Bob'),
    ('b-casey', 2, 'casey@example.test', 'Casey');
INSERT INTO groups (tenant, name) VALUES (1, 'Team A'), (2, 'Team B');
INSERT INTO group_user VALUES (1, 'a-alice'), (1, 'a-bob'), (2, 'b-casey');

CREATE TRIGGER group_member_same_tenant BEFORE INSERT ON group_user
WHEN NOT EXISTS (
    SELECT 1 FROM groups g JOIN users u ON g.tenant = u.tenant
    WHERE g.id = NEW.group_id AND u.id = NEW.user_id
)
BEGIN
    SELECT RAISE(ABORT, 'Group members must belong to the same test tenant.');
END;
