import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  sessionsTable,
  classesTable,
  classStudentsTable,
} from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { randomBytes } from "crypto";
import bcrypt from "bcrypt";

const router: IRouter = Router();

const BCRYPT_ROUNDS = 10;

/**
 * Hash a password using bcrypt (one-way, cannot be reversed).
 * Used for new registrations and password resets.
 */
export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, BCRYPT_ROUNDS);
}

/**
 * Verify a plaintext password against a stored bcrypt hash.
 */
export function verifyPassword(password: string, hash: string): boolean {
  // Legacy Base64 support during migration period
  const legacyHash = Buffer.from(password + "arcaea_salt").toString("base64");
  if (hash === legacyHash) return true;
  // Bcrypt verification
  try {
    return bcrypt.compareSync(password, hash);
  } catch {
    return false;
  }
}


export async function calculateUserTotalClasses(user: typeof usersTable.$inferSelect): Promise<number> {
  try {
    if (user.role === "teacher" || user.role === "tutor" || user.role === "admin") {
      const cls = await db.select().from(classesTable).where(eq(classesTable.teacherId, user.id));
      return cls.length;
    } else if (user.role === "student") {
      const enrolled = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
      return enrolled.length;
    } else if (user.role === "parent") {
      const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
      if (myChildren.length > 0) {
        const childIds = myChildren.map(c => c.id);
        const childEnrolled = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.studentId, childIds));
        return new Set(childEnrolled.map(r => r.classId)).size;
      }
    }
  } catch (e) {
    console.error("Calculate totalClasses error:", e);
  }
  return user.totalClasses || 0;
}

function formatUser(user: typeof usersTable.$inferSelect, totalClassesOverride?: number) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    title: user.title,
    grade: user.grade,
    subjects: user.subjects || [],
    bio: user.bio,
    phone: user.phone,
    dob: user.dob,
    occupation: user.occupation,
    address: user.address,
    experience: user.experience,
    specialization: user.specialization,
    avatarUrl: user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=6C5DD3&color=fff`,
    rating: user.rating || 0,
    totalClasses: totalClassesOverride !== undefined ? totalClassesOverride : (user.totalClasses || 0),
    isOnline: user.isOnline || false,
    isVerified: user.isVerified || false,
    parentId: user.parentId || null,
    expoPushToken: user.expoPushToken || null,
    status: user.status || "active",
    createdAt: user.createdAt.toISOString(),
  };
}

export async function getAuthUser(req: Request): Promise<typeof usersTable.$inferSelect | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);
  const sessions = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.token, token))
    .limit(1);
  if (!sessions.length) return null;
  const session = sessions[0];
  if (new Date() > session.expiresAt) return null;
  const users = await db.select().from(usersTable).where(eq(usersTable.id, session.userId)).limit(1);
  if (!users.length || users[0].status === "locked") return null;
  return users[0];
}

router.post("/auth/login", async (req: Request, res: Response) => {
  const schema = z.object({ username: z.string(), password: z.string() });
  const body = schema.parse(req.body);
  
  const users = await db.select().from(usersTable).where(eq(usersTable.username, body.username)).limit(1);
  const user = users[0];
  if (!user || !verifyPassword(body.password, user.password)) {
    res.status(401).json({ error: "Sai tên đăng nhập hoặc mật khẩu" });
    return;
  }
  
  if (user.status === "locked") {
    res.status(403).json({ error: "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ Admin." });
    return;
  }
  
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });
  
  // Set online
  await db.update(usersTable).set({ isOnline: true }).where(eq(usersTable.id, user.id));
  
  const totalClasses = await calculateUserTotalClasses(user);
  res.json({ user: formatUser(user, totalClasses), token });
});

router.post("/auth/register", async (req: Request, res: Response) => {
  const schema = z.object({
    username: z.string(),
    password: z.string(),
    fullName: z.string(),
    email: z.string(),
    role: z.enum(["student", "tutor", "teacher", "parent", "admin"]).default("student"),
    title: z.string().optional(),
    grade: z.string().optional(),
    subjects: z.array(z.string()).optional(),
    bio: z.string().optional(),
    phone: z.string().optional(),
  });
  const body = schema.parse(req.body);
  
  const existing = await db.select().from(usersTable).where(eq(usersTable.username, body.username)).limit(1);
  if (existing.length) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }
  
  const [{ insertId: userId }] = await db.insert(usersTable).values({
    username: body.username,
    password: hashPassword(body.password),
    fullName: body.fullName,
    email: body.email,
    role: body.role,
    title: body.title,
    grade: body.grade,
    subjects: body.subjects || [],
    bio: body.bio,
    phone: body.phone,
  });
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });
  
  res.json({ user: formatUser(user), token });
});

router.get("/auth/me", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const totalClasses = await calculateUserTotalClasses(user);
  res.json(formatUser(user, totalClasses));
});

router.post("/auth/logout", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
  }
  res.json({ ok: true });
});

export { formatUser };
export default router;
