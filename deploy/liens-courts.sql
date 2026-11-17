-- Liens courts des formations (« aidarasa.com/l/<code> »).
--
-- Rien à faire d'ordinaire : l'application crée cette table toute seule au
-- premier lien court demandé (voir lib/db/liens-courts.ts). Ce fichier sert si
-- le compte MySQL de l'application n'a pas le droit de créer une table —
-- l'écran Export & Embed le dit alors en toutes lettres.
--
-- Additif et sans danger : ne touche à aucune autre table, ne fait rien si
-- celle-ci existe déjà.
--
-- Table créée AVANT l'arrivée du suivi des apprenants ? Il lui manque une
-- colonne, que l'application ajoute elle aussi toute seule. À la main :
--   ALTER TABLE share_links ADD COLUMN suivi tinyint(1) NOT NULL DEFAULT 1;
-- (« Duplicate column name » veut dire qu'elle y est déjà : rien à faire.)
CREATE TABLE IF NOT EXISTS share_links (
  code varchar(16) NOT NULL PRIMARY KEY,
  course_id char(36) NOT NULL,
  org_id char(36) NOT NULL,
  created_by char(36) NOT NULL,
  suivi tinyint(1) NOT NULL DEFAULT 1,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY share_links_course_idx (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
