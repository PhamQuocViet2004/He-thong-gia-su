import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  sessionsTable,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { randomBytes } from "crypto";

const router: IRouter = Router();

function hashPassword(password: string): string {
  // Simple hash for demo - in production use bcrypt
  return Buffer.from(password + "arcaea_salt").toString("base64");
}

function formatUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    grade: user.grade,
    subjects: user.subjects || [],
    bio: user.bio,
    phone: user.phone,
    avatarUrl: user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=6C5DD3&color=fff`,
    rating: user.rating || 0,
    totalClasses: user.totalClasses || 0,
    isOnline: user.isOnline || false,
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
  return users[0] || null;
}

router.post("/auth/login", async (req: Request, res: Response) => {
  const schema = z.object({ username: z.string(), password: z.string() });
  const body = schema.parse(req.body);
  
  const users = await db.select().from(usersTable).where(eq(usersTable.username, body.username)).limit(1);
  const user = users[0];
  if (!user || user.password !== hashPassword(body.password)) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(sessionsTable).values({ userId: user.id, token, expiresAt });
  
  // Set online
  await db.update(usersTable).set({ isOnline: true }).where(eq(usersTable.id, user.id));
  
  res.json({ user: formatUser(user), token });
});

router.post("/auth/register", async (req: Request, res: Response) => {
  const schema = z.object({
    username: z.string(),
    password: z.string(),
    fullName: z.string(),
    email: z.string(),
    role: z.enum(["student", "teacher", "admin"]).default("student"),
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
  
  const [user] = await db.insert(usersTable).values({
    username: body.username,
    password: hashPassword(body.password),
    fullName: body.fullName,
    email: body.email,
    role: body.role,
    grade: body.grade,
    subjects: body.subjects || [],
    bio: body.bio,
    phone: body.phone,
  }).returning();
  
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
  res.json(formatUser(user));
});

router.post("/auth/logout", async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7);
    await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
  }
  res.json({ ok: true });
});

export { formatUser, hashPassword };
export default router;
