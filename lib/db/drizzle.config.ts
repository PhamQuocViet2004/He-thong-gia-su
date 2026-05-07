import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  // Chúng ta sẽ nạp biến này từ script bên ngoài hoặc lệnh chạy
  console.log("Waiting for DATABASE_URL from environment...");
}

export default defineConfig({
  schema: "./src/schema/index.ts",
  dialect: "mysql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "",
  },
});
