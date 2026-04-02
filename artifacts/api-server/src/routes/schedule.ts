import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { classesTable, classStudentsTable, subjectsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getAuthUser, formatUser } from "./auth";

const router: IRouter = Router();

router.get("/schedule", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  // Get all classes for this user
  const teacherClasses = await db.select().from(classesTable).where(eq(classesTable.teacherId, user.id));
  const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
  
  const classIds = [...new Set([...teacherClasses.map(c => c.id), ...enrolledRows.map(r => r.classId)])];
  
  const scheduleItems = await Promise.all(classIds.map(async (classId) => {
    const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, classId)).limit(1);
    if (!cls) return null;
    
    const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, cls.teacherId)).limit(1);
    const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, cls.subjectId)).limit(1);
    
    return {
      id: cls.id,
      classId: cls.id,
      class: {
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
      },
      date: cls.startTime?.toISOString().split("T")[0] || new Date().toISOString().split("T")[0],
      startTime: cls.startTime?.toISOString() || new Date().toISOString(),
      endTime: cls.endTime?.toISOString() || new Date().toISOString(),
      status: cls.status,
    };
  }));
  
  res.json(scheduleItems.filter(Boolean));
});

export default router;
