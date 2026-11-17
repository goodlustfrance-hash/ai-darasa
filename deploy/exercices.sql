-- Réponses aux exercices pratiques.
--
-- Rien à faire d'ordinaire : l'application crée cette table toute seule à la
-- première réponse envoyée (voir lib/db/exercices.ts). Ce fichier sert si le
-- compte MySQL de l'application n'a pas le droit de créer une table — la page
-- « Exercices à corriger » le dit alors en toutes lettres.
--
-- Additif et sans danger : ne touche à aucune autre table, ne fait rien si
-- celle-ci existe déjà.
CREATE TABLE IF NOT EXISTS exercise_submissions (
  id char(36) NOT NULL PRIMARY KEY,
  org_id char(36) NOT NULL,
  course_id char(36) NOT NULL,
  lesson_id varchar(80) NOT NULL,
  block_id varchar(80) NOT NULL,
  user_id char(36) NOT NULL,
  attempt int NOT NULL DEFAULT 1,
  lesson_title text NOT NULL,
  prompt longtext NOT NULL,
  answer longtext NOT NULL,
  status enum('SUBMITTED','VALIDATED','TO_REVISE') NOT NULL DEFAULT 'SUBMITTED',
  feedback longtext,
  reviewed_by char(36),
  reviewed_at timestamp NULL DEFAULT NULL,
  created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY exercise_submissions_org_idx (org_id, status),
  KEY exercise_submissions_user_idx (user_id, course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
