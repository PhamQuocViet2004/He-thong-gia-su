import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { postsTable, usersTable, subjectsTable, matchesTable, classesTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";

const router: IRouter = Router();

function formatPost(post: any, user: any, subject: any, linkedClass?: any) {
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
    isNegotiable: post.isNegotiable,
    schedule: post.schedule,
    grade: post.grade,
    status: post.status,
    location: post.location,
    learningMode: post.learningMode,
    classId: post.classId ?? null,
    class: linkedClass ?? null,
    createdAt: post.createdAt.toISOString(),
  };
}

router.get("/posts", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const type = req.query.type as string | undefined;
  const subjectId = req.query.subjectId ? parseInt(req.query.subjectId as string) : undefined;
  const userId = req.query.userId ? parseInt(req.query.userId as string) : undefined;
  const status = req.query.status as string | undefined;
  
  const filters: any[] = [];
  if (type) filters.push(eq(postsTable.type, type));
  if (subjectId) filters.push(eq(postsTable.subjectId, subjectId));
  if (userId) filters.push(eq(postsTable.userId, userId));
  if (status) filters.push(eq(postsTable.status, status));
  else filters.push(eq(postsTable.status, "active"));
  
  const posts = await db.select().from(postsTable).where(and(...filters)).orderBy(postsTable.createdAt);
  
  if (!posts.length) { res.json([]); return; }

  // Batch fetch users, subjects and classes
  const userIds = [...new Set(posts.map(p => p.userId))];
  const subjectIds = [...new Set(posts.map(p => p.subjectId))];
  const classIds = [...new Set(posts.map(p => p.classId).filter((cid): cid is number => !!cid))];

  const [allUsers, allSubjects, allClasses] = await Promise.all([
    db.select().from(usersTable).where(inArray(usersTable.id, userIds)),
    db.select().from(subjectsTable).where(inArray(subjectsTable.id, subjectIds)),
    classIds.length ? db.select().from(classesTable).where(inArray(classesTable.id, classIds)) : Promise.resolve([]),
  ]);

  const userMap = new Map(allUsers.map(u => [u.id, u]));
  const subjectMap = new Map(allSubjects.map(s => [s.id, s]));
  const classMap = new Map(allClasses.map(c => [c.id, { id: c.id, name: c.name, schedule: c.schedule, status: c.status }]));

  const result = posts.map(post =>
    formatPost(
      post,
      userMap.get(post.userId),
      subjectMap.get(post.subjectId),
      post.classId ? classMap.get(post.classId) : null
    )
  );
  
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
    isNegotiable: z.boolean().optional(),
    schedule: z.string().optional(),
    grade: z.string().optional(),
    location: z.string().optional(),
    learningMode: z.string().optional(),
    classId: z.number().int().nullable().optional(), // Gắn lớp học có sẵn (chỉ cho loại "teach" của giáo viên)
  });
  
  const body = schema.parse(req.body);

  // Validate classId: Only teach posts by teachers/tutors/admins can have classId
  let resolvedClassId: number | null = null;
  if (body.type === "teach" && body.classId) {
    if (user.role === "student") {
      res.status(403).json({ error: "Học sinh không thể tạo bài đăng dạy kèm hoặc liên kết lớp học" });
      return;
    }
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, body.classId)).limit(1);
    if (!cls) {
      res.status(404).json({ error: "Không tìm thấy lớp học được chọn" });
      return;
    }
    if (cls.teacherId !== user.id && user.role !== "admin") {
      res.status(403).json({ error: "Bạn chỉ có thể liên kết với lớp học do chính bạn giảng dạy" });
      return;
    }
    resolvedClassId = cls.id;
  }

  const [{ insertId: postId }] = await db.insert(postsTable).values({
    type: body.type,
    title: body.title,
    description: body.description,
    subjectId: body.subjectId,
    userId: user.id,
    availableTimes: body.availableTimes || [],
    pricePerHour: body.pricePerHour,
    isNegotiable: body.isNegotiable !== undefined ? body.isNegotiable : true,
    schedule: body.schedule,
    grade: body.grade,
    location: body.location,
    learningMode: body.learningMode || "online",
    classId: resolvedClassId,
    status: "active",
  });
  
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, postId)).limit(1);
  const [postUser] = await db.select().from(usersTable).where(eq(usersTable.id, post.userId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, post.subjectId)).limit(1);

  let linkedClass = null;
  if (post.classId) {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, post.classId)).limit(1);
    if (cls) linkedClass = { id: cls.id, name: cls.name, schedule: cls.schedule, status: cls.status };
  }

  const formattedPost = formatPost(post, postUser, subject, linkedClass);

  // Emit socket event for real-time marketplace
  const io = req.app.get("io");
  if (io) {
    io.emit("new_post", formattedPost);
  }
  
  res.status(201).json(formattedPost);
});

router.get("/posts/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  
  const [postUser] = await db.select().from(usersTable).where(eq(usersTable.id, post.userId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, post.subjectId)).limit(1);
  
  let linkedClass = null;
  if (post.classId) {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, post.classId)).limit(1);
    if (cls) linkedClass = { id: cls.id, name: cls.name, schedule: cls.schedule, status: cls.status };
  }

  res.json(formatPost(post, postUser, subject, linkedClass));
});

router.patch("/posts/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = parseInt(req.params.id as string);
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  if (post.userId !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" }); return;
  }

  const schema = z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    pricePerHour: z.number().optional(),
    isNegotiable: z.boolean().optional(),
    schedule: z.string().optional(),
    grade: z.string().optional(),
    location: z.string().optional(),
    learningMode: z.string().optional(),
    status: z.enum(["active", "closed"]).optional(),
    classId: z.number().int().nullable().optional(),
  });

  const body = schema.parse(req.body);

  // Validate classId:
  // - If learn post or student user: do not allow linking class
  // - If teach post and classId is a number: verify ownership
  if (body.classId !== undefined) {
    if (post.type !== "teach" || user.role === "student") {
      body.classId = null;
    } else if (body.classId !== null) {
      const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, body.classId)).limit(1);
      if (!cls) {
        res.status(404).json({ error: "Không tìm thấy lớp học được chọn" });
        return;
      }
      if (cls.teacherId !== user.id && user.role !== "admin") {
        res.status(403).json({ error: "Bạn chỉ có thể liên kết với lớp học do chính bạn giảng dạy" });
        return;
      }
    }
  }

  await db.update(postsTable).set(body).where(eq(postsTable.id, id));

  const [updated] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  const [postUser2] = await db.select().from(usersTable).where(eq(usersTable.id, updated.userId)).limit(1);
  const [subject2] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, updated.subjectId)).limit(1);

  let linkedClass = null;
  if (updated.classId) {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, updated.classId)).limit(1);
    if (cls) linkedClass = { id: cls.id, name: cls.name, schedule: cls.schedule, status: cls.status };
  }

  const formatted = formatPost(updated, postUser2, subject2, linkedClass);

  // Emit socket event
  const io = req.app.get("io");
  if (io) io.emit("update_post", formatted);

  res.json(formatted);
});

router.delete("/posts/:id", async (req: Request, res: Response) => {

  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const [post] = await db.select().from(postsTable).where(eq(postsTable.id, id)).limit(1);
  if (!post) { res.status(404).json({ error: "Post not found" }); return; }
  if (post.userId !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Forbidden" }); return;
  }
  
  // Xóa các yêu cầu kết nối liên quan đến bài viết này trước (tránh lỗi Foreign Key)
  await db.delete(matchesTable).where(eq(matchesTable.postId, id));
  
  await db.delete(postsTable).where(eq(postsTable.id, id));
  res.status(204).send();
});

export default router;
