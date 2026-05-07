/**
 * Shared TypeScript interfaces for the Tutor Platform frontend.
 * Use these instead of `any` casts throughout the application.
 */

export type UserRole = "student" | "tutor" | "teacher" | "admin" | "parent";
export type UserStatus = "active" | "locked";
export type ClassStatus = "upcoming" | "ongoing" | "completion_requested" | "completed";
export type MatchStatus = "pending" | "accepted" | "declined";
export type PostType = "teach" | "learn";
export type LearningMode = "online" | "offline" | "hybrid";
export type SubmissionStatus = "submitted" | "graded";

export interface User {
  id: number;
  username: string;
  fullName: string;
  email: string;
  role: UserRole;
  title?: string;
  grade?: string;
  subjects: string[];
  bio?: string;
  phone?: string;
  avatarUrl: string;
  rating: number;
  totalClasses: number;
  isOnline: boolean;
  isVerified: boolean;
  parentId?: number;
  status: UserStatus;
  createdAt: string;
}

export interface Subject {
  id: number;
  name: string;
  icon?: string;
  color?: string;
}

export interface Class {
  id: number;
  name: string;
  subjectId: number;
  subject: Subject | null;
  teacherId: number;
  teacher: User | null;
  students: User[];
  schedule?: string;
  startTime?: string;
  endTime?: string;
  status: ClassStatus;
  completionRequestedById?: number;
  meetingRoomId?: string;
  description?: string;
  channelId?: number;
  createdAt: string;
}

export interface Assignment {
  id: number;
  classId: number;
  title: string;
  description?: string;
  dueDate: string;
  fileUrl?: string;
  linkUrl?: string;
  submissions: number;
  createdAt: string;
}

export interface Submission {
  id: number;
  assignmentId: number;
  studentId: number;
  student?: User;
  fileUrl?: string;
  linkUrl?: string;
  content?: string;
  status: SubmissionStatus;
  grade?: number;
  feedback?: string;
  createdAt: string;
}

export interface Match {
  id: number;
  teacherId: number;
  teacher: User | null;
  studentId: number;
  student: User | null;
  subjectId: number;
  subject: Subject | null;
  postId?: number;
  classId?: number;
  channelId?: number;
  status: MatchStatus;
  message?: string;
  isSeen: boolean;
  createdAt: string;
}

export interface Post {
  id: number;
  type: PostType;
  title: string;
  description?: string;
  subjectId: number;
  subject: Subject | null;
  userId: number;
  user: User | null;
  availableTimes: string[];
  pricePerHour?: number;
  isNegotiable?: boolean;
  schedule?: string;
  grade?: string;
  status: string;
  location?: string;
  learningMode: LearningMode;
  createdAt: string;
}

export interface Notification {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  refId?: number;
  refType?: string;
  createdAt: string;
}

export interface Channel {
  id: number;
  name?: string;
  type: "direct" | "group" | "class";
  classId?: number;
  lastMessage?: string;
  unreadCount?: number;
  participants?: User[];
  createdAt: string;
}

export interface Message {
  id: number;
  channelId: number;
  userId: number;
  user?: User;
  content: string;
  fileUrl?: string;
  createdAt: string;
}

export interface Review {
  id: number;
  classId: number;
  reviewerId: number;
  reviewer?: User;
  revieweeId: number;
  rating: number;
  comment?: string;
  createdAt: string;
}
