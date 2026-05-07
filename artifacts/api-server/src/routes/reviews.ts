import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { reviewsTable, usersTable, classesTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getAuthUser } from "./auth";

const router = Router();

router.get("/reviews", async (req: Request, res: Response) => {
  const revieweeId = req.query.revieweeId ? parseInt(req.query.revieweeId as string) : undefined;
  const classId = req.query.classId ? parseInt(req.query.classId as string) : undefined;
  
  let query = db.select().from(reviewsTable);
  
  if (revieweeId) {
    query = query.where(eq(reviewsTable.revieweeId, revieweeId));
  } else if (classId) {
    query = query.where(eq(reviewsTable.classId, classId));
  }
  
  const reviews = await query;
  
  // Format with reviewer info
  const formatted = await Promise.all(reviews.map(async (r) => {
    const [reviewer] = await db.select().from(usersTable).where(eq(usersTable.id, r.reviewerId)).limit(1);
    return {
      ...r,
      reviewerName: reviewer?.fullName || "Người dùng",
      reviewerAvatar: reviewer?.avatarUrl,
    };
  }));
  
  res.json(formatted);
});

router.post("/reviews", async (req: Request, res: Response) => {
  const user = await getAuthUser(req);
  if (!user) { res.status(401).json({ error: "Unauthorized" }); return; }
  
  const schema = z.object({
    classId: z.number().int(),
    revieweeId: z.number().int(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().optional(),
  });
  
  const body = schema.parse(req.body);
  
  // Check class
  const [cls] = await db.select().from(classesTable).where(eq(classesTable.id, body.classId)).limit(1);
  if (!cls) { res.status(404).json({ error: "Class not found" }); return; }
  if (cls.status !== "completed") { 
    res.status(400).json({ error: "Chưa thể đánh giá lớp học chưa hoàn thành" }); 
    return; 
  }
  
  // Create review
  const [{ insertId }] = await db.insert(reviewsTable).values({
    classId: body.classId,
    reviewerId: user.id,
    revieweeId: body.revieweeId,
    rating: body.rating,
    comment: body.comment,
  });
  
  // Atomic update of user rating
  await db.update(usersTable)
    .set({
      rating: sql`(SELECT AVG(rating) FROM ${reviewsTable} WHERE reviewee_id = ${body.revieweeId})`
    })
    .where(eq(usersTable.id, body.revieweeId));
    
  const [review] = await db.select().from(reviewsTable).where(eq(reviewsTable.id, insertId)).limit(1);
  res.status(201).json(review);
});

export default router;
