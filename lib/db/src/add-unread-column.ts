import mysql from 'mysql2/promise';

async function main() {
  const conn = await mysql.createConnection('mysql://root:13102004@localhost:3307/tutor_app');
  try {
    const [cols]: any = await conn.query("SHOW COLUMNS FROM channel_participants LIKE 'last_read_message_id'");
    if (cols.length === 0) {
      await conn.query("ALTER TABLE channel_participants ADD COLUMN last_read_message_id INT DEFAULT 0");
      console.log("Added last_read_message_id column successfully");
    } else {
      console.log("Column already exists");
    }
  } catch (e) {
    console.error(e);
  } finally {
    await conn.end();
  }
}

main();
