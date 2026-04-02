import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";

const router: IRouter = Router();

router.get("/users", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const role = req.query.role as string | undefined;
  const search = req.query.search as string | undefined;
  
  let query = db.select().from(usersTable);
  const filters: any[] = [];
  
  if (role) filters.push(eq(usersTable.role, role));
  if (search) filters.push(or(
    ilike(usersTable.fullName, `%${search}%`),
    ilike(usersTable.username, `%${search}%`)
  ));
  
  let users;
  if (filters.length === 1) {
    users = await db.select().from(usersTable).where(filters[0]);
  } else if (filters.length > 1) {
    const { and } = await import("drizzle-orm");
    users = await db.select().from(usersTable).where(and(...filters));
  } else {
    users = await db.select().from(usersTable);
  }
  
  res.json(users.map(formatUser));
});

router.get("/users/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  const users = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!users.length) { res.status(404).json({ error: "User not found" }); return; }
  
  res.json(formatUser(users[0]));
});

router.patch("/users/:id", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  if (authUser.id !== id && authUser.role !== "admin") {
    res.status(403).json({ error: "Forbidden" }); return;
  }
  
  const schema = z.object({
    fullName: z.string().optional(),
    email: z.string().optional(),
    grade: z.string().optional(),
    subjects: z.array(z.string()).optional(),
    bio: z.string().optional(),
    phone: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  const updateData: any = {};
  if (body.fullName) updateData.fullName = body.fullName;
  if (body.email) updateData.email = body.email;
  if (body.grade !== undefined) updateData.grade = body.grade;
  if (body.subjects) updateData.subjects = body.subjects;
  if (body.bio !== undefined) updateData.bio = body.bio;
  if (body.phone !== undefined) updateData.phone = body.phone;
  
  const [updated] = await db.update(usersTable).set(updateData).where(eq(usersTable.id, id)).returning();
  res.json(formatUser(updated));
});

export default router;
