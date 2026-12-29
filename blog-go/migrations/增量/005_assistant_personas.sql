CREATE TABLE IF NOT EXISTS assistant_personas (
  mode VARCHAR(16) NOT NULL PRIMARY KEY,
  role_description VARCHAR(120) NOT NULL,
  system_prompt TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
