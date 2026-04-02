# Workspace — Arcaea Learning Platform

## Overview

Arcaea là nền tảng học tập và kết nối gia sư trực tuyến, kết hợp Microsoft Teams với chợ gia sư ngoài giờ. Học sinh và giáo viên có thể tìm nhau, kết nối, và học trực tuyến.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod, drizzle-zod
- **API codegen**: Orval (from OpenAPI spec)
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui
- **Auth**: Session-based (token in localStorage)
- **Routing**: wouter

## Features

- **Đăng nhập / Đăng ký** - Hỗ trợ 3 vai trò: học sinh, giáo viên, quản trị viên
- **Chợ gia sư** - Giáo viên/sinh viên đăng bài dạy học; học sinh đăng bài tìm gia sư
- **Hệ thống kết nối** - Match request giữa người dạy và người học
- **Nhắn tin** - Chat real-time theo kiểu Teams (direct, group, class channels)
- **Lớp học** - Tạo và quản lý lớp học, video meeting room
- **Bài tập** - Tạo và nộp bài tập
- **Tài liệu** - Upload và chia sẻ tài liệu
- **Lịch học** - Xem lịch học theo tuần
- **Thông báo** - Hệ thống thông báo
- **Quản trị** - Admin panel quản lý người dùng và môn học

## Demo Accounts

| Tài khoản | Mật khẩu | Vai trò |
|-----------|----------|---------|
| admin | 123 | Quản trị viên |
| gv1 | 123 | Giáo viên (Toán, Vật Lý) |
| gv2 | 123 | Giáo viên (Anh Văn, Ngữ Văn) |
| hs1 | 123 | Học sinh (Lớp 10) |
| hs2 | 123 | Học sinh (Lớp 8) |
| sv1 | 123 | Sinh viên (có thể dạy kèm) |

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server
│   └── tutor-platform/     # React + Vite frontend
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/
└── package.json
```

## API Routes

All routes prefixed with `/api`:
- `POST /auth/login`, `/auth/register`, `/auth/logout`
- `GET /auth/me`
- `GET/PATCH /users`, `/users/:id`
- `GET/POST /subjects`
- `GET/POST/DELETE /posts`
- `GET/POST/PATCH /matches`
- `GET/POST /channels`, `/channels/:id/messages`
- `GET/POST /classes`, `/classes/:id`
- `GET/POST /classes/:id/assignments`
- `GET/POST /documents`
- `GET /schedule`
- `GET /notifications`, `PATCH /notifications/:id/read`
- `GET /dashboard/stats`, `/dashboard/recent-activity`, `/dashboard/upcoming-classes`
