CREATE TABLE documentos (codigo TEXT PRIMARY KEY, datos TEXT NOT NULL, creado INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX documentos_fecha ON documentos(creado);
