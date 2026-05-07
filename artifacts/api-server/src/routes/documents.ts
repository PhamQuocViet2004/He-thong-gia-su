import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { documentsTable, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser, formatUser } from "./auth";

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
    title: z.string(),
    fileUrl: z.string(),
    fileType: z.string().optional(),
    fileSize: z.number().int().optional(),
    classId: z.number().int().optional(),
  });
  
  const body = schema.parse(req.body);
  const [{ insertId: docId }] = await db.insert(documentsTable).values({
    title: body.title,
    fileUrl: body.fileUrl,
    fileType: body.fileType,
    fileSize: body.fileSize,
    classId: body.classId,
    uploadedById: user.id,
  });
  
  const [doc] = await db.select().from(documentsTable).where(eq(documentsTable.id, docId)).limit(1);
  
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

export default router;
