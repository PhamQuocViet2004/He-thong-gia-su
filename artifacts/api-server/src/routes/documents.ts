import { Router, type IRouter, type Request, type Response } from "express";
import { db, documentsTable, usersTable, classesTable, classStudentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";
import { createAndSendNotification } from "../lib/push";

const router: IRouter = Router();

router.get("/documents", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const classId = req.query.classId ? parseInt(req.query.classId as string) : undefined;
  
  let docs;
  if (classId) {
    docs = await db.select().from(documentsTable).where(eq(documentsTable.classId, classId));
  } else {
    docs = await db.select().from(documentsTable);
  }
  
  const result = await Promise.all(docs.map(async (doc) => {
    const [uploader] = await db.select().from(usersTable).where(eq(usersTable.id, doc.uploadedById)).limit(1);
    return {
      id: doc.id,
      title: doc.title,
      fileUrl: doc.fileUrl,
      fileType: doc.fileType,
      fileSize: doc.fileSize,
      classId: doc.classId,
      uploadedById: doc.uploadedById,
      uploadedBy: uploader ? formatUser(uploader) : null,
      createdAt: doc.createdAt.toISOString(),
    };
  }));
  
  res.json(result);
});

router.post("/documents", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    title: z.string().min(1, "Vui lòng nhập tên tài liệu"),
    fileUrl: z.string().min(1, "Vui lòng cung cấp nội dung hoặc liên kết tệp tin"),
    fileType: z.string().optional(),
    fileSize: z.coerce.number().optional(),
    classId: z.coerce.number().optional(),
  });
  
  const body = schema.parse(req.body);
  const [{ insertId: docId }] = await db.insert(documentsTable).values({
    title: body.title,
    fileUrl: body.fileUrl,
    fileType: body.fileType ? body.fileType.slice(0, 250) : null,
    fileSize: body.fileSize ? Math.round(body.fileSize) : null,
    classId: body.classId || null,
    uploadedById: user.id,
  });
  
  const [doc] = await db.select().from(documentsTable).where(eq(documentsTable.id, docId)).limit(1);

  // Notify students in class
  if (body.classId) {
    try {
      const io = req.app.get("io");
      const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, body.classId)).limit(1);
      const students = await db.select().from(classStudentsTable).where(eq(classStudentsTable.classId, body.classId));
      
      for (const s of students) {
        if (s.studentId !== user.id) {
          const msgText = `Giáo viên đã tải lên tài liệu mới: "${body.title}" trong lớp ${cls?.name || ""}`;
          await createAndSendNotification({
            io,
            userId: s.studentId,
            type: "document",
            title: "Tài liệu mới 📁",
            message: msgText,
            refId: body.classId,
            refType: "document",
            pushTitle: `Tài liệu mới: ${cls?.name || "Lớp học"} 📁`,
            pushBody: msgText,
          });

          if (io) {
            io.to(`user_${s.studentId}`).emit("document_uploaded", { classId: body.classId, doc });
          }
        }
      }
    } catch (e) {
      // Don't fail the upload if notification fails
    }
  }
  
  res.status(201).json({
    id: doc.id,
    title: doc.title,
    fileUrl: doc.fileUrl,
    fileType: doc.fileType,
    fileSize: doc.fileSize,
    classId: doc.classId,
    uploadedById: doc.uploadedById,
    uploadedBy: formatUser(user),
    createdAt: doc.createdAt.toISOString(),
  });
});

router.delete("/documents/:id", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const docId = parseInt(req.params.id as string);
  const [doc] = await db.select().from(documentsTable).where(eq(documentsTable.id, docId)).limit(1);
  
  if (!doc) { res.status(404).json({ error: "Không tìm thấy tài liệu" }); return; }
  if (doc.uploadedById !== user.id && user.role !== "admin") {
    res.status(403).json({ error: "Bạn không có quyền xóa tài liệu này" }); return;
  }
  
  await db.delete(documentsTable).where(eq(documentsTable.id, docId));
  res.json({ ok: true });
});

export default router;
