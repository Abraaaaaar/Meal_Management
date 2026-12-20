-- Additive migration: financial records and existing roles are preserved.
ALTER TABLE households ADD COLUMN audit_actor_id TEXT;
ALTER TABLE invite_codes ADD COLUMN encrypted_code TEXT;
CREATE TABLE audit_logs (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 household_id TEXT NOT NULL REFERENCES households(id),
 month TEXT NOT NULL,
 actor_id TEXT,
 actor_label TEXT NOT NULL,
 entity TEXT NOT NULL,
 record_id TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('added','updated','removed')),
 before_json TEXT,
 after_json TEXT,
 created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX audit_household_month ON audit_logs(household_id,month,id DESC);
CREATE TRIGGER audit_expenses_insert AFTER INSERT ON expenses
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'expenses',NEW.id,'added',NULL,json_object('id',NEW.id,'period',NEW.period,'date',NEW.date,'item',NEW.item,'quantity',NEW.quantity,'amount',NEW.amount));
END;
CREATE TRIGGER audit_expenses_update AFTER UPDATE ON expenses WHEN json_object('id',OLD.id,'period',OLD.period,'date',OLD.date,'item',OLD.item,'quantity',OLD.quantity,'amount',OLD.amount) != json_object('id',NEW.id,'period',NEW.period,'date',NEW.date,'item',NEW.item,'quantity',NEW.quantity,'amount',NEW.amount)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'expenses',NEW.id,'updated',json_object('id',OLD.id,'period',OLD.period,'date',OLD.date,'item',OLD.item,'quantity',OLD.quantity,'amount',OLD.amount),json_object('id',NEW.id,'period',NEW.period,'date',NEW.date,'item',NEW.item,'quantity',NEW.quantity,'amount',NEW.amount));
END;
CREATE TRIGGER audit_expenses_delete AFTER DELETE ON expenses
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND id=OLD.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'expenses',OLD.id,'removed',json_object('id',OLD.id,'period',OLD.period,'date',OLD.date,'item',OLD.item,'quantity',OLD.quantity,'amount',OLD.amount),NULL);
END;
CREATE TRIGGER audit_deposits_insert AFTER INSERT ON deposits
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'deposits',NEW.id,'added',NULL,json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'amount',NEW.amount));
END;
CREATE TRIGGER audit_deposits_update AFTER UPDATE ON deposits WHEN json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'amount',OLD.amount) != json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'amount',NEW.amount)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'deposits',NEW.id,'updated',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'amount',OLD.amount),json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'amount',NEW.amount));
END;
CREATE TRIGGER audit_deposits_delete AFTER DELETE ON deposits
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND id=OLD.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'deposits',OLD.id,'removed',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'amount',OLD.amount),NULL);
END;
CREATE TRIGGER audit_meals_insert AFTER INSERT ON meals
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'meals',NEW.id,'added',NULL,json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'lunch',NEW.lunch,'dinner',NEW.dinner));
END;
CREATE TRIGGER audit_meals_update AFTER UPDATE ON meals WHEN json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'lunch',OLD.lunch,'dinner',OLD.dinner) != json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'lunch',NEW.lunch,'dinner',NEW.dinner)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'meals',NEW.id,'updated',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'lunch',OLD.lunch,'dinner',OLD.dinner),json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'date',NEW.date,'lunch',NEW.lunch,'dinner',NEW.dinner));
END;
CREATE TRIGGER audit_meals_delete AFTER DELETE ON meals
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND id=OLD.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'meals',OLD.id,'removed',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'date',OLD.date,'lunch',OLD.lunch,'dinner',OLD.dinner),NULL);
END;
CREATE TRIGGER audit_members_insert AFTER INSERT ON members
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'members',NEW.id,'added',NULL,json_object('id',NEW.id,'name',NEW.name,'removed',NEW.removed));
END;
CREATE TRIGGER audit_members_update AFTER UPDATE ON members WHEN json_object('id',OLD.id,'name',OLD.name,'removed',OLD.removed) != json_object('id',NEW.id,'name',NEW.name,'removed',NEW.removed)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'members',NEW.id,'updated',json_object('id',OLD.id,'name',OLD.name,'removed',OLD.removed),json_object('id',NEW.id,'name',NEW.name,'removed',NEW.removed));
END;
CREATE TRIGGER audit_members_delete AFTER DELETE ON members
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'members',OLD.id,'removed',json_object('id',OLD.id,'name',OLD.name,'removed',OLD.removed),NULL);
END;
CREATE TRIGGER audit_periods_insert AFTER INSERT ON periods
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE(NEW.month,strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'periods',NEW.id,'added',NULL,json_object('id',NEW.id,'month',NEW.month,'closed',NEW.closed));
END;
CREATE TRIGGER audit_periods_update AFTER UPDATE ON periods WHEN json_object('id',OLD.id,'month',OLD.month,'closed',OLD.closed) != json_object('id',NEW.id,'month',NEW.month,'closed',NEW.closed)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE(NEW.month,strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'periods',NEW.id,'updated',json_object('id',OLD.id,'month',OLD.month,'closed',OLD.closed),json_object('id',NEW.id,'month',NEW.month,'closed',NEW.closed));
END;
CREATE TRIGGER audit_periods_delete AFTER DELETE ON periods
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE(OLD.month,strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'periods',OLD.id,'removed',json_object('id',OLD.id,'month',OLD.month,'closed',OLD.closed),NULL);
END;
CREATE TRIGGER audit_member_snapshots_insert AFTER INSERT ON member_snapshots
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'member_snapshots',NEW.id,'added',NULL,json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'name',NEW.name));
END;
CREATE TRIGGER audit_member_snapshots_update AFTER UPDATE ON member_snapshots WHEN json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'name',OLD.name) != json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'name',NEW.name)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND id=NEW.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'member_snapshots',NEW.id,'updated',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'name',OLD.name),json_object('id',NEW.id,'period',NEW.period,'member',NEW.member,'name',NEW.name));
END;
CREATE TRIGGER audit_member_snapshots_delete AFTER DELETE ON member_snapshots
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND id=OLD.period),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'member_snapshots',OLD.id,'removed',json_object('id',OLD.id,'period',OLD.period,'member',OLD.member,'name',OLD.name),NULL);
END;
CREATE TRIGGER audit_household_users_insert AFTER INSERT ON household_users
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'household_users',NEW.user_id,'added',NULL,json_object('user_id',NEW.user_id,'role',NEW.role,'member_id',NEW.member_id,'status',NEW.status));
END;
CREATE TRIGGER audit_household_users_update AFTER UPDATE ON household_users WHEN json_object('user_id',OLD.user_id,'role',OLD.role,'member_id',OLD.member_id,'status',OLD.status) != json_object('user_id',NEW.user_id,'role',NEW.role,'member_id',NEW.member_id,'status',NEW.status)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'household_users',NEW.user_id,'updated',json_object('user_id',OLD.user_id,'role',OLD.role,'member_id',OLD.member_id,'status',OLD.status),json_object('user_id',NEW.user_id,'role',NEW.role,'member_id',NEW.member_id,'status',NEW.status));
END;
CREATE TRIGGER audit_household_users_delete AFTER DELETE ON household_users
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'household_users',OLD.user_id,'removed',json_object('user_id',OLD.user_id,'role',OLD.role,'member_id',OLD.member_id,'status',OLD.status),NULL);
END;
CREATE TRIGGER audit_invite_codes_insert AFTER INSERT ON invite_codes
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'invite_codes','household-invite','added',NULL,json_object('expires',NEW.expires,'uses',NEW.uses,'max_uses',NEW.max_uses));
END;
CREATE TRIGGER audit_invite_codes_update AFTER UPDATE ON invite_codes WHEN json_object('expires',OLD.expires,'uses',OLD.uses,'max_uses',OLD.max_uses) != json_object('expires',NEW.expires,'uses',NEW.uses,'max_uses',NEW.max_uses)
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (NEW.household_id,COALESCE((SELECT month FROM periods WHERE household_id=NEW.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=NEW.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=NEW.household_id)),'System / unattributed'),'invite_codes','household-invite','updated',json_object('expires',OLD.expires,'uses',OLD.uses,'max_uses',OLD.max_uses),json_object('expires',NEW.expires,'uses',NEW.uses,'max_uses',NEW.max_uses));
END;
CREATE TRIGGER audit_invite_codes_delete AFTER DELETE ON invite_codes
BEGIN
 INSERT INTO audit_logs(household_id,month,actor_id,actor_label,entity,record_id,action,before_json,after_json)
 VALUES (OLD.household_id,COALESCE((SELECT month FROM periods WHERE household_id=OLD.household_id AND slot=1),strftime('%Y-%m','now')),(SELECT audit_actor_id FROM households WHERE id=OLD.household_id),COALESCE((SELECT name FROM users WHERE id=(SELECT audit_actor_id FROM households WHERE id=OLD.household_id)),'System / unattributed'),'invite_codes','household-invite','removed',json_object('expires',OLD.expires,'uses',OLD.uses,'max_uses',OLD.max_uses),NULL);
END;
