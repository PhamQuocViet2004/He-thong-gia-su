import { db, reviewsTable, usersTable } from "@workspace/db";
import { sql } from "drizzle-orm";

async function main() {
  console.log("Đang tiến hành reset toàn bộ đánh giá...");

  try {
    // 1. Xóa toàn bộ dữ liệu trong bảng reviews
    await db.delete(reviewsTable);
    console.log("✅ Đã xóa toàn bộ dữ liệu trong bảng reviews.");

    // 2. Cập nhật lại cột rating trong bảng users về 0
    await db.update(usersTable).set({ rating: 0 });
    console.log("✅ Đã reset điểm rating của tất cả user về 0.");

    console.log("🎉 Hoàn tất reset!");
    process.exit(0);
  } catch (error) {
    console.error("❌ Lỗi khi reset:", error);
    process.exit(1);
  }
}

main();
