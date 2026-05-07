import { config } from "dotenv";
config({ path: ".env" });

async function clearDataAndCreateAdmin() {
  // Dynamic imports to ensure config() runs before db initialization
  const { db } = await import("./index");
  const { 
    classesTable, matchesTable, postsTable, reviewsTable, 
    channelParticipantsTable, messagesTable, channelsTable, 
    notificationsTable, classStudentsTable, assignmentsTable, documentsTable,
    usersTable, sessionsTable
  } = await import("./schema");
  const { eq, ne } = await import("drizzle-orm");

  function hashPassword(password: string): string {
    return Buffer.from(password + "arcaea_salt").toString("base64");
  }

  console.log("Clearing junk data and demo accounts...");
  try {
    // Delete dependent tables
    await db.delete(reviewsTable);
    await db.delete(classStudentsTable);
    await db.delete(assignmentsTable);
    await db.delete(documentsTable);
    await db.delete(messagesTable);
    await db.delete(channelParticipantsTable);
    await db.delete(classesTable);
    await db.delete(channelsTable);
    await db.delete(matchesTable);
    await db.delete(notificationsTable);
    await db.delete(postsTable);
    
    // Delete all users except admin
    await db.delete(usersTable).where(ne(usersTable.username, 'admin'));
    
    // Clear sessions for non-admins
    const adminUser = (await db.select({id: usersTable.id}).from(usersTable).where(eq(usersTable.username, 'admin')))[0];
    if (adminUser) {
        await db.delete(sessionsTable).where(ne(sessionsTable.userId, adminUser.id));
    } else {
        await db.delete(sessionsTable);
    }

    console.log("=> Junk data and demo accounts cleared successfully!");

    // Ensure admin exists
    const existingAdmins = await db.select().from(usersTable).where(eq(usersTable.username, 'admin'));
    if (existingAdmins.length === 0) {
      console.log("Creating Admin account...");
      await db.insert(usersTable).values({
        username: "admin",
        password: hashPassword("admin123"),
        fullName: "Hệ thống Quản trị",
        email: "admin@tutor.com",
        role: "admin",
      });
      console.log("=> Admin created!");
    } else {
      console.log("=> Admin account already exists. Resetting password to 'admin123'");
      await db.update(usersTable).set({ password: hashPassword("admin123") }).where(eq(usersTable.username, 'admin'));
    }
    
    console.log("\n--- THÔNG TIN TÀI KHOẢN ADMIN ---");
    console.log("Tên đăng nhập: admin");
    console.log("Mật khẩu: admin123");
    console.log("---------------------------------\n");

  } catch (error) {
    console.error("Error during clearance:", error);
  }
  process.exit(0);
}

clearDataAndCreateAdmin();
