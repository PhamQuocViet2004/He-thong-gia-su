import { mysqlTable, varchar, int, boolean, timestamp, float, json, text, mysqlEnum, uniqueIndex, longtext } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table
export const usersTable = mysqlTable("users", {
  id: int("id").primaryKey().autoincrement(),
  username: varchar("username", { length: 255 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  fullName: varchar("full_name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  role: varchar("role", { length: 50 }).notNull().default("student"), // student, tutor, teacher, parent, admin
  grade: varchar("grade", { length: 50 }),
  subjects: json("subjects").$type<string[]>().default([]),
  bio: text("bio"),
  phone: varchar("phone", { length: 20 }),
  title: varchar("title", { length: 100 }), // Optional title/degree (Giáo sư, Tiến sĩ, etc.)
  dob: varchar("dob", { length: 20 }), // Date of birth
  occupation: varchar("occupation", { length: 100 }), // Nghề nghiệp
  address: text("address"), // Nơi ở
  experience: varchar("experience", { length: 100 }), // Kinh nghiệm giảng dạy (ví dụ: 5 năm)
  specialization: varchar("specialization", { length: 255 }), // Môn giảng dạy/Chuyên môn
  avatarUrl: longtext("avatar_url"),
  rating: float("rating").default(0),
  totalClasses: int("total_classes").default(0),
  isOnline: boolean("is_online").default(false),
  isVerified: boolean("is_verified").notNull().default(false), // KYC status (Tích xanh)
  parentId: int("parent_id"), // Linked parent for students
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | locked
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true }) as any;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;

// Subjects table
export const subjectsTable = mysqlTable("subjects", {
  id: int("id").primaryKey().autoincrement(),
  name: varchar("name", { length: 255 }).notNull(),
  icon: varchar("icon", { length: 50 }).default("📚"),
  color: varchar("color", { length: 20 }).default("#6C5DD3"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSubjectSchema = createInsertSchema(subjectsTable).omit({ id: true, createdAt: true }) as any;
export type InsertSubject = z.infer<typeof insertSubjectSchema>;
export type Subject = typeof subjectsTable.$inferSelect;

// Posts table (tutor listings)
export const postsTable = mysqlTable("posts", {
  id: int("id").primaryKey().autoincrement(),
  type: varchar("type", { length: 20 }).notNull(), // teach | learn
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  subjectId: int("subject_id").notNull().references(() => subjectsTable.id),
  userId: int("user_id").notNull().references(() => usersTable.id),
  availableTimes: json("available_times").$type<string[]>().default([]),
  pricePerHour: float("price_per_hour"),
  isNegotiable: boolean("is_negotiable").default(true),
  schedule: text("schedule"),
  grade: varchar("grade", { length: 50 }),
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | closed | matched
  location: varchar("location", { length: 255 }),
  learningMode: varchar("learning_mode", { length: 50 }).default("online"), // online | offline
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertPostSchema = createInsertSchema(postsTable).omit({ id: true, createdAt: true }) as any;
export type InsertPost = z.infer<typeof insertPostSchema>;
export type Post = typeof postsTable.$inferSelect;

// Matches table
export const matchesTable = mysqlTable("matches", {
  id: int("id").primaryKey().autoincrement(),
  teacherId: int("teacher_id").notNull().references(() => usersTable.id),
  studentId: int("student_id").notNull().references(() => usersTable.id),
  subjectId: int("subject_id").notNull().references(() => subjectsTable.id),
  postId: int("post_id").references(() => postsTable.id),
  classId: int("class_id"), // Added to link to the created class
  channelId: int("channel_id"), // Added to link to the chat channel
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | accepted | declined
  message: text("message"),
  isSeen: boolean("is_seen").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unq: uniqueIndex("post_student_unq").on(table.postId, table.studentId),
}));

export const insertMatchSchema = createInsertSchema(matchesTable).omit({ id: true, createdAt: true }) as any;
export type InsertMatch = z.infer<typeof insertMatchSchema>;
export type Match = typeof matchesTable.$inferSelect;

// Channels table (chat)
export const channelsTable = mysqlTable("channels", {
  id: int("id").primaryKey().autoincrement(),
  name: varchar("name", { length: 255 }),
  type: varchar("type", { length: 50 }).notNull(), // direct | group | class
  classId: int("class_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertChannelSchema = createInsertSchema(channelsTable).omit({ id: true, createdAt: true }) as any;
export type InsertChannel = z.infer<typeof insertChannelSchema>;
export type Channel = typeof channelsTable.$inferSelect;

// Channel participants
export const channelParticipantsTable = mysqlTable("channel_participants", {
  id: int("id").primaryKey().autoincrement(),
  channelId: int("channel_id").notNull().references(() => channelsTable.id),
  userId: int("user_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unq: uniqueIndex("channel_user_unq").on(table.channelId, table.userId),
}));

// Messages table
export const messagesTable = mysqlTable("messages", {
  id: int("id").primaryKey().autoincrement(),
  channelId: int("channel_id").notNull().references(() => channelsTable.id),
  senderId: int("sender_id").notNull().references(() => usersTable.id),
  content: text("content").notNull(),
  type: varchar("type", { length: 50 }).notNull().default("text"), // text | file | image | system
  fileUrl: text("file_url"),
  fileName: varchar("file_name", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertMessageSchema = createInsertSchema(messagesTable).omit({ id: true, createdAt: true }) as any;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Message = typeof messagesTable.$inferSelect;

// Classes table
export const classesTable = mysqlTable("classes", {
  id: int("id").primaryKey().autoincrement(),
  name: varchar("name", { length: 255 }).notNull(),
  subjectId: int("subject_id").notNull().references(() => subjectsTable.id),
  teacherId: int("teacher_id").notNull().references(() => usersTable.id),
  schedule: text("schedule"),
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
  status: mysqlEnum("status", ["upcoming", "ongoing", "completion_requested", "completed", "cancelled"]).notNull().default("upcoming"),
  completionRequestedById: int("completion_requested_by_id").references(() => usersTable.id, { onDelete: "set null" }),
  meetingRoomId: varchar("meeting_room_id", { length: 255 }),
  description: text("description"),
  channelId: int("channel_id").references(() => channelsTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertClassSchema = createInsertSchema(classesTable).omit({ id: true, createdAt: true }) as any;
export type InsertClass = z.infer<typeof insertClassSchema>;
export type Class = typeof classesTable.$inferSelect;

// Class students (enrollment)
export const classStudentsTable = mysqlTable("class_students", {
  id: int("id").primaryKey().autoincrement(),
  classId: int("class_id").notNull().references(() => classesTable.id),
  studentId: int("student_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unq: uniqueIndex("class_student_unq").on(table.classId, table.studentId),
}));

// Assignments table
export const assignmentsTable = mysqlTable("assignments", {
  id: int("id").primaryKey().autoincrement(),
  classId: int("class_id").notNull().references(() => classesTable.id),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  dueDate: timestamp("due_date").notNull(),
  fileUrl: longtext("file_url"),
  linkUrl: text("link_url"), // Added for link support
  maxPoints: int("max_points").default(100).notNull(),
  attachmentType: varchar("attachment_type", { length: 20 }).default("view").notNull(), // view | edit | copy
  status: varchar("status", { length: 20 }).notNull().default("active"), // active | closed
  submissions: int("submissions").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertAssignmentSchema = createInsertSchema(assignmentsTable).omit({ id: true, createdAt: true }) as any;
export type InsertAssignment = z.infer<typeof insertAssignmentSchema>;
export type Assignment = typeof assignmentsTable.$inferSelect;

// Submissions table
export const submissionsTable = mysqlTable("submissions", {
  id: int("id").primaryKey().autoincrement(),
  assignmentId: int("assignment_id").notNull().references(() => assignmentsTable.id),
  studentId: int("student_id").notNull().references(() => usersTable.id),
  content: text("content"),
  fileUrl: longtext("file_url"),
  linkUrl: text("link_url"),
  status: varchar("status", { length: 20 }).notNull().default("submitted"), // submitted | graded | returned
  grade: varchar("grade", { length: 50 }),
  feedback: text("feedback"),
  isLate: boolean("is_late").default(false).notNull(),
  unsubmitCount: int("unsubmit_count").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertSubmissionSchema = createInsertSchema(submissionsTable).omit({ id: true, createdAt: true }) as any;
export type InsertSubmission = z.infer<typeof insertSubmissionSchema>;
export type Submission = typeof submissionsTable.$inferSelect;

// Documents table
export const documentsTable = mysqlTable("documents", {
  id: int("id").primaryKey().autoincrement(),
  title: varchar("title", { length: 255 }).notNull(),
  fileUrl: longtext("file_url").notNull(),
  fileType: varchar("file_type", { length: 50 }),
  fileSize: int("file_size"),
  classId: int("class_id").references(() => classesTable.id),
  uploadedById: int("uploaded_by_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDocumentSchema = createInsertSchema(documentsTable).omit({ id: true, createdAt: true }) as any;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Document = typeof documentsTable.$inferSelect;

// Notifications table
export const notificationsTable = mysqlTable("notifications", {
  id: int("id").primaryKey().autoincrement(),
  userId: int("user_id").notNull().references(() => usersTable.id),
  type: varchar("type", { length: 50 }).notNull(), // match_request | match_accepted | new_message | assignment | class_reminder | system
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  refId: int("ref_id"),
  refType: varchar("ref_type", { length: 50 }),
  isRead: boolean("is_read").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertNotificationSchema = createInsertSchema(notificationsTable).omit({ id: true, createdAt: true }) as any;
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notificationsTable.$inferSelect;

// Reviews table
export const reviewsTable = mysqlTable("reviews", {
  id: int("id").primaryKey().autoincrement(),
  classId: int("class_id").references(() => classesTable.id, { onDelete: "set null" }),
  reviewerId: int("reviewer_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  revieweeId: int("reviewee_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  rating: int("rating").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unq: uniqueIndex("class_reviewer_unq").on(table.classId, table.reviewerId),
}));

export const insertReviewSchema = createInsertSchema(reviewsTable).omit({ id: true, createdAt: true }) as any;
export type InsertReview = z.infer<typeof insertReviewSchema>;
export type Review = typeof reviewsTable.$inferSelect;

// Sessions table (for auth)
export const sessionsTable = mysqlTable("sessions", {
  id: int("id").primaryKey().autoincrement(),
  userId: int("user_id").notNull().references(() => usersTable.id),
  token: varchar("token", { length: 255 }).notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Session = typeof sessionsTable.$inferSelect;

// Schedule change requests table
export const scheduleRequestsTable = mysqlTable("schedule_requests", {
  id: int("id").primaryKey().autoincrement(),
  classId: int("class_id").notNull().references(() => classesTable.id),
  requestedById: int("requested_by_id").notNull().references(() => usersTable.id),
  currentSchedule: text("current_schedule"),
  newSchedule: text("new_schedule").notNull(),
  reason: text("reason"),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | approved | rejected
  reviewedById: int("reviewed_by_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Parent-Child connection requests
export const parentChildRequestsTable = mysqlTable("parent_child_requests", {
  id: int("id").primaryKey().autoincrement(),
  parentId: int("parent_id").notNull().references(() => usersTable.id),
  studentId: int("student_id").notNull().references(() => usersTable.id),
  status: varchar("status", { length: 20 }).notNull().default("pending"), // pending | accepted | declined
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  unq: uniqueIndex("parent_student_req_unq").on(table.parentId, table.studentId),
}));

export const attendanceTable = mysqlTable("attendance", {
  id: int("id").primaryKey().autoincrement(),
  classId: int("class_id").notNull().references(() => classesTable.id),
  studentId: int("student_id").notNull().references(() => usersTable.id),
  date: timestamp("date").defaultNow().notNull(),
  status: varchar("status", { length: 20 }).notNull(), // present | absent | late
  note: text("note"),
});
