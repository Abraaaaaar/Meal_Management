-- Additive migration: existing household records remain unchanged.
CREATE TABLE platform_bans (
 user_id TEXT PRIMARY KEY REFERENCES users(id),
 reason TEXT NOT NULL,
 created TEXT NOT NULL,
 actor_id TEXT NOT NULL
);
CREATE TABLE platform_audit (
 id TEXT PRIMARY KEY,
 actor_id TEXT NOT NULL,
 actor_email TEXT NOT NULL,
 action TEXT NOT NULL,
 target_id TEXT NOT NULL,
 details TEXT NOT NULL,
 created TEXT NOT NULL
);
CREATE INDEX platform_audit_created ON platform_audit(created);
CREATE INDEX sessions_user_expiry ON sessions(user_id,expires);
CREATE INDEX users_created ON users(created);
