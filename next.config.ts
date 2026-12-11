import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["pdfkit", "@prisma/adapter-better-sqlite3", "better-sqlite3"],
  poweredByHeader: false,
};
export default config;
