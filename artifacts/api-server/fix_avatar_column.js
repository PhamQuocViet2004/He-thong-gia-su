import mysql from 'mysql2/promise';

async function fix() {
  const dbUrl = "mysql://root:13102004@localhost:3307/tutor_app";
  const connection = await mysql.createConnection(dbUrl);
  try {
    console.log(" đang nâng cấp cột avatar_url...");
    await connection.execute("ALTER TABLE users MODIFY COLUMN avatar_url LONGTEXT;");
    console.log("✅ Thành công! Cột avatar_url đã được chuyển sang LONGTEXT.");
  } catch (err) {
    console.error("❌ Lỗi:", err.message);
  } finally {
    await connection.end();
  }
}

fix();
