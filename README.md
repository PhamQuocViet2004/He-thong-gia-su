# 🎓 Tutor Platform - Hệ thống Quản lý và Kết nối Gia sư Trực tuyến

**Tutor Platform** là một nền tảng quản lý giáo dục toàn diện, kết nối giữa Gia sư (Tutor), Học sinh (Student) và Phụ huynh (Parent). Hệ thống tập trung vào việc tối ưu hóa quy trình học tập, tương tác thời gian thực và theo dõi tiến độ một cách minh bạch.

---

## 🚀 Công nghệ sử dụng (Tech Stack)

Hệ thống được xây dựng trên kiến trúc **Monorepo** hiện đại, đảm bảo tính nhất quán giữa Frontend và Backend.

### Frontend
- **Ngôn ngữ:** TypeScript, React.js (Vite)
- **Styling:** Vanilla CSS & Tailwind CSS (Modern UI/UX)
- **State Management:** TanStack Query (React Query) v5
- **Icons:** Lucide React
- **Routing:** Wouter (Lightweight)

### Backend
- **Ngôn ngữ:** Node.js, Express.js
- **Database ORM:** Drizzle ORM (Type-safe)
- **Database:** MySQL (Asia/Ho_Chi_Minh Timezone Sync)
- **Real-time:** Socket.io (Thông báo và Chat)
- **Authentication:** JSON Web Token (JWT) & Bcrypt

---

## 🛠️ Các chức năng chính (Key Features)

### 1. Quản lý người dùng & Phân quyền (RBAC)
- **Admin:** Quản lý toàn bộ hệ thống, phê duyệt gia sư, quản lý lớp học và người dùng.
- **Tutor:** Tạo hồ sơ năng lực, quản lý lớp học, giao bài tập, điểm danh buổi học.
- **Student:** Tìm kiếm gia sư, tham gia lớp học, nộp bài tập, theo dõi lịch học.
- **Parent:** Kết nối tài khoản của con để theo dõi tiến độ, điểm số và nhận cảnh báo deadline.

### 2. Hệ thống Chat thời gian thực (Premium Chat)
- **Tương tác trực tiếp:** Trò chuyện giữa Gia sư - Học sinh - Phụ huynh.
- **Gửi đa phương tiện:** Hỗ trợ gửi hình ảnh (có xem trước) và tệp tin tài liệu.
- **Tính năng nâng cao:** Xóa tin nhắn, trạng thái online/offline, xem lại lịch sử tin nhắn.
- **Hệ thống giờ giấc:** Đồng bộ hóa chính xác giờ Việt Nam (UTC+7) trên toàn hệ thống.

### 3. Quản lý lớp học & Học tập
- **Lớp học:** Tạo lớp, quản lý thời khóa biểu (Schedule).
- **Điểm danh (Attendance):** Gia sư điểm danh từng buổi học với các trạng thái: Có mặt, Vắng, Đi muộn.
- **Bài tập (Assignments):** 
    - Gia sư giao bài kèm tài liệu; Học sinh nộp bài (file/link).
    - Gia sư chấm điểm và phản hồi (Feedback) trực tiếp.

### 4. Bảng điều khiển (Dashboard) & Thống kê
- Tổng quan chỉ số: Số lớp học, tin nhắn mới, tài liệu, tiến độ hoàn thành.
- **Parent Monitoring:** Biểu đồ tiến độ chuyên sâu, tỉ lệ chuyên cần và cảnh báo deadline bài tập trong vòng 24h của con.

---

## 🔄 Luồng hoạt động chính (Workflows)

### Luồng học tập (Learning Flow)
1. **Gia sư** tạo lớp học và mời **Học sinh**.
2. **Gia sư** thiết lập lịch học và thực hiện điểm danh mỗi buổi.
3. **Gia sư** giao bài tập; **Học sinh** nhận thông báo, làm bài và nộp bài.
4. **Gia sư** chấm điểm, học sinh nhận kết quả và phản hồi ngay lập tức qua thông báo.

### Luồng Phụ huynh (Parental Control Flow)
1. **Phụ huynh** gửi yêu cầu kết nối bằng Email/Username của **Con**.
2. **Học sinh** nhấn "Chấp nhận" yêu cầu kết nối.
3. **Phụ huynh** theo dõi Dashboard để cập nhật tiến độ học tập thực tế của con.

---

## 📂 Cấu trúc thư mục (Project Structure)

```text
├── api-server/          # Express Backend (API & Socket.io)
├── tutor-platform/      # React Frontend (UI & Logic)
├── lib/                 # Các thư viện dùng chung (Core packages)
│   ├── db/              # Schema Database & Drizzle Config
│   ├── api-client/      # Axios client dùng cho Frontend
│   └── api-client-react/# Hooks (React Query) cho API
└── artifacts/           # Tài liệu và các file cấu hình hỗ trợ
```

---

## 💻 Hướng dẫn cài đặt (Installation)

1. **Clone dự án:**
   ```bash
   git clone [url-project]
   ```
2. **Cài đặt dependencies (yêu cầu pnpm):**
   ```bash
   pnpm install
   ```
3. **Cấu hình môi trường:** Tạo file `.env` tại `api-server/` và điền:
   - `DATABASE_URL`: mysql://user:pass@host:port/db
   - `JWT_SECRET`: Chuỗi bí mật bất kỳ
4. **Khởi chạy hệ thống:**
   ```bash
   pnpm run dev
   ```

---
*Dự án được thực hiện nhằm mục đích hiện đại hóa quy trình giáo dục gia sư tại Việt Nam.*
