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
  attendanceTable,
  submissionsTable,
  type Submission
} from "@workspace/db";
import { eq, or, and, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { randomUUID } from "crypto";
import { sendPushNotification, createAndSendNotification } from "../lib/push";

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
    code: cls.code || String(cls.id),
    createdAt: cls.createdAt.getTime(),
  };
}

router.get("/classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  let classes: any[];
  
  if (user.role === "admin") {
    classes = await db.select().from(classesTable);
  } else if (user.role === "parent") {
    const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
    const childIds = myChildren.map(c => c.id);
    if (childIds.length > 0) {
      const childEnrolled = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.studentId, childIds));
      const childClassIds = Array.from(new Set(childEnrolled.map(r => r.classId)));
      classes = childClassIds.length 
        ? await db.select().from(classesTable).where(inArray(classesTable.id, childClassIds))
        : [];
    } else {
      classes = [];
    }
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

export async function generateUniqueClassCode(dbInstance: any = db): Promise<string> {
  while (true) {
    let code = "";
    for (let i = 0; i < 5; i++) {
      // 0 to 9 (no letters, no dashes)
      code += Math.floor(Math.random() * 10);
    }
    const [existing] = await dbInstance
      .select({ id: classesTable.id })
      .from(classesTable)
      .where(eq(classesTable.code, code))
      .limit(1);
    if (!existing) return code;
  }
}

router.post("/classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  if (user.role !== "teacher" && user.role !== "tutor" && user.role !== "admin") {
    res.status(403).json({ error: "Học sinh không có quyền tạo lớp học. Chỉ giáo viên hoặc gia sư mới có thể tạo lớp." });
    return;
  }
  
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
  
  const classCode = await generateUniqueClassCode();

  const [{ insertId: classId }] = await db.insert(classesTable).values({
    name: body.name,
    subjectId: body.subjectId,
    teacherId: user.id,
    schedule: body.schedule,
    startTime: body.startTime ? new Date(body.startTime) : undefined,
    endTime: body.endTime ? new Date(body.endTime) : undefined,
    status: "ongoing",
    meetingRoomId: randomUUID(),
    description: body.description,
    channelId: channel.id,
    code: classCode,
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
  
  // Kiểm tra quyền truy cập: Chỉ giáo viên lớp, học sinh đã tham gia, phụ huynh liên kết hoặc admin mới được xem chi tiết lớp
  if (user.role !== "admin" && user.id !== cls.teacherId) {
    const [enrolled] = await db.select()
      .from(classStudentsTable)
      .where(and(eq(classStudentsTable.classId, cls.id), eq(classStudentsTable.studentId, user.id)))
      .limit(1);

    if (!enrolled) {
      let isParentOfStudent = false;
      if (user.role === "parent") {
        const studentRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, cls.id));
        const studentIds = studentRows.map(r => r.studentId);
        if (studentIds.length > 0) {
          const children = await db.select().from(usersTable).where(and(inArray(usersTable.id, studentIds), eq(usersTable.parentId, user.id)));
          if (children.length > 0) isParentOfStudent = true;
        }
      }

      if (!isParentOfStudent) {
        res.status(403).json({ error: "Bạn không có quyền truy cập thông tin lớp học này" });
        return;
      }
    }
  }

  res.json(await fetchAndFormatClass(cls));
});

// Student: Join class using Class Code (5 digits from 1 to 9)
router.post("/classes/join", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const schema = z.object({ code: z.string().min(1, "Vui lòng nhập mã lớp học") });
  let parsed;
  try {
    parsed = schema.parse(req.body);
  } catch (e: any) {
    res.status(400).json({ error: e.errors?.[0]?.message || "Dữ liệu không hợp lệ" });
    return;
  }

  const rawCode = parsed.code.trim();
  const cleaned = rawCode.toUpperCase().replace(/^CLS-?/, "");
  const [cls] = await db.select().from(classesTable)
    .where(or(
      eq(classesTable.code, rawCode),
      eq(classesTable.code, cleaned),
      eq(classesTable.id, parseInt(cleaned) || -1)
    ))
    .limit(1);

  if (!cls) {
    res.status(404).json({
      error: `Không tìm thấy lớp học với mã "${rawCode}". Vui lòng kiểm tra lại mã gồm 5 chữ số do giáo viên cung cấp.`
    });
    return;
  }

  const classId = cls.id;

  if (cls.teacherId === user.id) {
    res.status(400).json({ error: "Bạn là giáo viên của lớp này, không thể tham gia với vai trò học sinh" });
    return;
  }

  // Check if already enrolled
  const [existing] = await db.select().from(classStudentsTable)
    .where(and(eq(classStudentsTable.classId, classId), eq(classStudentsTable.studentId, user.id)))
    .limit(1);

  if (existing) {
    res.status(400).json({ error: "Bạn đã tham gia lớp học này rồi" });
    return;
  }

  // Enroll student
  await db.insert(classStudentsTable).values({
    classId: classId,
    studentId: user.id,
  });

  // Add student to class channel if exists
  if (cls.channelId) {
    const [existingPart] = await db.select().from(channelParticipantsTable)
      .where(and(eq(channelParticipantsTable.channelId, cls.channelId), eq(channelParticipantsTable.userId, user.id)))
      .limit(1);

    if (!existingPart) {
      await db.insert(channelParticipantsTable).values({
        channelId: cls.channelId,
        userId: user.id,
      });
    }
  }

  // Notify teacher
  try {
    const io = req.app.get("io");
    await createAndSendNotification({
      io,
      userId: cls.teacherId,
      type: "class_student_joined",
      title: "Học sinh mới tham gia lớp 🎓",
      message: `Học sinh ${user.fullName} đã tham gia lớp học "${cls.name}" bằng mã lớp.`,
      refId: classId,
      refType: "class",
    });
  } catch (e) {
    // skip notification error
  }

  res.json({ ok: true, message: `Chúc mừng! Bạn đã tham gia lớp học "${cls.name}" thành công!`, classId });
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
  
  const { submissionsTable } = await import("@workspace/db");
  const userSubmissions = await db.select()
    .from(submissionsTable)
    .where(eq(submissionsTable.studentId, user.id));

  res.json(assignments.map(a => {
    const hasSubmitted = userSubmissions.some(s => s.assignmentId === a.id);
    return {
      id: a.id,
      classId: a.classId,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate.getTime(),
      fileUrl: a.fileUrl,
      status: a.status,
      submissions: a.submissions || 0,
      createdAt: a.createdAt.getTime(),
      hasSubmitted,
    };
  }));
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
  const io = req.app.get("io");
  for (const s of students) {
    const msgText = `Bạn có bài tập mới: ${body.title}. Hạn chót: ${new Date(body.dueDate).toLocaleString()}`;
    await createAndSendNotification({
      io,
      userId: s.studentId,
      type: "assignment",
      title: "Bài tập mới 📝",
      message: msgText,
      refId: assignmentId,
      refType: "assignment",
      pushTitle: "Bài tập mới 📝",
      pushBody: msgText,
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
  let submissions: Submission[] = [];
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, parseInt(req.params.id as string) || 0)).limit(1);
  if (!cls) { res.status(404).json({ error: "Không tìm thấy lớp học" }); return; }
  
  if (cls.teacherId === user.id || user.role === "teacher" || user.role === "tutor" || user.role === "admin") {
    submissions = await db.select().from(submissionsTable).where(eq(submissionsTable.assignmentId, assignmentId));
  } else if (user.role === "parent") {
    const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
    const childIds = myChildren.map(c => c.id);
    if (childIds.length > 0) {
      submissions = await db.select().from(submissionsTable).where(
        and(eq(submissionsTable.assignmentId, assignmentId), inArray(submissionsTable.studentId, childIds))
      );
    } else {
      submissions = [];
    }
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
  
  if (user.role === "parent") {
    res.status(403).json({ error: "Phụ huynh đang ở chế độ giám sát, không thể nộp bài thay học sinh." });
    return;
  }
  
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

  // Check if student already submitted this assignment
  const [existingSub] = await db.select()
    .from(submissionsTable)
    .where(and(eq(submissionsTable.assignmentId, assignmentId), eq(submissionsTable.studentId, user.id)))
    .limit(1);

  if (existingSub) {
    const isQuizSub = existingSub.content?.startsWith('[QUIZ_SUBMISSION_JSON]');
    if (isQuizSub) {
      res.status(400).json({ error: "Bài trắc nghiệm đã nộp không thể nộp lại." });
      return;
    }

    // Update existing submission
    await db.update(submissionsTable)
      .set({
        content: body.content,
        fileUrl: body.fileUrl,
        linkUrl: body.linkUrl,
        status: "submitted",
        isLate,
        submittedAt: new Date(),
      } as any)
      .where(eq(submissionsTable.id, existingSub.id));

    const [s] = await db.select().from(submissionsTable).where(eq(submissionsTable.id, existingSub.id)).limit(1);
    res.status(200).json({ ...s, createdAt: s.createdAt.getTime() });
    return;
  }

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
    const notifMsg = `Bài "${assignment?.title}" được chấm ${body.grade} điểm.${body.feedback ? ` Nhận xét: ${body.feedback}` : ""}`;
    const io = req.app.get("io");
    await createAndSendNotification({
      io,
      userId: s.studentId,
      type: "grade",
      title: "Bài tập đã được chấm điểm 📊",
      message: notifMsg,
      refId: assignmentId,
      refType: "assignment",
      pushTitle: "Kết quả bài tập 📊",
      pushBody: notifMsg,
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
  if (!cls || (Number(cls.teacherId) !== Number(user.id) && user.role !== "admin")) {
    res.status(403).json({ error: "Chỉ giáo viên phụ trách mới có thể đề xuất đổi lịch học" });
    return;
  }
  
  const { scheduleRequestsTable } = await import("@workspace/db");
  const schema = z.object({ newSchedule: z.string().min(1, "Vui lòng nhập lịch học mới"), reason: z.string().optional() });
  const body = schema.parse(req.body);
  
  const [{ insertId: reqId }] = await db.insert(scheduleRequestsTable).values({
    classId,
    requestedById: user.id,
    currentSchedule: cls.schedule,
    newSchedule: body.newSchedule,
    reason: body.reason,
    status: "pending",
  });
  
  // Notify all admins in real-time
  const io = req.app.get("io");
  const admins = await db.select().from(usersTable).where(eq(usersTable.role, "admin"));
  for (const admin of admins) {
    await createAndSendNotification({
      io,
      userId: admin.id,
      type: "schedule_request",
      title: "Yêu cầu đổi lịch học 📅",
      message: `GV ${user.fullName} yêu cầu đổi lịch lớp "${cls.name}": ${body.newSchedule}`,
      refId: classId,
      refType: "class",
      pushTitle: "Yêu cầu đổi lịch học 📅",
      pushBody: `GV ${user.fullName} yêu cầu đổi lịch lớp "${cls.name}": ${body.newSchedule}`,
    });
  }
  
  res.status(201).json({ ok: true, id: reqId, message: "Đã gửi yêu cầu đổi lịch đến Quản trị viên" });
});

// Batch schedule change request for 1 or more classes
router.post("/schedule-requests/batch", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const schema = z.object({
    classIds: z.array(z.coerce.number()).min(1, "Vui lòng chọn ít nhất một lớp học"),
    newSchedule: z.string().min(1, "Vui lòng nhập lịch học mới"),
    reason: z.string().optional(),
  });
  const body = schema.parse(req.body);

  const { scheduleRequestsTable } = await import("@workspace/db");
  const io = req.app.get("io");
  const admins = await db.select().from(usersTable).where(eq(usersTable.role, "admin"));
  let createdCount = 0;

  for (const classId of body.classIds) {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
    if (cls && (Number(cls.teacherId) === Number(user.id) || user.role === "admin")) {
      await db.insert(scheduleRequestsTable).values({
        classId,
        requestedById: user.id,
        currentSchedule: cls.schedule,
        newSchedule: body.newSchedule,
        reason: body.reason,
        status: "pending",
      });
      createdCount++;

      for (const admin of admins) {
        await createAndSendNotification({
          io,
          userId: admin.id,
          type: "schedule_request",
          title: "Yêu cầu đổi lịch học 📅",
          message: `GV ${user.fullName} yêu cầu đổi lịch lớp "${cls.name}": ${body.newSchedule}`,
          refId: classId,
          refType: "class",
        });
      }
    }
  }

  res.status(201).json({
    ok: true,
    createdCount,
    message: `Đã gửi yêu cầu đổi lịch cho ${createdCount} lớp học đến Quản trị viên`
  });
});

// Get schedule requests for a class
router.get("/classes/:id/schedule-requests", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const classId = parseInt(req.params.id as string);
  const { scheduleRequestsTable } = await import("@workspace/db");
  const requests = await db.select().from(scheduleRequestsTable)
    .where(eq(scheduleRequestsTable.classId, classId));

  const result = await Promise.all(requests.map(async (r) => {
    const [requester] = await db.select().from(usersTable).where(eq(usersTable.id, r.requestedById)).limit(1);
    return {
      id: r.id,
      classId: r.classId,
      currentSchedule: r.currentSchedule,
      newSchedule: r.newSchedule,
      reason: r.reason,
      status: r.status,
      requesterName: requester?.fullName,
      createdAt: r.createdAt.getTime(),
    };
  }));

  res.json(result);
});

// Teacher: Get all schedule requests created by the teacher
router.get("/teachers/schedule-requests", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const { scheduleRequestsTable } = await import("@workspace/db");
  const requests = await db.select().from(scheduleRequestsTable)
    .where(eq(scheduleRequestsTable.requestedById, user.id));

  const result = await Promise.all(requests.map(async (r) => {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, r.classId)).limit(1);
    return {
      id: r.id,
      classId: r.classId,
      className: cls?.name || "Lớp học",
      currentSchedule: r.currentSchedule,
      newSchedule: r.newSchedule,
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt.getTime(),
    };
  }));

  res.json(result);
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
  const { scheduleRequestsTable } = await import("@workspace/db");
  const schema = z.object({ status: z.enum(["approved", "rejected"]) });
  const body = schema.parse(req.body);
  
  const [request] = await db.select().from(scheduleRequestsTable).where(eq(scheduleRequestsTable.id, id)).limit(1);
  if (!request) { res.status(404).json({ error: "Not found" }); return; }
  
  await db.update(scheduleRequestsTable).set({ status: body.status, reviewedById: user.id }).where(eq(scheduleRequestsTable.id, id));
  
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, request.classId)).limit(1);
  const io = req.app.get("io");

  // If approved, update class schedule and notify teacher, students, and parents
  if (body.status === "approved") {
    await db.update(classesTable).set({ schedule: request.newSchedule }).where(eq(classesTable.id, request.classId));

    // 1. Notify the teacher
    const teacherMsg = `Yêu cầu đổi lịch lớp "${cls?.name}" đã được Quản trị viên chấp nhận. Lịch mới: ${request.newSchedule}`;
    await createAndSendNotification({
      io,
      userId: request.requestedById,
      type: "schedule_response",
      title: "Đã duyệt đổi lịch học 🎉",
      message: teacherMsg,
      refId: request.classId,
      refType: "class",
      pushTitle: "Đã duyệt đổi lịch học 🎉",
      pushBody: teacherMsg,
    });

    // 2. Notify ALL enrolled students in the class
    const students = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, request.classId));
    for (const s of students) {
      const studentMsg = `Lịch học của lớp "${cls?.name}" đã được cập nhật thành: ${request.newSchedule}`;
      await createAndSendNotification({
        io,
        userId: s.studentId,
        type: "class_schedule_updated",
        title: "Lịch học thay đổi 📅",
        message: studentMsg,
        refId: request.classId,
        refType: "class",
        pushTitle: `Lịch học thay đổi: ${cls?.name} 📅`,
        pushBody: studentMsg,
      });

      // 3. Notify parent if student is linked
      const [studentUser] = await db.select().from(usersTable).where(eq(usersTable.id, s.studentId)).limit(1);
      if (studentUser?.parentId) {
        const parentMsg = `Lịch học lớp "${cls?.name}" của con bạn (${studentUser.fullName}) đã được cập nhật thành: ${request.newSchedule}`;
        await createAndSendNotification({
          io,
          userId: studentUser.parentId,
          type: "class_schedule_updated",
          title: "Lịch học của con thay đổi 📅",
          message: parentMsg,
          refId: request.classId,
          refType: "class",
          pushTitle: `Lịch học của con thay đổi: ${cls?.name} 📅`,
          pushBody: parentMsg,
        });
      }
    }

    // 4. Emit global class_updated socket event
    if (io) {
      io.emit("class_updated", {
        classId: request.classId,
        schedule: request.newSchedule,
      });
    }
  } else {
    // Notify the teacher about rejection
    const teacherMsg = `Yêu cầu đổi lịch lớp "${cls?.name}" đã bị Quản trị viên từ chối. Lịch học giữ nguyên: ${request.currentSchedule || cls?.schedule}`;
    await createAndSendNotification({
      io,
      userId: request.requestedById,
      type: "schedule_response",
      title: "Từ chối đổi lịch học ❌",
      message: teacherMsg,
      refId: request.classId,
      refType: "class",
      pushTitle: "Từ chối đổi lịch học ❌",
      pushBody: teacherMsg,
    });
  }
  
  res.json({ ok: true, message: `Đã ${body.status === "approved" ? "duyệt" : "từ chối"} yêu cầu đổi lịch` });
});

// PATCH /classes/:id — Cập nhật thông tin / quy trình hoàn thành lớp học 2 bên
router.patch("/classes/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  const id = parseInt(req.params.id as string);
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, id)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }

  const schema = z.object({
    name: z.string().optional(),
    description: z.string().optional(),
    schedule: z.string().optional(),
    status: z.enum(["upcoming", "ongoing", "completion_requested", "completed"]).optional(),
    action: z.enum(["request_completion", "confirm_completion", "reject_completion"]).optional(),
  });

  const body = schema.parse(req.body);
  const { notificationsTable } = await import("@workspace/db");
  const studentRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, id));
  const isEnrolledStudent = studentRows.some(s => s.studentId === user.id);
  const isTeacher = cls.teacherId === user.id;
  const isAdmin = user.role === "admin";

  // Case 1: Giáo viên gửi yêu cầu hoàn thành lớp
  if (body.action === "request_completion" || body.status === "completion_requested") {
    if (!isTeacher && !isAdmin) {
      res.status(403).json({ error: "Chỉ giáo viên phụ trách lớp mới có thể gửi yêu cầu hoàn thành lớp học" });
      return;
    }
    if (cls.status === "completed") {
      res.status(400).json({ error: "Lớp học này đã được hoàn thành rồi" });
      return;
    }

    // Nếu lớp chưa có học sinh nào, cho phép hoàn thành ngay
    if (studentRows.length === 0) {
      await db.update(classesTable).set({ status: "completed", completionRequestedById: user.id }).where(eq(classesTable.id, id));
      const updated = await fetchAndFormatClass({ ...cls, status: "completed", completionRequestedById: user.id });
      res.json(updated);
      return;
    }

    // Chuyển sang completion_requested và gửi thông báo cho tất cả học sinh
    await db.update(classesTable).set({
      status: "completion_requested",
      completionRequestedById: user.id,
    }).where(eq(classesTable.id, id));

    const io = req.app.get("io");
    for (const s of studentRows) {
      const msg = `Giáo viên lớp "${cls.name}" đã gửi yêu cầu kết thúc khóa học. Vui lòng vào lớp để xác nhận hoàn thành.`;
      await createAndSendNotification({
        io,
        userId: s.studentId,
        type: "class_completion_requested",
        title: "Yêu cầu hoàn thành lớp học 🎓",
        message: msg,
        refId: id,
        refType: "class",
        pushTitle: "Yêu cầu hoàn thành lớp học 🎓",
        pushBody: msg,
      });
    }

    const updated = await fetchAndFormatClass({ ...cls, status: "completion_requested", completionRequestedById: user.id });
    res.json(updated);
    return;
  }

  // Case 2: Học sinh xác nhận đồng ý hoàn thành lớp
  if (body.action === "confirm_completion" || (body.status === "completed" && isEnrolledStudent)) {
    if (!isEnrolledStudent && !isAdmin) {
      res.status(403).json({ error: "Chỉ học sinh của lớp mới có thể xác nhận hoàn thành" });
      return;
    }
    if (cls.status !== "completion_requested" && !isAdmin) {
      res.status(400).json({ error: "Lớp học chưa có yêu cầu hoàn thành từ giáo viên" });
      return;
    }

    await db.update(classesTable).set({
      status: "completed",
    }).where(eq(classesTable.id, id));

    // Thông báo cho giáo viên: Học sinh đã đồng ý, có thể xóa lớp
    const io = req.app.get("io");
    const teacherMsg = `Học sinh đã đồng ý hoàn thành lớp "${cls.name}". Cả hai bên đã xác nhận kết thúc lớp học, bạn hiện có thể xóa lớp nếu muốn.`;
    await createAndSendNotification({
      io,
      userId: cls.teacherId,
      type: "class_completed",
      title: "Lớp học đã hoàn thành 🎉",
      message: teacherMsg,
      refId: id,
      refType: "class",
      pushTitle: "Lớp học đã hoàn thành 🎉",
      pushBody: teacherMsg,
    });

    // Nhắc các học sinh đánh giá giáo viên
    for (const s of studentRows) {
      await createAndSendNotification({
        io,
        userId: s.studentId,
        type: "class_completed",
        title: "Lớp học đã hoàn thành ⭐",
        message: `Lớp "${cls.name}" đã hoàn thành. Hãy để lại đánh giá cho gia sư nhé!`,
        refId: id,
        refType: "class",
      });
    }

    const updated = await fetchAndFormatClass({ ...cls, status: "completed" });
    res.json(updated);
    return;
  }

  // Case 3: Học sinh từ chối yêu cầu hoàn thành
  if (body.action === "reject_completion") {
    if (!isEnrolledStudent && !isAdmin) {
      res.status(403).json({ error: "Chỉ học sinh của lớp mới có thể từ chối hoàn thành" });
      return;
    }
    if (cls.status !== "completion_requested" && !isAdmin) {
      res.status(400).json({ error: "Lớp học hiện không có yêu cầu hoàn thành nào đang chờ duyệt" });
      return;
    }

    await db.update(classesTable).set({
      status: "ongoing",
      completionRequestedById: null,
    }).where(eq(classesTable.id, id));

    // Báo cho giáo viên
    const io = req.app.get("io");
    const rejectMsg = `Học sinh chưa đồng ý kết thúc lớp "${cls.name}". Khóa học sẽ tiếp tục diễn ra bình thường.`;
    await createAndSendNotification({
      io,
      userId: cls.teacherId,
      type: "class_completion_rejected",
      title: "Chưa đồng ý hoàn thành lớp",
      message: rejectMsg,
      refId: id,
      refType: "class",
      pushTitle: "Chưa đồng ý hoàn thành lớp",
      pushBody: rejectMsg,
    });

    const updated = await fetchAndFormatClass({ ...cls, status: "ongoing", completionRequestedById: null });
    res.json(updated);
    return;
  }

  // Case 4: Cập nhật thông tin lớp học (chỉ giáo viên hoặc admin)
  if (!isTeacher && !isAdmin) {
    res.status(403).json({ error: "Bạn không có quyền chỉnh sửa thông tin lớp học này" });
    return;
  }

  const updateFields: any = {};
  if (body.name) updateFields.name = body.name;
  if (body.description) updateFields.description = body.description;
  if (body.schedule) updateFields.schedule = body.schedule;

  if (Object.keys(updateFields).length > 0) {
    await db.update(classesTable).set(updateFields).where(eq(classesTable.id, id));
  }

  const updated = await fetchAndFormatClass({ ...cls, ...updateFields });
  res.json(updated);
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
  
  // CHỈ CHO PHÉP XÓA KHI LỚP ĐÃ HOÀN THÀNH (cả 2 bên đồng ý)
  if (cls.status !== "completed" && user.role !== "admin") {
    res.status(400).json({
      error: "Chỉ có thể xóa lớp học sau khi cả giáo viên và học sinh đã đồng ý hoàn thành khóa học.",
    });
    return;
  }
  
  try {
    await db.transaction(async (tx) => {
      const {
        submissionsTable,
        attendanceTable,
        reviewsTable,
        scheduleRequestsTable,
        matchesTable,
        channelsTable,
        channelParticipantsTable,
        messagesTable,
      } = await import("@workspace/db");

      // 1. Delete submissions for all assignments in this class
      const assignments = await tx.select().from(assignmentsTable).where(eq(assignmentsTable.classId, id));
      for (const a of assignments) {
        await tx.delete(submissionsTable).where(eq(submissionsTable.assignmentId, a.id));
      }
      await tx.delete(assignmentsTable).where(eq(assignmentsTable.classId, id));

      // 2. Delete attendance, documents, reviews, schedule requests, class students
      await tx.delete(attendanceTable).where(eq(attendanceTable.classId, id));
      await tx.delete(documentsTable).where(eq(documentsTable.classId, id));
      await tx.delete(classStudentsTable).where(eq(classStudentsTable.classId, id));
      await tx.delete(reviewsTable).where(eq(reviewsTable.classId, id));
      await tx.delete(scheduleRequestsTable).where(eq(scheduleRequestsTable.classId, id));

      // 3. Detach matches
      await tx.update(matchesTable).set({ classId: null }).where(eq(matchesTable.classId, id));

      // 4. Detach and delete class chat channel
      const channelId = cls.channelId;
      // Set FK to null first to avoid circular FK constraint
      await tx.update(classesTable).set({ channelId: null }).where(eq(classesTable.id, id));
      await tx.update(channelsTable).set({ classId: null }).where(eq(channelsTable.classId, id));

      if (channelId) {
        await tx.delete(channelParticipantsTable).where(eq(channelParticipantsTable.channelId, channelId));
        await tx.delete(messagesTable).where(eq(messagesTable.channelId, channelId));
        await tx.delete(channelsTable).where(eq(channelsTable.id, channelId));
      }

      // 5. Finally delete class
      await tx.delete(classesTable).where(eq(classesTable.id, id));
    });

    res.json({ ok: true, message: "Đã xóa lớp học thành công" });
  } catch (error: any) {
    console.error("Lỗi khi xóa lớp học:", error);
    res.status(500).json({ error: error.message || "Không thể xóa lớp học" });
  }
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
      status: z.enum(["present", "absent", "late", "excused"]),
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
