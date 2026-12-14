CREATE TABLE negocios (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, estado TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE versiones (codigo TEXT PRIMARY KEY, negocio TEXT NOT NULL, verificador TEXT UNIQUE NOT NULL, datos TEXT NOT NULL, pdf BLOB, hash TEXT, interno BLOB, hash_interno TEXT);
--> statement-breakpoint
CREATE INDEX versiones_negocio ON versiones(negocio);
