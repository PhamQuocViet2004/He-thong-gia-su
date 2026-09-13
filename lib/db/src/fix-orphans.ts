import { config } from "dotenv";
import path from "path";

config({ path: "C:/Users/HP/Documents/ChuyenDe2/Tutor-Platform-Update/.env" });
config({ path: path.resolve(process.cwd(), ".env") });
config({ path: path.resolve(process.cwd(), "../.env") });
config({ path: path.resolve(process.cwd(), "../../.env") });

import { sql } from "drizzle-orm";

async function fixOrphans() {
  const { db } = await import("./index.js");
  console.log("Fixing orphan references in MySQL database...");
  await db.execute(sql`UPDATE channels SET class_id = NULL WHERE class_id IS NOT NULL AND class_id NOT IN (SELECT id FROM classes)`);
  await db.execute(sql`UPDATE matches SET class_id = NULL WHERE class_id IS NOT NULL AND class_id NOT IN (SELECT id FROM classes)`);
  await db.execute(sql`UPDATE matches SET channel_id = NULL WHERE channel_id IS NOT NULL AND channel_id NOT IN (SELECT id FROM channels)`);
  console.log("✅ Orphan cleanup complete!");
  process.exit(0);
}

fixOrphans().catch((err) => {
  console.error("Error cleaning orphans:", err);
  process.exit(1);
});
