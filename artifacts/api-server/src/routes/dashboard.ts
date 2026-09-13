import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import {
  classesTable,
  classStudentsTable,
  matchesTable,
  messagesTable,
  documentsTable,
  assignmentsTable,
  submissionsTable,
  parentChildRequestsTable,
  usersTable,
  notificationsTable,
  channelParticipantsTable,
} from "@workspace/db";
import { eq, count, and, or, inArray, gt, ne } from "drizzle-orm";
import { getAuthUser, formatUser } from "./auth";
import { subjectsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/dashboard/stats", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  // 1. Count classes & enrolled IDs
  let totalClasses = 0;
  let enrolledClassIds: number[] = [];

  if (user.role === "teacher" || user.role === "admin" || user.role === "tutor") {
    const teacherClasses = await db.select().from(classesTable).where(eq(classesTable.teacherId, user.id));
    totalClasses = teacherClasses.length;
    enrolledClassIds = teacherClasses.map((c) => c.id);
  } else if (user.role === "student") {
    const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
    totalClasses = enrolledRows.length;
    enrolledClassIds = enrolledRows.map((r) => r.classId);
  } else if (user.role === "parent") {
    const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
    if (myChildren.length > 0) {
      const childIds = myChildren.map((c) => c.id);
      const childClassRows = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.studentId, childIds));
      const distinctClasses = new Set(childClassRows.map((r) => r.classId));
      totalClasses = distinctClasses.size;
      enrolledClassIds = Array.from(distinctClasses);
    }
  }
  
  // 2. Matches (Strictly separate Active and Pending)
  const activeMatches = await db.select().from(matchesTable)
    .where(and(
      or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)),
      eq(matchesTable.status, "accepted")
    ));

  const pendingMatches = await db.select().from(matchesTable)
    .where(and(
      or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)),
      eq(matchesTable.status, "pending")
    ));

  // 3. Pending assignments (Bài tập cần làm / Cần chấm)
  let pendingAssignments = 0;
  let pendingGrading = 0;

  try {
    if (user.role === "student") {
      if (enrolledClassIds.length > 0) {
        const allAssignments = await db.select().from(assignmentsTable).where(inArray(assignmentsTable.classId, enrolledClassIds));
        const mySubmissions = await db.select().from(submissionsTable).where(eq(submissionsTable.studentId, user.id));
        const submittedSet = new Set(mySubmissions.map((s) => s.assignmentId));
        pendingAssignments = allAssignments.filter((a) => !submittedSet.has(a.id)).length;
      }
    } else if (user.role === "teacher" || user.role === "tutor") {
      if (enrolledClassIds.length > 0) {
        const teacherAssignments = await db.select().from(assignmentsTable).where(inArray(assignmentsTable.classId, enrolledClassIds));
        if (teacherAssignments.length > 0) {
          const asgnIds = teacherAssignments.map((a) => a.id);
          const pendingSubs = await db.select({ c: count() })
            .from(submissionsTable)
            .where(and(
              inArray(submissionsTable.assignmentId, asgnIds),
              eq(submissionsTable.status, "submitted")
            ));
          pendingGrading = Number(pendingSubs[0]?.c || 0);
          pendingAssignments = pendingGrading;
        }
      }
    } else if (user.role === "parent") {
      const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
      if (myChildren.length > 0) {
        const childIds = myChildren.map((c) => c.id);
        const childClasses = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.studentId, childIds));
        const classIds = Array.from(new Set(childClasses.map((c) => c.classId)));
        if (classIds.length > 0) {
          const allAssignments = await db.select().from(assignmentsTable).where(inArray(assignmentsTable.classId, classIds));
          const childSubs = await db.select().from(submissionsTable).where(inArray(submissionsTable.studentId, childIds));
          const submittedSet = new Set(childSubs.map((s) => `${s.studentId}_${s.assignmentId}`));
          let countUnsubmitted = 0;
          for (const ch of myChildren) {
            const chClassIds = new Set(childClasses.filter((c) => c.studentId === ch.id).map((c) => c.classId));
            const chAssignments = allAssignments.filter((a) => chClassIds.has(a.classId));
            countUnsubmitted += chAssignments.filter((a) => !submittedSet.has(`${ch.id}_${a.id}`)).length;
          }
          pendingAssignments = countUnsubmitted;
        }
      }
    }
  } catch (e) {
    console.error("Dashboard count assignments error", e);
  }

  // 4. Parent Connection Info
  let parentConnection: any = {
    hasParent: false,
    parent: null,
    pendingRequestsCount: 0,
    pendingRequests: [],
    totalChildren: 0,
    children: [],
  };

  try {
    if (user.role === "student" || user.role === "tutor") {
      if (user.parentId) {
        const [parentUser] = await db.select().from(usersTable).where(eq(usersTable.id, user.parentId)).limit(1);
        if (parentUser) {
          parentConnection.hasParent = true;
          parentConnection.parent = {
            id: parentUser.id,
            fullName: parentUser.fullName,
            username: parentUser.username,
            avatarUrl: parentUser.avatarUrl,
            phone: parentUser.phone,
          };
        }
      }

      const pendingReqs = await db.select({
        id: parentChildRequestsTable.id,
        status: parentChildRequestsTable.status,
        createdAt: parentChildRequestsTable.createdAt,
        parent: {
          id: usersTable.id,
          fullName: usersTable.fullName,
          username: usersTable.username,
          avatarUrl: usersTable.avatarUrl,
        },
      })
        .from(parentChildRequestsTable)
        .innerJoin(usersTable, eq(parentChildRequestsTable.parentId, usersTable.id))
        .where(and(
          eq(parentChildRequestsTable.studentId, user.id),
          eq(parentChildRequestsTable.status, "pending")
        ));

      parentConnection.pendingRequestsCount = pendingReqs.length;
      parentConnection.pendingRequests = pendingReqs;
    } else if (user.role === "parent") {
      const children = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
      parentConnection.totalChildren = children.length;
      parentConnection.children = children.map(formatUser);

      const pendingReqs = await db.select().from(parentChildRequestsTable).where(and(
        eq(parentChildRequestsTable.parentId, user.id),
        eq(parentChildRequestsTable.status, "pending")
      ));
      parentConnection.pendingRequestsCount = pendingReqs.length;
    }
  } catch (e) {
    console.error("Dashboard parent connection error", e);
  }

  // 5. Total students count for teacher
  let totalStudents = 0;
  if (user.role === "teacher" || user.role === "tutor" || user.role === "admin") {
    if (enrolledClassIds.length > 0) {
      const studentRows = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.classId, enrolledClassIds));
      totalStudents = new Set(studentRows.map((r) => r.studentId)).size;
    }
  } else {
    const allStudents = await db.select({ c: count() }).from(usersTable).where(eq(usersTable.role, "student"));
    totalStudents = Number(allStudents[0]?.c || 0);
  }

  // Upcoming classes
  const upcomingClasses = await db.select().from(classesTable)
    .where(and(
      eq(classesTable.teacherId, user.id),
      eq(classesTable.status, "upcoming")
    ));

  res.json({
    totalClasses,
    activeMatches: activeMatches.length,
    pendingMatches: pendingMatches.length,
    pendingAssignments,
    pendingGrading,
    parentConnection,
    upcomingClasses: upcomingClasses.length,
    totalStudents,
    rating: user.rating || 0,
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
    createdAt: n.createdAt.getTime(),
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
      createdAt: new Date().getTime(),
    });
  }
  
  res.json(activities);
});

router.get("/dashboard/upcoming-classes", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  let allClasses: any[] = [];

  if (user.role === "parent") {
    const myChildren = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
    const childIds = myChildren.map((c) => c.id);
    if (childIds.length > 0) {
      const enrolled = await db.select().from(classStudentsTable).where(inArray(classStudentsTable.studentId, childIds));
      const classIds = Array.from(new Set(enrolled.map((r) => r.classId)));
      if (classIds.length > 0) {
        allClasses = await db.select().from(classesTable)
          .where(and(inArray(classesTable.id, classIds), ne(classesTable.status, "completed"), ne(classesTable.status, "cancelled")))
          .limit(10);
      }
    }
  } else {
    // Get upcoming / active classes
    const teacherClasses = await db.select().from(classesTable)
      .where(and(eq(classesTable.teacherId, user.id), ne(classesTable.status, "completed"), ne(classesTable.status, "cancelled")))
      .limit(10);
    
    const enrolledRows = await db.select().from(classStudentsTable).where(eq(classStudentsTable.studentId, user.id));
    const enrolledClassIds = enrolledRows.map(r => r.classId);
    
    const upcomingEnrolled = await Promise.all(
      enrolledClassIds.slice(0, 10).map(async id => {
        const [cls] = await db.select().from(classesTable)
          .where(and(eq(classesTable.id, id), ne(classesTable.status, "completed"), ne(classesTable.status, "cancelled")))
          .limit(1);
        return cls;
      })
    );
    
    allClasses = [...teacherClasses, ...upcomingEnrolled.filter(Boolean)].slice(0, 10);
  }
  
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
      startTime: cls.startTime?.getTime(),
      endTime: cls.endTime?.getTime(),
      status: cls.status,
      meetingRoomId: cls.meetingRoomId,
      description: cls.description,
      channelId: cls.channelId,
      createdAt: cls.createdAt.getTime(),
    };
  }));
  
  res.json(result);
});

export default router;
