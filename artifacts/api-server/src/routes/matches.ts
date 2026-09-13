import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { matchesTable, usersTable, subjectsTable, postsTable, notificationsTable, classesTable, channelsTable, channelParticipantsTable, classStudentsTable } from "@workspace/db";
import { eq, or, and, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { randomUUID } from "crypto";
import { sendPushNotification } from "../lib/push";
import { generateUniqueClassCode } from "./classes";

const router: IRouter = Router();

async function fetchAndFormatMatch(match: any) {
  const [teacher] = await db.select().from(usersTable).where(eq(usersTable.id, match.teacherId)).limit(1);
  const [student] = await db.select().from(usersTable).where(eq(usersTable.id, match.studentId)).limit(1);
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, match.subjectId)).limit(1);
  return formatMatch(match, teacher, student, subject);
}

function formatMatch(match: any, teacher: any, student: any, subject: any) {
  return {
    id: match.id,
    teacherId: match.teacherId,
    teacher: teacher ? formatUser(teacher) : null,
    studentId: match.studentId,
    student: student ? formatUser(student) : null,
    subjectId: match.subjectId,
    subject: subject ? { id: subject.id, name: subject.name, icon: subject.icon, color: subject.color } : null,
    postId: match.postId,
    classId: match.classId,
    channelId: match.channelId,
    status: match.status,
    message: match.message,
    isSeen: match.isSeen,
    createdAt: match.createdAt.toISOString(),
  };
}

router.get("/matches", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const matches = await db.select().from(matchesTable)
    .where(or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)));
  
  if (!matches.length) { res.json([]); return; }

  const teacherIds = [...new Set(matches.map(m => m.teacherId))];
  const studentIds = [...new Set(matches.map(m => m.studentId))];
  const subjectIds = [...new Set(matches.map(m => m.subjectId))];
  const userIds = [...new Set([...teacherIds, ...studentIds])];

  const [allUsers, allSubjects] = await Promise.all([
    db.select().from(usersTable).where(inArray(usersTable.id, userIds)),
    db.select().from(subjectsTable).where(inArray(subjectsTable.id, subjectIds)),
  ]);

  const userMap = new Map(allUsers.map(u => [u.id, u]));
  const subjectMap = new Map(allSubjects.map(s => [s.id, s]));

  const result = matches.map(m => 
    formatMatch(m, userMap.get(m.teacherId), userMap.get(m.studentId), subjectMap.get(m.subjectId))
  );

  res.json(result);
});

router.patch("/matches/seen-all", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  await db.update(matchesTable)
    .set({ isSeen: true })
    .where(or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)));
    
  res.json({ ok: true });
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

  // Check if already matched
  const [existing] = await db.select().from(matchesTable).where(
    and(eq(matchesTable.postId, body.postId), eq(matchesTable.studentId, post.type === "teach" ? user.id : post.userId))
  ).limit(1);

  if (existing) {
    res.status(400).json({ error: "Bạn đã gửi yêu cầu cho bài viết này rồi" });
    return;
  }
  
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
  
  const [{ insertId: matchId }] = await db.insert(matchesTable).values({
    teacherId,
    studentId,
    subjectId: post.subjectId,
    postId: body.postId,
    status: "pending",
    message: body.message,
  });
  
  const [match] = await db.select().from(matchesTable).where(eq(matchesTable.id, matchId)).limit(1);
  
  const msgText = `${user.fullName} muốn kết nối với bạn để học/dạy`;
  const [{ insertId: notifId }] = await db.insert(notificationsTable).values({
    userId: post.userId,
    type: "match_request",
    title: "Yêu cầu kết nối mới",
    message: msgText,
    refId: match.id,
    refType: "match",
    isRead: false,
  } as any);
  
  const io = req.app.get("io");
  if (io) {
    const [notif] = await db.select().from(notificationsTable).where(eq(notificationsTable.id, notifId)).limit(1);
    io.to(`user_${post.userId}`).emit("new_notification", notif);
  }
  
  sendPushNotification({
    userId: post.userId,
    title: "Yêu cầu kết nối mới 🤝",
    body: msgText,
    data: { refId: match.id, refType: "match" }
  }).catch(() => {});
  
  res.status(201).json(await fetchAndFormatMatch(match));
});

router.patch("/matches/mark-seen", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }

  await db.update(matchesTable)
    .set({ isSeen: true })
    .where(
      and(
        or(eq(matchesTable.teacherId, user.id), eq(matchesTable.studentId, user.id)),
        eq(matchesTable.isSeen, false)
      )
    );

  res.json({ message: "Marked all as seen" });
});

router.patch("/matches/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const id = parseInt(req.params.id as string);
  const schema = z.object({ status: z.enum(["accepted", "declined"]) });
  const body = schema.parse(req.body);
  
  const [match] = await db.select().from(matchesTable).where(eq(matchesTable.id, id)).limit(1);
  if (!match) { res.status(404).json({ error: "Match not found" }); return; }
  
  if (match.status !== "pending") {
    res.status(400).json({ error: "Yêu cầu này đã được xử lý" });
    return;
  }
  
  // Only the post owner (receiver) can accept/decline
  if (body.status === "accepted") {
    await db.transaction(async (tx) => {
      // 1. Update match status
      await tx.update(matchesTable).set({ status: "accepted" }).where(eq(matchesTable.id, id));

      // 2. Determine if we should reuse an existing class
      let schedule = "";
      let classId: number | null = null;
      let channelId: number | null = null;

      if (match.postId) {
        const [post] = await tx.select().from(postsTable).where(eq(postsTable.id, match.postId)).limit(1);
        if (post) {
          if (post.schedule) schedule = post.schedule;

          // ƯU TIÊN 1: Bài đăng đã được giáo viên gắn vào lớp có sẵn → dùng lớp đó luôn
          if (post.classId) {
            const [linkedClass] = await tx.select().from(classesTable).where(eq(classesTable.id, post.classId)).limit(1);
            if (linkedClass) {
              classId = linkedClass.id;
              channelId = linkedClass.channelId;
            }
          }

          // ƯU TIÊN 2: Gom nhóm – nếu là bài teach và đã có học sinh khác được accepted trước
          if (!classId && post.type === "teach") {
            const [existingMatch] = await tx.select().from(matchesTable).where(
              and(
                eq(matchesTable.postId, match.postId),
                eq(matchesTable.status, "accepted"),
                isNotNull(matchesTable.classId)
              )
            ).limit(1);

            if (existingMatch) {
              classId = existingMatch.classId;
              channelId = existingMatch.channelId;
            }
          }
        }
      }

      // Nếu vẫn không tìm thấy lớp → tạo lớp mới
      if (!classId || !channelId) {
        const [subject] = await tx.select().from(subjectsTable).where(eq(subjectsTable.id, match.subjectId)).limit(1);
        const className = `Lớp ${subject?.name || "Học"}`;

        // Tạo Channel mới
        const [{ insertId: newChannelId }] = await tx.insert(channelsTable).values({
          name: className,
          type: "class",
        });
        channelId = newChannelId;

        // Tạo Lớp mới
        const classCode = await generateUniqueClassCode(tx);
        const [{ insertId: newClassId }] = await tx.insert(classesTable).values({
          name: className,
          subjectId: match.subjectId,
          teacherId: match.teacherId,
          schedule: schedule,
          status: "upcoming",
          meetingRoomId: `meet-${randomUUID().slice(0, 8)}`,
          channelId: channelId,
          code: classCode,
        });
        classId = newClassId;

        // Gắn classId vào channel
        await tx.update(channelsTable).set({ classId: classId }).where(eq(channelsTable.id, channelId));
        
        // Thêm giáo viên vào channel
        await tx.insert(channelParticipantsTable).values({ channelId: channelId, userId: match.teacherId });
      }

      // 3. Cập nhật Match hiện tại với classId và channelId (có thể là cũ hoặc mới)
      await tx.update(matchesTable).set({ 
        status: "accepted",
        classId: classId,
        channelId: channelId
      }).where(eq(matchesTable.id, id));

      // 4. Thêm học sinh mới vào lớp và phòng chat
      await tx.insert(classStudentsTable).values({ classId: classId, studentId: match.studentId });
      await tx.insert(channelParticipantsTable).values({ channelId: channelId, userId: match.studentId });
    });
  } else {
    await db.update(matchesTable).set({ status: "declined" }).where(eq(matchesTable.id, id));
  }
  const [updated] = await db.select().from(matchesTable).where(eq(matchesTable.id, id)).limit(1);
  
  // Thông báo cho người gửi yêu cầu
  const requesterId = match.teacherId === user.id ? match.studentId : match.teacherId;
  const notifTitle = body.status === "accepted" ? "Yêu cầu được chấp nhận 🎉" : "Yêu cầu bị từ chối ❌";
  const notifMsg = `${user.fullName} đã ${body.status === "accepted" ? "chấp nhận" : "từ chối"} yêu cầu kết nối của bạn`;
  const [{ insertId: notifId2 }] = await db.insert(notificationsTable).values({
    userId: requesterId,
    type: "match_accepted",
    title: notifTitle,
    message: notifMsg,
    refId: match.id,
    refType: "match",
    isRead: false,
  } as any);
  
  const io = req.app.get("io");
  if (io) {
    const [notif2] = await db.select().from(notificationsTable).where(eq(notificationsTable.id, notifId2)).limit(1);
    io.to(`user_${requesterId}`).emit("new_notification", notif2);
  }

  sendPushNotification({
    userId: requesterId,
    title: notifTitle,
    body: notifMsg,
    data: { refId: match.id, refType: "match" }
  }).catch(() => {});
  
  res.json(await fetchAndFormatMatch(updated));
});



export default router;
