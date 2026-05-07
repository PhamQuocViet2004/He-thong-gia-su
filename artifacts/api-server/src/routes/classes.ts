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
  messagesTable,
  attendanceTable
} from "@workspace/db";
import { eq, or, and, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { randomUUID } from "crypto";

const router: IRouter = Router();

async function fetchAndFormatClass(cls: any) {
  const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, cls.teacherId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, cls.subjectId)).limit(1);
  
  const studentRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, cls.id));
  const studentIds = studentRows.map(r => r.studentId);
  
  const students = studentIds.length 
    ? await db.select().from(usersTable).where(inArray(usersTable.id, studentIds))
    : [];
    
  return formatClass(cls, teacher, subject, students);
}

function formatClass(
  cls: any,
  teacher: any,
  subject: any,
  students: any[]
) {
  return {
    id: cls.id,
    name: cls.name,
    subjectId: cls.subjectId,
    subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
    teacherId: cls.teacherId,
    teacher: teacher ? formatUser(teacher) : null,
    students: students.map(u => formatUser(u)),
    schedule: cls.schedule,
    startTime: cls.startTime?.getTime(),
    endTime: cls.endTime?.getTime(),
    status: cls.status,
    completionRequestedById: cls.completionRequestedById,
    meetingRoomId: cls.meetingRoomId,
    description: cls.description,
    channelId: cls.channelId,
    createdAt: cls.createdAt.getTime(),
  };
}

router.get("/classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  let classes: any[];
  
  if (user.role === "admin") {
    classes = await db.select().from(classesTable);
  } else {
    // Teacher's classes + Student's enrolled classes in 2 parallel queries
    const [teacherClasses, enrolledRows] = await Promise.all([
      db.select().from(classesTable).where(eq(classesTable.teacherId, user.id)),
      db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id)),
    ]);
    const enrolledClassIds = enrolledRows.map(r => r.classId);
    const enrolledClasses = enrolledClassIds.length
      ? await db.select().from(classesTable).where(inArray(classesTable.id, enrolledClassIds))
      : [];
    // Merge and deduplicate
    const seen = new Set<number>();
    classes = [];
    for (const c of [...teacherClasses, ...enrolledClasses]) {
      if (!seen.has(c.id)) { seen.add(c.id); classes.push(c); }
    }
  }

  if (!classes.length) { res.json([]); return; }

  // Batch fetch all referenced teachers, subjects, and student enrollments
  const teacherIds = [...new Set(classes.map(c => c.teacherId))];
  const subjectIds = [...new Set(classes.map(c => c.subjectId))];
  const classIds = classes.map(c => c.id);

  const [allTeachers, allSubjects, allEnrollments] = await Promise.all([
    db.select().from(usersTable).where(inArray(usersTable.id, teacherIds)),
    db.select().from(subjectsTable).where(inArray(subjectsTable.id, subjectIds)),
    db.select().from(classStudentsTable).where(inArray(classStudentsTable.classId, classIds)),
  ]);

  // Fetch all student users in one query
  const studentIds = [...new Set(allEnrollments.map(e => e.studentId))];
  const allStudents = studentIds.length
    ? await db.select().from(usersTable).where(inArray(usersTable.id, studentIds))
    : [];

  // Build lookup Maps
  const teacherMap = new Map(allTeachers.map(u => [u.id, u]));
  const subjectMap = new Map(allSubjects.map(s => [s.id, s]));
  const studentMap = new Map(allStudents.map(u => [u.id, u]));
  const enrollmentsByClass = new Map<number, any[]>();
  for (const e of allEnrollments) {
    if (!enrollmentsByClass.has(e.classId)) enrollmentsByClass.set(e.classId, []);
    const student = studentMap.get(e.studentId);
    if (student) enrollmentsByClass.get(e.classId)!.push(student);
  }

  const result = classes.map(cls =>
    formatClass(cls, teacherMap.get(cls.teacherId), subjectMap.get(cls.subjectId), enrollmentsByClass.get(cls.id) ?? [])
  );

  res.json(result);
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
  const [{ insertId: channelId }] = await db.insert(channelsTable).values({
    name: body.name,
    type: "class",
  });
  
  const [channel] = await db.select().from(channelsTable).where(eq(channelsTable.id, channelId)).limit(1);
  
  // Add teacher to channel
  await db.insert(channelParticipantsTable).values({ channelId: channel.id, userId: user.id });
  
  const [{ insertId: classId }] = await db.insert(classesTable).values({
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
  });

  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
  
  // Enroll students
  if (body.studentIds) {
    for (const sid of body.studentIds) {
      await db.insert(classStudentsTable).values({ classId: cls.id, studentId: sid });
      await db.insert(channelParticipantsTable).values({ channelId: channel.id, userId: sid });
    }
  }
  
  res.status(201).json(await fetchAndFormatClass(cls));
});

router.get("/classes/:id/channels", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const channels = await db.select().from(channelsTable).where(eq(channelsTable.classId, classId));
  res.json(channels);
});

router.get("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }
  
  res.json(await fetchAndFormatClass(cls));
});

router.patch("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const schema = z.object({ status: z.enum(["completion_requested", "completed"]) });
  const body = schema.parse(req.body);
  
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }
  
  if (body.status === "completion_requested") {
    await db.update(classesTable).set({ 
      status: "completion_requested",
      completionRequestedById: user.id
    }).where(eq(classesTable.id, id));
  } else if (body.status === "completed") {
    // Determine the other party
    // To complete, the current user must NOT be the one who requested it.
    if (cls.completionRequestedById === user.id) {
      res.status(400).json({ error: "Bạn đang chờ đối phương xác nhận" });
      return;
    }
    await db.update(classesTable).set({ 
      status: "completed",
    }).where(eq(classesTable.id, id));
  }
  
  const [updated] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  res.json(await fetchAndFormatClass(updated));
});

// Teacher: Delete a completed class (cascading cleanup)
router.delete("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Không tìm thấy lớp học" }); return; }
  if (cls.teacherId !== user.id) { res.status(403).json({ error: "Chỉ giáo viên mới có thể xóa lớp học" }); return; }
  if (cls.status !== "completed") { res.status(400).json({ error: "Chỉ có thể xóa lớp học đã hoàn thành" }); return; }

  try {
    // 1. Try to delete schedule requests (table may not exist yet)
    try {
      const { scheduleRequestsTable } = await import("@workspace/db");
      await db.delete(scheduleRequestsTable).where(eq(scheduleRequestsTable.classId, id));
    } catch (e) { console.error("Skip schedule_requests delete:", (e as any).message); }

    // 2. Delete submissions then assignments
    try {
      const { submissionsTable } = await import("@workspace/db");
      const asgns = await db.select().from(assignmentsTable).where(eq(assignmentsTable.classId, id));
      for (const a of asgns) {
        await db.delete(submissionsTable).where(eq(submissionsTable.assignmentId, a.id));
      }
    } catch (e) { console.error("Skip submissions delete:", (e as any).message); }

    await db.delete(assignmentsTable).where(eq(assignmentsTable.classId, id));

    // 3. Delete documents
    await db.delete(documentsTable).where(eq(documentsTable.classId, id));

    // 4. Try to unlink reviews (keep them on the teacher's profile)
    try {
      const { reviewsTable } = await import("@workspace/db");
      await db.update(reviewsTable).set({ classId: null } as any).where(eq(reviewsTable.classId, id));
    } catch (e) { console.error("Skip reviews delete:", (e as any).message); }

    // 5. Cleanup channel — must NULL out the FK on classes FIRST before deleting channel row
    if (cls.channelId) {
      // Detach channel reference from class to avoid FK constraint error
      await db.update(classesTable).set({ channelId: null } as any).where(eq(classesTable.id, id));
      await db.delete(messagesTable).where(eq(messagesTable.channelId, cls.channelId));
      await db.delete(channelParticipantsTable).where(eq(channelParticipantsTable.channelId, cls.channelId));
      await db.delete(channelsTable).where(eq(channelsTable.id, cls.channelId));
    }

    // 6. Remove enrolled students
    await db.delete(classStudentsTable).where(eq(classStudentsTable.classId, id));

    // 7. Delete the class
    await db.delete(classesTable).where(eq(classesTable.id, id));

    res.json({ ok: true, message: "Đã xóa lớp học thành công" });
  } catch (err: any) {
    console.error("DELETE /classes/:id error:", err);
    res.status(500).json({ error: err.message || "Lỗi xóa lớp học" });
  }
});

// Assignments
router.get("/classes/:id/assignments", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const assignments = await db.select().from(assignmentsTable).where(eq(assignmentsTable.classId, classId));
  
  res.json(assignments.map(a => ({
    id: a.id,
    classId: a.classId,
    title: a.title,
    description: a.description,
    dueDate: a.dueDate.getTime(),
    fileUrl: a.fileUrl,
    status: a.status,
    submissions: a.submissions || 0,
    createdAt: a.createdAt.getTime(),
  })));
});

router.post("/classes/:id/assignments", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const schema = z.object({
    title: z.string(),
    description: z.string().optional(),
    dueDate: z.string(),
    fileUrl: z.string().optional(),
    linkUrl: z.string().optional(),
    maxPoints: z.number().int().default(100),
    attachmentType: z.enum(["view", "edit", "copy"]).default("view"),
  });
  
  const body = schema.parse(req.body);
  const [{ insertId: assignmentId }] = await db.insert(assignmentsTable).values({
    classId,
    title: body.title,
    description: body.description,
    dueDate: new Date(body.dueDate),
    fileUrl: body.fileUrl,
    linkUrl: body.linkUrl,
    maxPoints: body.maxPoints,
    attachmentType: body.attachmentType,
    status: "active",
  } as any);

  const [assignment] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, assignmentId)).limit(1);

  // Send notifications to all students in the class
  const students = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, classId));
  const { notificationsTable } = await import("@workspace/db");
  for (const s of students) {
    await db.insert(notificationsTable).values({
      userId: s.studentId,
      type: "assignment",
      title: "Bài tập mới",
      message: `Bạn có bài tập mới: ${body.title}. Hạn chót: ${new Date(body.dueDate).toLocaleString()}`,
      refId: assignmentId,
      refType: "assignment",
    });
  }
  
  res.status(201).json({
    id: assignment.id,
    classId: assignment.classId,
    title: assignment.title,
    description: assignment.description,
    dueDate: assignment.dueDate.getTime(),
    fileUrl: assignment.fileUrl,
    linkUrl: assignment.linkUrl,
    maxPoints: assignment.maxPoints,
    attachmentType: assignment.attachmentType,
    status: assignment.status,
    submissions: assignment.submissions || 0,
    createdAt: assignment.createdAt.getTime(),
  });
});

// Submissions
router.get("/classes/:id/assignments/:assignmentId/submissions", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const assignmentId = parseInt(req.params.assignmentId as string);
  const { submissionsTable } = await import("@workspace/db");
  
  let submissions;
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, parseInt(req.params.id as string))).limit(1);
  
  if (cls.teacherId === user.id) {
    submissions = await db.select().from(submissionsTable).where(eq(submissionsTable.assignmentId, assignmentId));
  } else {
    submissions = await db.select().from(submissionsTable).where(
      and(eq(submissionsTable.assignmentId, assignmentId), eq(submissionsTable.studentId, user.id))
    );
  }
  
  const result = await Promise.all(submissions.map(async (s) => {
    const [u] = await db.select().from(usersTable).where(eq(usersTable.id, s.studentId)).limit(1);
    return {
      ...s,
      student: u ? formatUser(u) : null,
      createdAt: s.createdAt.getTime()
    };
  }));
  
  res.json(result);
});

router.post("/classes/:id/assignments/:assignmentId/submissions", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const assignmentId = parseInt(req.params.assignmentId as string);
  const { submissionsTable } = await import("@workspace/db");
  
  const schema = z.object({
    content: z.string().optional(),
    fileUrl: z.string().optional(),
    linkUrl: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  
  const [assignmentData] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, assignmentId)).limit(1);
  const isLate = assignmentData && new Date() > new Date(assignmentData.dueDate);

  const [{ insertId }] = await db.insert(submissionsTable).values({
    assignmentId,
    studentId: user.id,
    content: body.content,
    fileUrl: body.fileUrl,
    linkUrl: body.linkUrl,
    status: "submitted",
    isLate,
  } as any);

  await db.update(assignmentsTable).set({ 
    submissions: sql`submissions + 1` 
  }).where(eq(assignmentsTable.id, assignmentId));
  
  const [s] = await db.select().from(submissionsTable).where(eq(submissionsTable.id, insertId)).limit(1);
  res.status(201).json({ ...s, createdAt: s.createdAt.getTime() });
});

// Delete (Unsubmit) Submission
router.delete("/classes/:id/assignments/:assignmentId/submissions/:submissionId", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const submissionId = parseInt(req.params.submissionId as string);
  const assignmentId = parseInt(req.params.assignmentId as string);
  const { submissionsTable } = await import("@workspace/db");

  const [s] = await db.select().from(submissionsTable).where(eq(submissionsTable.id, submissionId)).limit(1);
  if (!s) { res.status(404).json({ error: "Submission not found" }); return; }
  if (s.studentId !== user.id) { res.status(403).json({ error: "Chỉ người nộp mới có thể hủy nộp" }); return; }

  // Increment unsubmit count and then delete
  await db.delete(submissionsTable).where(eq(submissionsTable.id, submissionId));
  
  await db.update(assignmentsTable).set({ 
    submissions: sql`GREATEST(0, submissions - 1)` 
  }).where(eq(assignmentsTable.id, assignmentId));

  res.json({ ok: true, message: "Đã hủy nộp bài tập" });
});

router.patch("/classes/:id/assignments/:assignmentId/submissions/:submissionId", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const submissionId = parseInt(req.params.submissionId as string);
  const { submissionsTable, notificationsTable } = await import("@workspace/db");
  
  const schema = z.object({
    grade: z.string().optional(),
    feedback: z.string().optional(),
    status: z.enum(["graded", "returned"]).optional(),
  });
  
  const body = schema.parse(req.body);
  
  await db.update(submissionsTable).set({
    ...body,
    status: body.status || "graded"
  }).where(eq(submissionsTable.id, submissionId));
  
  // Send notification to student when graded
  const [s] = await db.select().from(submissionsTable).where(eq(submissionsTable.id, submissionId)).limit(1);
  if (s && body.grade) {
    const assignmentId = parseInt(req.params.assignmentId as string);
    const [assignment] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, assignmentId)).limit(1);
    await db.insert(notificationsTable).values({
      userId: s.studentId,
      type: "grade",
      title: "Bài tập đã được chấm điểm",
      message: `Bài "${assignment?.title}" được chấm ${body.grade} điểm.${body.feedback ? ` Nhận xét: ${body.feedback}` : ""}`,
      refId: assignmentId,
      refType: "assignment",
    });
  }
  
  res.json({ ...s, createdAt: s.createdAt.getTime() });
});

// Teacher: Delete assignment
router.delete("/classes/:id/assignments/:assignmentId", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const assignmentId = parseInt(req.params.assignmentId as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
  if (!cls || cls.teacherId !== user.id) { res.status(403).json({ error: "Chỉ giáo viên mới được xóa bài tập" }); return; }
  
  const { submissionsTable } = await import("@workspace/db");
  await db.delete(submissionsTable).where(eq(submissionsTable.assignmentId, assignmentId));
  await db.delete(assignmentsTable).where(eq(assignmentsTable.id, assignmentId));
  
  res.json({ ok: true });
});

// Teacher: Edit assignment
router.patch("/classes/:id/assignments/:assignmentId", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const assignmentId = parseInt(req.params.assignmentId as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
  if (!cls || cls.teacherId !== user.id) { res.status(403).json({ error: "Forbidden" }); return; }
  
  const schema = z.object({
    title: z.string().optional(),
    description: z.string().optional(),
    dueDate: z.string().optional(),
    fileUrl: z.string().optional(),
    linkUrl: z.string().optional(),
  });
  const body = schema.parse(req.body);
  const updateData: any = { ...body };
  if (body.dueDate) updateData.dueDate = new Date(body.dueDate);
  
  await db.update(assignmentsTable).set(updateData).where(eq(assignmentsTable.id, assignmentId));
  const [updated] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, assignmentId)).limit(1);
  res.json({ ...updated, dueDate: updated.dueDate.getTime(), createdAt: updated.createdAt.getTime() });
});

// Student: Cancel/withdraw submission (only before deadline)
router.delete("/classes/:id/assignments/:assignmentId/submissions/:submissionId", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const assignmentId = parseInt(req.params.assignmentId as string);
  const submissionId = parseInt(req.params.submissionId as string);
  const { submissionsTable } = await import("@workspace/db");
  
  const [assignment] = await db.select().from(assignmentsTable).where(eq(assignmentsTable.id, assignmentId)).limit(1);
  if (!assignment) { res.status(404).json({ error: "Không tìm thấy bài tập" }); return; }
  
  if (new Date() > assignment.dueDate) {
    res.status(400).json({ error: "Đã hết hạn nộp bài, không thể hủy" });
    return;
  }
  
  const [submission] = await db.select().from(submissionsTable).where(eq(submissionsTable.id, submissionId)).limit(1);
  if (!submission || submission.studentId !== user.id) { res.status(403).json({ error: "Forbidden" }); return; }
  if (submission.status === "graded") { res.status(400).json({ error: "Bài đã được chấm điểm, không thể hủy" }); return; }
  
  await db.delete(submissionsTable).where(eq(submissionsTable.id, submissionId));
  await db.update(assignmentsTable).set({ submissions: sql`GREATEST(submissions - 1, 0)` }).where(eq(assignmentsTable.id, assignmentId));
  
  res.json({ ok: true });
});

// Schedule change requests
router.post("/classes/:id/schedule-request", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
  if (!cls || cls.teacherId !== user.id) { res.status(403).json({ error: "Chỉ giáo viên mới có thể đề xuất đổi lịch" }); return; }
  
  const { scheduleRequestsTable } = await import("@workspace/db");
  const schema = z.object({ newSchedule: z.string(), reason: z.string().optional() });
  const body = schema.parse(req.body);
  
  await db.insert(scheduleRequestsTable).values({
    classId,
    requestedById: user.id,
    currentSchedule: cls.schedule,
    newSchedule: body.newSchedule,
    reason: body.reason,
    status: "pending",
  });
  
  // Notify all admins
  const { notificationsTable } = await import("@workspace/db");
  const admins = await db.select().from(usersTable).where(eq(usersTable.role, "admin"));
  for (const admin of admins) {
    await db.insert(notificationsTable).values({
      userId: admin.id,
      type: "schedule_request",
      title: "Yêu cầu đổi lịch học",
      message: `GV ${user.fullName} yêu cầu đổi lịch "${cls.name}": ${body.newSchedule}`,
      refId: classId,
      refType: "class",
    });
  }
  
  res.status(201).json({ ok: true, message: "Đã gửi yêu cầu đổi lịch đến Admin" });
});

// Admin: List schedule requests
router.get("/admin/schedule-requests", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }
  
  const { scheduleRequestsTable } = await import("@workspace/db");
  const requests = await db.select().from(scheduleRequestsTable);
  
  const result = await Promise.all(requests.map(async (r) => {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, r.classId)).limit(1);
    const [requester] = await db.select().from(usersTable).where(eq(usersTable.id, r.requestedById)).limit(1);
    return { ...r, className: cls?.name, requesterName: requester?.fullName, createdAt: r.createdAt.getTime() };
  }));
  
  res.json(result);
});

// Admin: Approve/reject schedule request
router.patch("/admin/schedule-requests/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }
  
  const id = parseInt(req.params.id as string);
  const { scheduleRequestsTable, notificationsTable } = await import("@workspace/db");
  const schema = z.object({ status: z.enum(["approved", "rejected"]) });
  const body = schema.parse(req.body);
  
  const [request] = await db.select().from(scheduleRequestsTable).where(eq(scheduleRequestsTable.id, id)).limit(1);
  if (!request) { res.status(404).json({ error: "Not found" }); return; }
  
  await db.update(scheduleRequestsTable).set({ status: body.status, reviewedById: user.id }).where(eq(scheduleRequestsTable.id, id));
  
  // If approved, update class schedule
  if (body.status === "approved") {
    await db.update(classesTable).set({ schedule: request.newSchedule }).where(eq(classesTable.id, request.classId));
  }
  
  // Notify the teacher
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, request.classId)).limit(1);
  await db.insert(notificationsTable).values({
    userId: request.requestedById,
    type: "schedule_response",
    title: body.status === "approved" ? "Đã duyệt đổi lịch" : "Từ chối đổi lịch",
    message: body.status === "approved" 
      ? `Yêu cầu đổi lịch "${cls?.name}" đã được Admin chấp nhận.` 
      : `Yêu cầu đổi lịch "${cls?.name}" đã bị Admin từ chối.`,
    refId: request.classId,
    refType: "class",
  });
  
  res.json({ ok: true, message: `Đã ${body.status === "approved" ? "duyệt" : "từ chối"} yêu cầu` });
});

router.delete("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }
  
  if (cls.teacherId !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Bạn không có quyền xóa lớp học này" });
    return;
  }
  
  await db.transaction(async (tx) => {
    const { submissionsTable } = await import("@workspace/db");
    const assignments = await tx.select().from(assignmentsTable).where(eq(assignmentsTable.classId, id));
    for (const a of assignments) {
      await tx.delete(submissionsTable).where(eq(submissionsTable.assignmentId, a.id));
    }
    
    await tx.delete(assignmentsTable).where(eq(assignmentsTable.classId, id));
    await tx.delete(documentsTable).where(eq(documentsTable.classId, id));
    await tx.delete(classStudentsTable).where(eq(classStudentsTable.classId, id));
    await tx.delete(classesTable).where(eq(classesTable.id, id));
    
    if (cls.channelId) {
      await tx.delete(channelParticipantsTable).where(eq(channelParticipantsTable.channelId, cls.channelId));
      await tx.delete(messagesTable).where(eq(messagesTable.channelId, cls.channelId));
      await tx.delete(channelsTable).where(eq(channelsTable.id, cls.channelId));
    }
  });
  
  res.json({ ok: true });
});

// Attendance Endpoints
router.get("/classes/:id/attendance", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const rows = await db.select().from(attendanceTable).where(eq(attendanceTable.classId, classId));
  
  const result = await Promise.all(rows.map(async (row) => {
    const [student] = await db.select().from(usersTable).where(eq(usersTable.id, row.studentId)).limit(1);
    return {
      ...row,
      student: student ? formatUser(student) : null,
      date: row.date.getTime()
    };
  }));
  
  res.json(result);
});

router.post("/classes/:id/attendance", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
  if (!cls || cls.teacherId !== user.id) { res.status(403).json({ error: "Chỉ giáo viên mới được điểm danh" }); return; }
  
  const schema = z.object({
    records: z.array(z.object({
      studentId: z.number().int(),
      status: z.enum(["present", "absent", "late"]),
      note: z.string().optional(),
      date: z.string().optional() // Default to now
    }))
  });
  
  const body = schema.parse(req.body);
  
  for (const record of body.records) {
    await db.insert(attendanceTable).values({
      classId,
      studentId: record.studentId,
      status: record.status,
      note: record.note,
      date: record.date ? new Date(record.date) : new Date()
    });
  }
  
  res.json({ ok: true, message: "Đã lưu điểm danh thành công" });
});

export default router;
