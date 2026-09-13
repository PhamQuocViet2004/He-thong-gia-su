import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provide a DATABASE_URL?",
  );
}

export const connection = await mysql.createConnection({
  uri: process.env.DATABASE_URL,
  timezone: "Z",
});
await connection.query("SET time_zone = '+00:00'");
export const db = drizzle(connection, { schema, mode: "default" });

export * from "./schema";
