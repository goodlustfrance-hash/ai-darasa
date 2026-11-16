-- Migration MySQL / MariaDB additive. À appliquer une fois avant le déploiement.
-- Le journal drizzle historique de ce dépôt est PostgreSQL : ne pas l'utiliser ici.
CREATE TABLE IF NOT EXISTS stripe_accounts (
  org_id char(36) NOT NULL PRIMARY KEY,
  account_id varchar(255) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY stripe_accounts_account_idx (account_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS stripe_payments (
  target_id char(36) NOT NULL PRIMARY KEY,
  kind enum('course','subscription') NOT NULL,
  org_id char(36) NOT NULL,
  user_id char(36) NOT NULL,
  account_id varchar(255),
  amount int NOT NULL,
  currency varchar(8) NOT NULL,
  title text NOT NULL,
  email varchar(255) NOT NULL,
  attempt int NOT NULL DEFAULT 0,
  session_id varchar(255),
  customer_id varchar(255),
  subscription_id varchar(255),
  payment_intent_id varchar(255),
  status enum('pending','paid','failed','refunded') NOT NULL DEFAULT 'pending',
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY stripe_payments_session_idx (session_id),
  UNIQUE KEY stripe_payments_subscription_idx (subscription_id),
  KEY stripe_payments_org_idx (org_id)
) ENGINE=InnoDB;
