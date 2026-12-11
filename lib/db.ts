import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../generated/prisma/client";

function conectar() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Configura DATABASE_URL en el archivo .env.");
  const adapter = new PrismaBetterSqlite3({ url }, { timestampFormat: "unixepoch-ms" });
  return new PrismaClient({ adapter });
}

const runtime = globalThis as typeof globalThis & { prismaFiestas?: PrismaClient };
export const db = runtime.prismaFiestas ?? conectar();
if (process.env.NODE_ENV !== "production") runtime.prismaFiestas = db;
