-- À appliquer après deploy/stripe.sql, une seule fois, avant le nouveau code.
-- Colonnes nullables : conserve les anciennes commandes et leurs paiements directs.
ALTER TABLE stripe_payments
  ADD COLUMN destination_account_id varchar(255) NULL,
  ADD COLUMN application_fee_amount int NULL;
