import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { matchesTable, usersTable, subjectsTable, postsTable, notificationsTable } from "@workspace/db";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";

const router: IRouter = Router();

async function formatMatch(match: any) {
  const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, match.teacherId)).limit(1);
  const [student] = await db.select().from(usersTable).where(eq(usersTable.id, match.studentId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, match.subjectId)).limit(1);
  
  return {
    id: match.id,
    teacherId: match.teacherId,
    teacher: teacher ? formatUser(teacher) : null,
    studentId: match.studentId,
    student: student ? formatUser(student) : null,
    subjectId: match.subjectId,
    subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
    postId: match.postId,
    status: match.status,
    message: match.message,
    createdAt: match.createdAt.toISOString(),
  };
}

router.get("/matches", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const matches = await db.select().from(matchesTable)
    .where(or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)));
  
  const result = await Promise.all(matches.map(formatMatch));
  res.json(result);
});

router.post("/matches", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    postId: z.number().int(),
    message: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  
  // Get post to find subject and the other party
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, body.postId)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  
  let teacherId: number;
  let studentId: number;
  
  // If post is "teach", the poster is teacher, requester is student
  // If post is "learn", the poster is student, requester is teacher
  if (post.type === "teach") {
    teacherId = post.userId;
    studentId = user.id;
  } else {
    teacherId = user.id;
    studentId = post.userId;
  }
  
  const [match] = await db.insert(matchesTable).values({
    teacherId,
    studentId,
    subjectId: post.subjectId,
    postId: body.postId,
    status: "pending",
    message: body.message,
  }).returning();
  
  // Send notification to post owner
  await db.insert(notificationsTable).values({
    userId: post.userId,
    type: "match_request",
    title: "Yêu cầu kết nối mới",
    message: `${user.fullName} muốn kết nối với bạn để học/dạy`,
    refId: match.id,
    refType: "match",
    isRead: false,
  });
  
  res.status(201).json(await formatMatch(match));
});

router.patch("/matches/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  const schema = z.object({ status: z.enum(["accepted", "declined"]) });
  const body = schema.parse(req.body);
  
  const [match] = await db.select().from(matchesTable).where(eq(matchesTable.id, id)).limit(1);
  if (!match) { res.status(404).json({ error: "Match not found" }); return; }
  
  // Only the post owner (receiver) can accept/decline
  const [updated] = await db.update(matchesTable).set({ status: body.status }).where(eq(matchesTable.id, id)).returning();
  
  // Notify requester
  const requesterId = match.teacherId === user.id ? match.studentId : match.teacherId;
  await db.insert(notificationsTable).values({
    userId: requesterId,
    type: "match_accepted",
    title: body.status === "accepted" ? "Yêu cầu được chấp nhận" : "Yêu cầu bị từ chối",
    message: `${user.fullName} đã ${body.status === "accepted" ? "chấp nhận" : "từ chối"} yêu cầu kết nối của bạn`,
    refId: match.id,
    refType: "match",
    isRead: false,
  });
  
  res.json(await formatMatch(updated));
});

export default router;
