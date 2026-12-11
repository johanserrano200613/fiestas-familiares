import { PrismaClient } from "@prisma/client";

const runtime = globalThis as typeof globalThis & { prismaFiestas?: PrismaClient };
export const db = runtime.prismaFiestas ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") runtime.prismaFiestas = db;
