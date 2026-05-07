import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { 
  usersTable, sessionsTable, postsTable, matchesTable, classesTable,
  channelParticipantsTable, messagesTable, channelsTable, 
  notificationsTable, classStudentsTable, assignmentsTable, documentsTable, reviewsTable, submissionsTable,
  parentChildRequestsTable, attendanceTable
} from "@workspace/db";
import { eq, like, or, and, ne, sql, count, desc } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser, hashPassword } from "./auth";

const router: IRouter = Router();

// ==========================================
// ADMIN APIs
// ==========================================

// Admin-only: Create user account
router.post("/admin/users", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Chỉ admin mới có quyền tạo tài khoản" }); return; }

  const schema = z.object({
    username: z.string().min(3, "Username phải có ít nhất 3 ký tự"),
    password: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự"),
    fullName: z.string().min(1, "Họ tên không được để trống"),
    email: z.string().email("Email không hợp lệ"),
    role: z.enum(["student", "tutor", "teacher"]),
    title: z.string().optional(),
    grade: z.string().optional(),
    subjects: z.array(z.string()).optional(),
    bio: z.string().optional(),
    phone: z.string().optional(),
  });

  let body;
  try {
    body = schema.parse(req.body);
  } catch (e: any) {
    res.status(400).json({ error: e.errors?.[0]?.message || "Dữ liệu không hợp lệ" });
    return;
  }

  const existingUser = await db.select().from(usersTable).where(eq(usersTable.username, body.username)).limit(1);
  if (existingUser.length) {
    res.status(400).json({ error: "Tên đăng nhập đã tồn tại" });
    return;
  }
  const existingEmail = await db.select().from(usersTable).where(eq(usersTable.email, body.email)).limit(1);
  if (existingEmail.length) {
    res.status(400).json({ error: "Email đã được sử dụng" });
    return;
  }

  const [{ insertId: userId }] = await db.insert(usersTable).values({
    username: body.username,
    password: hashPassword(body.password),
    fullName: body.fullName,
    email: body.email,
    role: body.role,
    title: body.title,
    grade: body.grade,
    subjects: body.subjects || [],
    bio: body.bio,
    phone: body.phone,
  });
  const [newUser] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);

  res.status(201).json(formatUser(newUser));
});

// Admin-only: Delete user account
router.delete("/admin/users/:id", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Chỉ admin mới có quyền xóa tài khoản" }); return; }

  const id = parseInt(req.params.id as string);
  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!targetUser) { res.status(404).json({ error: "Không tìm thấy người dùng" }); return; }
  if (targetUser.role === "admin") { res.status(403).json({ error: "Không thể xóa tài khoản admin" }); return; }

  // Delete related sessions
  await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));
  // Delete user
  await db.delete(usersTable).where(eq(usersTable.id, id));

  res.json({ ok: true, message: `Đã xóa tài khoản "${targetUser.fullName}"` });
});

// Admin-only: Reset user password
router.patch("/admin/users/:id/reset-password", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Chỉ admin mới có quyền đặt lại mật khẩu" }); return; }

  const id = parseInt(req.params.id as string);
  const schema = z.object({ newPassword: z.string().min(6, "Mật khẩu phải có ít nhất 6 ký tự") });

  let body;
  try { body = schema.parse(req.body); } catch (e: any) {
    res.status(400).json({ error: e.errors?.[0]?.message || "Dữ liệu không hợp lệ" });
    return;
  }

  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!targetUser) { res.status(404).json({ error: "Không tìm thấy người dùng" }); return; }

  await db.update(usersTable).set({ password: hashPassword(body.newPassword) }).where(eq(usersTable.id, id));
  // Invalidate all sessions for this user
  await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));

  res.json({ ok: true, message: `Đã đặt lại mật khẩu cho "${targetUser.fullName}"` });
});

// Admin-only: Update user status (lock/unlock)
router.patch("/admin/users/:id/status", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Chỉ admin mới có quyền khóa/mở khóa tài khoản" }); return; }

  const id = parseInt(req.params.id as string);
  const schema = z.object({ status: z.enum(["active", "locked"]) });

  let body;
  try { body = schema.parse(req.body); } catch (e: any) {
    res.status(400).json({ error: e.errors?.[0]?.message || "Dữ liệu không hợp lệ" });
    return;
  }

  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!targetUser) { res.status(404).json({ error: "Không tìm thấy người dùng" }); return; }
  if (targetUser.role === "admin") { res.status(403).json({ error: "Không thể khóa tài khoản admin" }); return; }

  await db.update(usersTable).set({ status: body.status }).where(eq(usersTable.id, id));
  
  if (body.status === "locked") {
    // Invalidate all sessions if locked
    await db.delete(sessionsTable).where(eq(sessionsTable.userId, id));
  }

  res.json({ ok: true, message: `Đã ${body.status === "locked" ? "khóa" : "mở khóa"} tài khoản "${targetUser.fullName}"` });
});

// Admin-only: Toggle user verification (Tích xanh)
router.patch("/admin/users/:id/verify", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }

  const id = parseInt(req.params.id as string);
  const [targetUser] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!targetUser) { res.status(404).json({ error: "Không tìm thấy người dùng" }); return; }

  const newStatus = !targetUser.isVerified;
  await db.update(usersTable).set({ isVerified: newStatus }).where(eq(usersTable.id, id));

  res.json({ ok: true, isVerified: newStatus, message: `Đã ${newStatus ? "cấp" : "thu hồi"} tích xanh cho "${targetUser.fullName}"` });
});

// Admin-only: Get admin statistics
router.get("/admin/stats", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (authUser.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }

  const allUsers = await db.select().from(usersTable);
  const students = allUsers.filter(u => u.role === "student");
  const tutors = allUsers.filter(u => u.role === "tutor");
  const teachers = allUsers.filter(u => u.role === "teacher");
  const parents = allUsers.filter(u => u.role === "parent");
  const onlineUsers = allUsers.filter(u => u.isOnline);

  const allPosts = await db.select().from(postsTable);
  const activePosts = allPosts.filter(p => p.status === "active");
  const teachPosts = allPosts.filter(p => p.type === "teach");
  const learnPosts = allPosts.filter(p => p.type === "learn");

  const allMatches = await db.select().from(matchesTable);
  const pendingMatches = allMatches.filter(m => m.status === "pending");
  const acceptedMatches = allMatches.filter(m => m.status === "accepted");

  const allClasses = await db.select().from(classesTable);

  res.json({
    users: {
      total: allUsers.filter(u => u.role !== "admin").length,
      students: students.length,
      tutors: tutors.length,
      teachers: teachers.length,
      parents: parents.length,
      online: onlineUsers.length,
    },
    posts: {
      total: allPosts.length,
      active: activePosts.length,
      teach: teachPosts.length,
      learn: learnPosts.length,
    },
    matches: {
      total: allMatches.length,
      pending: pendingMatches.length,
      accepted: acceptedMatches.length,
    },
    classes: {
      total: allClasses.length,
    },
  });
});

// ==========================================
// PUBLIC USER APIs
// ==========================================

// Temporary Setup Endpoint
router.get("/setup-admin", async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === "production") {
    res.status(404).json({ error: "Not found" });
    return;
  }
  try {
    const existingAdmins = await db.select().from(usersTable).where(eq(usersTable.username, 'admin'));
    if (existingAdmins.length === 0) {
      await db.insert(usersTable).values({
        username: "admin",
        password: hashPassword("admin123"),
        fullName: "Hệ thống Quản trị",
        email: "admin@tutor.com",
        role: "admin",
      });
      res.send("<h1>Tài khoản Admin đã được tạo thành công!</h1><p>Tên đăng nhập: <b>admin</b></p><p>Mật khẩu: <b>admin123</b></p><a href='/'>Quay lại trang chủ</a>");
    } else {
      await db.update(usersTable).set({ password: hashPassword("admin123") }).where(eq(usersTable.username, 'admin'));
      res.send("<h1>Tài khoản Admin đã tồn tại!</h1><p>Mật khẩu đã được đặt lại thành: <b>admin123</b></p><a href='/'>Quay lại trang chủ</a>");
    }
  } catch (err: any) {
    res.status(500).send("Lỗi: " + err.message);
  }
});

router.get("/users/children", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const children = await db.select().from(usersTable).where(eq(usersTable.parentId, user.id));
  res.json(children.map(formatUser));
});

// Parent sends connection request
router.post("/users/link-child", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  if (user.role !== "parent") { res.status(403).json({ error: "Chỉ phụ huynh mới có quyền gửi yêu cầu kết nối" }); return; }

  const schema = z.object({ identifier: z.string().min(1, "Vui lòng nhập tên đăng nhập hoặc email của con") });
  const body = schema.parse(req.body);

  const [student] = await db.select().from(usersTable).where(
    and(
      or(
        sql`LOWER(${usersTable.username}) = LOWER(${body.identifier})`, 
        sql`LOWER(${usersTable.email}) = LOWER(${body.identifier})`
      ),
      or(eq(usersTable.role, "student"), eq(usersTable.role, "tutor"))
    )
  ).limit(1);

  if (!student) {
    // Check if user exists at all but with different role
    const [anyUser] = await db.select().from(usersTable).where(
      or(
        sql`LOWER(${usersTable.username}) = LOWER(${body.identifier})`, 
        sql`LOWER(${usersTable.email}) = LOWER(${body.identifier})`
      )
    ).limit(1);

    if (anyUser) {
      res.status(400).json({ error: `Tìm thấy người dùng ${anyUser.username} nhưng đây là tài khoản ${anyUser.role === 'admin' ? 'Quản trị viên' : anyUser.role === 'parent' ? 'Phụ huynh' : 'Giáo viên'}, không thể kết nối.` });
    } else {
      res.status(404).json({ error: "Không tìm thấy học sinh hoặc sinh viên với thông tin này. Vui lòng kiểm tra lại." });
    }
    return;
  }

  if (student.parentId) {
    res.status(400).json({ error: "Học sinh này đã được kết nối với một phụ huynh" });
    return;
  }

  // Check for existing request
  const [existingReq] = await db.select().from(parentChildRequestsTable).where(
    and(
      eq(parentChildRequestsTable.parentId, user.id),
      eq(parentChildRequestsTable.studentId, student.id)
    )
  ).limit(1);

  if (existingReq) {
    res.status(400).json({ error: `Yêu cầu kết nối tới ${student.fullName} đang chờ phê duyệt` });
    return;
  }

  const [insertedReq] = await db.insert(parentChildRequestsTable).values({
    parentId: user.id,
    studentId: student.id,
    status: "pending"
  });

  const requestId = (insertedReq as any).insertId;

  // Notify student with reference
  await db.insert(notificationsTable).values({
    userId: student.id,
    type: "system",
    title: "Yêu cầu kết nối phụ huynh",
    message: `Phụ huynh ${user.fullName} muốn kết nối với tài khoản của bạn.`,
    refId: requestId,
    refType: "connection_request"
  });

  res.json({ ok: true, message: `Đã gửi yêu cầu kết nối tới ${student.fullName}. Vui lòng chờ con bạn chấp nhận.` });
});

// Student gets pending requests
router.get("/users/connection-requests", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const requests = await db.select({
    id: parentChildRequestsTable.id,
    status: parentChildRequestsTable.status,
    createdAt: parentChildRequestsTable.createdAt,
    parent: {
      id: usersTable.id,
      fullName: usersTable.fullName,
      username: usersTable.username,
      avatarUrl: usersTable.avatarUrl
    }
  })
  .from(parentChildRequestsTable)
  .innerJoin(usersTable, eq(parentChildRequestsTable.parentId, usersTable.id))
  .where(and(
    eq(parentChildRequestsTable.studentId, user.id),
    eq(parentChildRequestsTable.status, "pending")
  ));

  res.json(requests);
});

// Student accepts/declines request
router.post("/users/connection-requests/:id/:action", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const action = req.params.action as "accept" | "decline";

  const [request] = await db.select().from(parentChildRequestsTable).where(eq(parentChildRequestsTable.id, id)).limit(1);
  if (!request || request.studentId !== user.id) {
    res.status(404).json({ error: "Không tìm thấy yêu cầu kết nối" });
    return;
  }

  if (action === "accept") {
    // Check if student already has a parent
    const [me] = await db.select().from(usersTable).where(eq(usersTable.id, user.id)).limit(1);
    if (me.parentId) {
      res.status(400).json({ error: "Bạn đã kết nối với một phụ huynh khác rồi" });
      return;
    }

    await db.update(parentChildRequestsTable).set({ status: "accepted" }).where(eq(parentChildRequestsTable.id, id));
    await db.update(usersTable).set({ parentId: request.parentId }).where(eq(usersTable.id, user.id));
    
    // Notify parent
    await db.insert(notificationsTable).values({
      userId: request.parentId,
      type: "system",
      title: "Yêu cầu kết nối được chấp nhận",
      message: `Con bạn (${user.fullName}) đã chấp nhận yêu cầu kết nối.`,
    });

    res.json({ ok: true, message: "Đã chấp nhận kết nối phụ huynh" });
  } else {
    await db.update(parentChildRequestsTable).set({ status: "declined" }).where(eq(parentChildRequestsTable.id, id));
    res.json({ ok: true, message: "Đã từ chối yêu cầu kết nối" });
  }
});

router.get("/teachers", async (req: Request, res: Response) => {
  const teachers = await db.select().from(usersTable).where(eq(usersTable.role, "teacher"));
  const reviews = await db.select().from(reviewsTable);
  
  const result = await Promise.all(teachers.map(async (t) => {
    const teacherReviews = reviews.filter(r => r.revieweeId === t.id);
    const formattedReviews = await Promise.all(teacherReviews.map(async (r) => {
      const [reviewer] = await db.select().from(usersTable).where(eq(usersTable.id, r.reviewerId)).limit(1);
      return { ...r, reviewer: reviewer ? formatUser(reviewer) : null, createdAt: r.createdAt.toISOString() };
    }));
    
    // Use cached rating if avgRating from DB is 0 but user has a rating (due to old cascading deletes)
    const avgRating = teacherReviews.length > 0 
      ? (teacherReviews.reduce((sum, r) => sum + r.rating, 0) / teacherReviews.length).toFixed(1)
      : ((t.rating ?? 0).toFixed(1));
      
    const count = teacherReviews.length === 0 && (t.rating ?? 0) > 0 ? 1 : teacherReviews.length;
      
    return { 
      ...formatUser(t), 
      reviews: formattedReviews,
      rating: Number(avgRating),
      reviewCount: count
    };
  }));
  res.json(result);
});

router.get("/users", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const role = req.query.role as string | undefined;
  const search = req.query.search as string | undefined;
  const excludeAdmin = req.query.excludeAdmin === "true";
  
  const filters: any[] = [];
  
  if (role) filters.push(eq(usersTable.role, role));
  if (excludeAdmin) filters.push(ne(usersTable.role, "admin"));
  if (search) filters.push(or(
    like(usersTable.fullName, `%${search}%`),
    like(usersTable.username, `%${search}%`)
  ));
  
  let users;
  if (filters.length === 1) {
    users = await db.select().from(usersTable).where(filters[0]);
  } else if (filters.length > 1) {
    users = await db.select().from(usersTable).where(and(...filters));
  } else {
    users = await db.select().from(usersTable);
  }
  
  const reviews = await db.select().from(reviewsTable);
  
  res.json(users.map(u => {
    const formatted = formatUser(u);
    if (u.role === "teacher" || u.role === "tutor") {
      const teacherReviews = reviews.filter(r => r.revieweeId === u.id);
      const avgRating = teacherReviews.length > 0 
        ? (teacherReviews.reduce((sum, r) => sum + r.rating, 0) / teacherReviews.length).toFixed(1)
        : ((u.rating ?? 0).toFixed(1));
        
      const count = teacherReviews.length === 0 && (u.rating ?? 0) > 0 ? 1 : teacherReviews.length;

      return {
        ...formatted,
        rating: Number(avgRating),
        reviewCount: count
      };
    }
    return formatted;
  }));
});



router.get("/users/:id/progress", async (req: Request, res: Response) => {
  const id = parseInt(req.params.id as string);
  
  // Get assignments and submissions
  const studentAssignments = await db.select({
    id: assignmentsTable.id,
    title: assignmentsTable.title,
    dueDate: assignmentsTable.dueDate,
    classId: assignmentsTable.classId,
    className: classesTable.name
  })
    .from(classStudentsTable)
    .innerJoin(assignmentsTable, eq(classStudentsTable.classId, assignmentsTable.classId))
    .innerJoin(classesTable, eq(classStudentsTable.classId, classesTable.id))
    .where(eq(classStudentsTable.studentId, id));
    
  const submissions = await db.select()
    .from(submissionsTable)
    .where(eq(submissionsTable.studentId, id));

  const totalAssignments = studentAssignments.length;
  const completedAssignments = submissions.length;
  const progress = totalAssignments > 0 ? Math.round((completedAssignments / totalAssignments) * 100) : 0;

  // Attendance logic
  const myClasses = await db.select({
    id: classesTable.id,
    name: classesTable.name,
    teacher: {
      id: usersTable.id,
      fullName: usersTable.fullName,
      avatarUrl: usersTable.avatarUrl,
      rating: usersTable.rating,
      bio: usersTable.bio,
      experience: usersTable.experience,
      specialization: usersTable.specialization
    }
  })
  .from(classStudentsTable)
  .innerJoin(classesTable, eq(classStudentsTable.classId, classesTable.id))
  .innerJoin(usersTable, eq(classesTable.teacherId, usersTable.id))
  .where(eq(classStudentsTable.studentId, id));

  // Deadline alerts: Assignments due in < 24h and not submitted
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  
  const alerts = studentAssignments
    .filter(sa => {
      const dueDate = new Date(sa.dueDate);
      const isSoon = dueDate > now && dueDate < tomorrow;
      const isSubmitted = submissions.some(s => s.assignmentId === sa.id);
      return isSoon && !isSubmitted;
    })
    .map(sa => ({
      id: sa.id,
      title: sa.title,
      dueDate: sa.dueDate,
      className: sa.className || "Lớp học"
    }));

  // Real Attendance logic
  const attendanceRows = await db.select().from(attendanceTable).where(eq(attendanceTable.studentId, id));
  const attendedCount = attendanceRows.filter(r => r.status === "present" || r.status === "late").length;
  const totalSessions = attendanceRows.length;
  const attendancePercentage = totalSessions > 0 ? Math.round((attendedCount / totalSessions) * 100) : 100; // Default to 100 if no sessions yet

  res.json({ 
    progress,
    totalAssignments,
    completedAssignments,
    attendance: {
      attended: attendedCount,
      total: totalSessions,
      percentage: attendancePercentage
    },
    teachers: myClasses.map(c => ({
      id: c.teacher.id,
      fullName: c.teacher.fullName,
      avatarUrl: c.teacher.avatarUrl,
      rating: c.teacher.rating,
      bio: c.teacher.bio,
      experience: c.teacher.experience || "Chưa cập nhật",
      specialization: c.teacher.specialization || "Giáo viên chuyên nghiệp"
    })),
    alerts
  });
});

router.get("/users/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const users = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  if (!users.length) { res.status(404).json({ error: "User not found" }); return; }
  
  const targetUser = users[0];
  const formatted = formatUser(targetUser);
  
  if (targetUser.role === "teacher" || targetUser.role === "tutor") {
    const reviews = await db.select().from(reviewsTable).where(eq(reviewsTable.revieweeId, id));
    const avgRating = reviews.length > 0 
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : ((targetUser.rating ?? 0).toFixed(1));
      
    const count = reviews.length === 0 && (targetUser.rating ?? 0) > 0 ? 1 : reviews.length;
    
    res.json({
      ...formatted,
      rating: Number(avgRating),
      reviewCount: count
    });
    return;
  }
  
  res.json(formatted);
});

router.patch("/users/:id", async (req: Request, res: Response) => {
  const authUser = await getAuthUser(req);
  if (!authUser) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  if (authUser.id !== id && authUser.role !== "admin") {
    res.status(403).json({ error: "Forbidden" }); return;
  }
  
  const schema = z.object({
    fullName: z.string().optional(),
    email: z.string().optional(),
    title: z.string().optional(),
    grade: z.string().optional(),
    subjects: z.array(z.string()).optional(),
    bio: z.string().optional(),
    phone: z.string().optional(),
    dob: z.string().optional(),
    occupation: z.string().optional(),
    address: z.string().optional(),
    experience: z.string().optional(),
    specialization: z.string().optional(),
    avatarUrl: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  const updateData: any = {};
  if (body.fullName) updateData.fullName = body.fullName;
  if (body.email) updateData.email = body.email;
  if (body.title !== undefined) updateData.title = body.title;
  if (body.grade !== undefined) updateData.grade = body.grade;
  if (body.subjects) updateData.subjects = body.subjects;
  if (body.bio !== undefined) updateData.bio = body.bio;
  if (body.phone !== undefined) updateData.phone = body.phone;
  if (body.dob !== undefined) updateData.dob = body.dob;
  if (body.occupation !== undefined) updateData.occupation = body.occupation;
  if (body.address !== undefined) updateData.address = body.address;
  if (body.experience !== undefined) updateData.experience = body.experience;
  if (body.specialization !== undefined) updateData.specialization = body.specialization;
  if (body.avatarUrl !== undefined) updateData.avatarUrl = body.avatarUrl;
  
  await db.update(usersTable).set(updateData).where(eq(usersTable.id, id));
  const [updated] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
  res.json(formatUser(updated));
});

export default router;
