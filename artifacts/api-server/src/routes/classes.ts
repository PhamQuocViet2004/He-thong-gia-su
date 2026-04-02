import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  classesTable,
  classStudentsTable,
  assignmentsTable,
  documentsTable,
  usersTable,
  subjectsTable,
  channelsTable,
  channelParticipantsTable,
} from "@workspace/db";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { randomUUID } from "crypto";

const router: IRouter = Router();

async function formatClass(cls: any) {
  const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, cls.teacherId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, cls.subjectId)).limit(1);
  
  const studentRows = await db.select()
    .from(classStudentsTable)
    .where(eq(classStudentsTable.classId, cls.id));
  
  const students = await Promise.all(
    studentRows.map(async (sr) => {
      const [u] = await db.select().from(usersTable).where(eq(usersTable.id, sr.studentId)).limit(1);
      return u ? formatUser(u) : null;
    })
  );
  
  return {
    id: cls.id,
    name: cls.name,
    subjectId: cls.subjectId,
    subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
    teacherId: cls.teacherId,
    teacher: teacher ? formatUser(teacher) : null,
    students: students.filter(Boolean),
    schedule: cls.schedule,
    startTime: cls.startTime?.toISOString(),
    endTime: cls.endTime?.toISOString(),
    status: cls.status,
    meetingRoomId: cls.meetingRoomId,
    description: cls.description,
    channelId: cls.channelId,
    createdAt: cls.createdAt.toISOString(),
  };
}

router.get("/classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  let classIds: number[] = [];
  
  if (user.role === "admin") {
    const all = await db.select().from(classesTable);
    classIds = all.map(c => c.id);
  } else {
    // Teacher's classes
    const teacherClasses = await db.select().from(classesTable).where(eq(classesTable.teacherId, user.id));
    // Student's enrolled classes
    const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
    classIds = [...new Set([...teacherClasses.map(c => c.id), ...enrolledRows.map(r => r.classId)])];
  }
  
  const classes = await Promise.all(
    classIds.map(async (id) => {
      const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
      return cls ? formatClass(cls) : null;
    })
  );
  
  res.json(classes.filter(Boolean));
});

router.post("/classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    name: z.string(),
    subjectId: z.number().int(),
    studentIds: z.array(z.number().int()).optional(),
    schedule: z.string().optional(),
    startTime: z.string(),
    endTime: z.string(),
    description: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  
  // Create a channel for this class
  const [channel] = await db.insert(channelsTable).values({
    name: body.name,
    type: "class",
  }).returning();
  
  // Add teacher to channel
  await db.insert(channelParticipantsTable).values({ channelId: channel.id, userId: user.id });
  
  const [cls] = await db.insert(classesTable).values({
    name: body.name,
    subjectId: body.subjectId,
    teacherId: user.id,
    schedule: body.schedule,
    startTime: body.startTime ? new Date(body.startTime) : undefined,
    endTime: body.endTime ? new Date(body.endTime) : undefined,
    status: "upcoming",
    meetingRoomId: randomUUID(),
    description: body.description,
    channelId: channel.id,
  }).returning();
  
  // Enroll students
  if (body.studentIds) {
    for (const sid of body.studentIds) {
      await db.insert(classStudentsTable).values({ classId: cls.id, studentId: sid });
      await db.insert(channelParticipantsTable).values({ channelId: channel.id, userId: sid });
    }
  }
  
  res.status(201).json(await formatClass(cls));
});

router.get("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }
  
  res.json(await formatClass(cls));
});

// Assignments
router.get("/classes/:id/assignments", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id);
  const assignments = await db.select().from(assignmentsTable).where(eq(assignmentsTable.classId, classId));
  
  res.json(assignments.map(a => ({
    id: a.id,
    classId: a.classId,
    title: a.title,
    description: a.description,
    dueDate: a.dueDate.toISOString(),
    fileUrl: a.fileUrl,
    status: a.status,
    submissions: a.submissions || 0,
    createdAt: a.createdAt.toISOString(),
  })));
});

router.post("/classes/:id/assignments", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id);
  const schema = z.object({
    title: z.string(),
    description: z.string().optional(),
    dueDate: z.string(),
    fileUrl: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  const [assignment] = await db.insert(assignmentsTable).values({
    classId,
    title: body.title,
    description: body.description,
    dueDate: new Date(body.dueDate),
    fileUrl: body.fileUrl,
    status: "active",
  }).returning();
  
  res.status(201).json({
    id: assignment.id,
    classId: assignment.classId,
    title: assignment.title,
    description: assignment.description,
    dueDate: assignment.dueDate.toISOString(),
    fileUrl: assignment.fileUrl,
    status: assignment.status,
    submissions: assignment.submissions || 0,
    createdAt: assignment.createdAt.toISOString(),
  });
});

export default router;
