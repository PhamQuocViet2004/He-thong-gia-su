import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { postsTable, usersTable, subjectsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";

const router: IRouter = Router();

function formatPost(post: any, user: any, subject: any) {
  return {
    id: post.id,
    type: post.type,
    title: post.title,
    description: post.description,
    subjectId: post.subjectId,
    subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
    userId: post.userId,
    user: user ? formatUser(user) : null,
    availableTimes: post.availableTimes || [],
    pricePerHour: post.pricePerHour,
    grade: post.grade,
    status: post.status,
    location: post.location,
    createdAt: post.createdAt.toISOString(),
  };
}

router.get("/posts", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const type = req.query.type as string | undefined;
  const subjectId = req.query.subjectId ? parseInt(req.query.subjectId as string) : undefined;
  const status = req.query.status as string | undefined;
  
  const filters: any[] = [];
  if (type) filters.push(eq(postsTable.type, type));
  if (subjectId) filters.push(eq(postsTable.subjectId, subjectId));
  if (status) filters.push(eq(postsTable.status, status));
  else filters.push(eq(postsTable.status, "active"));
  
  const posts = await db.select().from(postsTable).where(and(...filters)).orderBy(postsTable.createdAt);
  
  const result = await Promise.all(posts.map(async (post) => {
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, post.userId)).limit(1);
    const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, post.subjectId)).limit(1);
    return formatPost(post, user, subject);
  }));
  
  res.json(result);
});

router.post("/posts", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    type: z.enum(["teach", "learn"]),
    title: z.string(),
    description: z.string().optional(),
    subjectId: z.number().int(),
    availableTimes: z.array(z.string()).optional(),
    pricePerHour: z.number().optional(),
    grade: z.string().optional(),
    location: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  const [post] = await db.insert(postsTable).values({
    type: body.type,
    title: body.title,
    description: body.description,
    subjectId: body.subjectId,
    userId: user.id,
    availableTimes: body.availableTimes || [],
    pricePerHour: body.pricePerHour,
    grade: body.grade,
    location: body.location,
    status: "active",
  }).returning();
  
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, post.subjectId)).limit(1);
  res.status(201).json(formatPost(post, user, subject));
});

router.get("/posts/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  
  const [postUser] = await db.select().from(usersTable).where(eq(usersTable.id, post.userId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, post.subjectId)).limit(1);
  
  res.json(formatPost(post, postUser, subject));
});

router.delete("/posts/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  if (post.userId !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" }); return;
  }
  
  await db.delete(postsTable).where(eq(postsTable.id, id));
  res.status(204).send();
});

export default router;
