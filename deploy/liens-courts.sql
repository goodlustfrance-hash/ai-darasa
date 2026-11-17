-- Liens courts de lecture (« aidarasa.com/l/<code> »).
--
-- Rien à faire d'ordinaire : l'application crée cette table toute seule au
-- premier lien court demandé (voir lib/db/liens-courts.ts). Ce fichier sert si
-- le compte MySQL de l'application n'a pas le droit de créer une table —
-- l'écran Export & Embed le dit alors en toutes lettres.
--
-- Additif et sans danger : ne touche à aucune autre table, ne fait rien si
-- celle-ci existe déjà.
CREATE TABLE IF NOT EXISTS share_links (
  code varchar(16) NOT NULL PRIMARY KEY,
  course_id char(36) NOT NULL,
  org_id char(36) NOT NULL,
  created_by char(36) NOT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY share_links_course_idx (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
