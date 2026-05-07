import { Router, type IRouter, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { subjectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "./auth";

const router: IRouter = Router();

router.get("/subjects", async (_req: Request, res: Response) => {
  const subjects = await db.select().from(subjectsTable);
  
  // Lọc trùng lặp môn học dựa trên tên
  const uniqueSubjects = [];
  const seen = new Set();
  for (const s of subjects) {
    // Chuẩn hóa tên (bỏ khoảng trắng thừa) để so sánh
    const normalizedName = s.name.trim().toLowerCase();
    if (!seen.has(normalizedName)) {
      seen.add(normalizedName);
      uniqueSubjects.push(s);
    }
  }
  
  res.json(uniqueSubjects.map(s => ({
    id: s.id,
    name: s.name,
    icon: s.icon,
    color: s.color,
    description: s.description,
  })));
});

router.post("/subjects", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user || user.role !== "admin") { res.status(403).json({ error: "Forbidden" }); return; }
  
  const schema = z.object({
    name: z.string(),
    icon: z.string().optional(),
    color: z.string().optional(),
    description: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  const [{ insertId: subjectId }] = await db.insert(subjectsTable).values({
    name: body.name,
    icon: body.icon || "📚",
    color: body.color || "#6C5DD3",
    description: body.description,
  });
  const [subject] = await db.select().from(subjectsTable).where(eq(subjectsTable.id, subjectId)).limit(1);
  
  res.status(201).json({
    id: subject.id,
    name: subject.name,
    icon: subject.icon,
    color: subject.color,
    description: subject.description,
  });
});

export default router;
