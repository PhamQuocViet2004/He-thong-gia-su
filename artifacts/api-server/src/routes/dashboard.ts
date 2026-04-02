import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  classesTable,
  classStudentsTable,
  matchesTable,
  messagesTable,
  documentsTable,
  assignmentsTable,
  usersTable,
  notificationsTable,
} from "@workspace/db";
import { eq, count, and, or } from "drizzle-orm";
import { getAuthUser, formatUser } from "./auth";
import { subjectsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/dashboard/stats", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  // Count classes
  let totalClasses = 0;
  if (user.role === "teacher" || user.role === "admin") {
    const teacherClasses = await db.select().from(classesTable).where(eq(classesTable.teacherId, user.id));
    totalClasses = teacherClasses.length;
  }
  const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
  if (user.role === "student") totalClasses = enrolledRows.length;
  
  // Active matches
  const matches = await db.select().from(matchesTable)
    .where(and(
      or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)),
      eq(matchesTable.status, "accepted")
    ));
  
  // Pending assignments
  const pendingAssignments = 0; // simplified
  
  // Upcoming classes
  const upcomingClasses = await db.select().from(classesTable)
    .where(and(
      eq(classesTable.teacherId, user.id),
      eq(classesTable.status, "upcoming")
    ));
  
  // Total students/teachers
  const teachers = await db.select().from(usersTable).where(eq(usersTable.role, "teacher"));
  const students = await db.select().from(usersTable).where(eq(usersTable.role, "student"));
  
  res.json({
    totalClasses,
    activeMatches: matches.length,
    totalMessages: 0,
    totalDocuments: 0,
    upcomingClasses: upcomingClasses.length,
    pendingAssignments,
    totalStudents: students.length,
    totalTeachers: teachers.length,
    rating: user.rating || 4.5,
  });
});

router.get("/dashboard/recent-activity", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  // Get recent notifications as activity
  const { notificationsTable: nt } = await import("@workspace/db");
  const notifications = await db.select()
    .from(nt)
    .where(eq(nt.userId, user.id))
    .limit(10);
  
  const activities = notifications.map(n => ({
    id: n.id,
    type: n.type,
    title: n.title,
    description: n.message,
    userId: n.userId,
    user: formatUser(user),
    createdAt: n.createdAt.toISOString(),
  }));
  
  // Add default activities if empty
  if (activities.length === 0) {
    activities.push({
      id: 1,
      type: "system",
      title: "Chào mừng đến với Arcaea",
      description: "Nền tảng học tập và kết nối gia sư trực tuyến",
      userId: user.id,
      user: formatUser(user),
      createdAt: new Date().toISOString(),
    });
  }
  
  res.json(activities);
});

router.get("/dashboard/upcoming-classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  // Get upcoming classes
  const teacherClasses = await db.select().from(classesTable)
    .where(and(eq(classesTable.teacherId, user.id), eq(classesTable.status, "upcoming")))
    .limit(5);
  
  const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
  const enrolledClassIds = enrolledRows.map(r => r.classId);
  
  const upcomingEnrolled = await Promise.all(
    enrolledClassIds.slice(0, 5).map(async id => {
      const [cls] = await db.select().from(classesTable)
        .where(and(eq(classesTable.id, id), eq(classesTable.status, "upcoming")))
        .limit(1);
      return cls;
    })
  );
  
  const allClasses = [...teacherClasses, ...upcomingEnrolled.filter(Boolean)].slice(0, 5);
  
  const result = await Promise.all(allClasses.map(async (cls: any) => {
    const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, cls.teacherId)).limit(1);
    const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, cls.subjectId)).limit(1);
    return {
      id: cls.id,
      name: cls.name,
      subjectId: cls.subjectId,
      subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
      teacherId: cls.teacherId,
      teacher: teacher ? formatUser(teacher) : null,
      students: [],
      schedule: cls.schedule,
      startTime: cls.startTime?.toISOString(),
      endTime: cls.endTime?.toISOString(),
      status: cls.status,
      meetingRoomId: cls.meetingRoomId,
      description: cls.description,
      channelId: cls.channelId,
      createdAt: cls.createdAt.toISOString(),
    };
  }));
  
  res.json(result);
});

export default router;
