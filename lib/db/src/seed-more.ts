import { config } from "dotenv";
import path from "path";

// Load environment variables from various possible paths
config({ path: path.resolve(process.cwd(), ".env") });
config({ path: path.resolve(process.cwd(), "../.env") });
config({ path: path.resolve(process.cwd(), "../../.env") });

/**
 * SCRUM-36: Seed học sinh trong lớp & attendance records
 * SCRUM-43: Seed assignments & submissions mẫu
 *
 * ⚠️  Script này KHÔNG tạo user giả.
 *     Nó đọc user/class thật đã có trong DB (do web system tạo trước)
 *     và chỉ thêm dữ liệu còn thiếu (attendance, assignments, submissions).
 */
async function seedMoreData() {
  const { db } = await import("./index.js");
  const {
    usersTable,
    classesTable,
    classStudentsTable,
    attendanceTable,
    assignmentsTable,
    submissionsTable,
    postsTable,
    matchesTable,
    subjectsTable,
  } = await import("./schema/index.js");
  const { eq, and, sql } = await import("drizzle-orm");

  console.log("=== SCRUM-36 / SCRUM-43: Seed dữ liệu thật ===");
  console.log("Database URL:", process.env.DATABASE_URL ? "[OK]" : "[MISSING]");

  try {
    // ─────────────────────────────────────────────────────────────────────────
    // 1. Đọc danh sách học sinh (student) thật từ DB
    // ─────────────────────────────────────────────────────────────────────────
    const allStudents = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.role, "student"));

    if (allStudents.length === 0) {
      console.error(
        "❌ Không tìm thấy học sinh nào trong DB. " +
          "Vui lòng đảm bảo hệ thống web đã tạo tài khoản học sinh trước.",
      );
      process.exit(1);
    }
    console.log(
      `✅ Tìm thấy ${allStudents.length} học sinh: ${allStudents.map((s) => s.username).join(", ")}`,
    );

    // ─────────────────────────────────────────────────────────────────────────
    // 2. Đọc danh sách lớp học thật từ DB
    // ─────────────────────────────────────────────────────────────────────────
    const allClasses = await db.select().from(classesTable);

    if (allClasses.length === 0) {
      console.error(
        "❌ Không tìm thấy lớp học nào trong DB. " +
          "Vui lòng tạo lớp học trên web trước khi chạy seed.",
      );
      process.exit(1);
    }
    console.log(
      `✅ Tìm thấy ${allClasses.length} lớp học: ${allClasses.map((c) => c.name).join(", ")}`,
    );

    // ─────────────────────────────────────────────────────────────────────────
    // 3. Ghi học sinh vào lớp (class_students) — bỏ qua nếu đã có
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Bước 1: Ghi học sinh vào lớp (class_students) ---");

    for (const cls of allClasses) {
      // Chỉ enroll vào lớp có trạng thái active/ongoing
      if (!["upcoming", "ongoing", "active"].includes(cls.status)) continue;

      for (const student of allStudents) {
        const existing = await db
          .select()
          .from(classStudentsTable)
          .where(
            and(
              eq(classStudentsTable.classId, cls.id),
              eq(classStudentsTable.studentId, student.id),
            ),
          )
          .limit(1);

        if (existing.length > 0) {
          console.log(
            `  [skip] ${student.username} đã trong lớp "${cls.name}"`,
          );
        } else {
          await db.insert(classStudentsTable).values({
            classId: cls.id,
            studentId: student.id,
          });
          console.log(
            `  [ok]   Enroll ${student.username} → lớp "${cls.name}"`,
          );
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 4. Seed attendance records cho 7 ngày gần nhất
    //    Dùng đúng học sinh đã enroll trong từng lớp
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Bước 2: Seed attendance records (7 ngày gần nhất) ---");

    // Trạng thái điểm danh mẫu thực tế (tỉ lệ đi học cao)
    const attendancePool: Array<"present" | "absent" | "late" | "excused"> = [
      "present",
      "present",
      "present",
      "present",
      "present",
      "late",
      "absent",
    ];

    const today = new Date();

    for (const cls of allClasses) {
      // Lấy danh sách học sinh thực tế đã enroll trong lớp này
      const enrolledRows = await db
        .select()
        .from(classStudentsTable)
        .where(eq(classStudentsTable.classId, cls.id));

      const enrolledStudentIds = enrolledRows.map((r) => r.studentId);

      if (enrolledStudentIds.length === 0) {
        console.log(`  [skip] Lớp "${cls.name}" chưa có học sinh nào.`);
        continue;
      }

      for (const studentId of enrolledStudentIds) {
        const student = allStudents.find((s) => s.id === studentId);
        const label = student ? student.username : `ID:${studentId}`;

        for (let dayOffset = 6; dayOffset >= 0; dayOffset--) {
          const date = new Date(today);
          date.setDate(today.getDate() - dayOffset);
          date.setHours(8, 0, 0, 0);

          // Kiểm tra đã có bản ghi trong ngày này chưa (so sánh ngày)
          const startOfDay = new Date(date);
          startOfDay.setHours(0, 0, 0, 0);
          const endOfDay = new Date(date);
          endOfDay.setHours(23, 59, 59, 999);

          const existingRecords = await db
            .select()
            .from(attendanceTable)
            .where(
              and(
                eq(attendanceTable.classId, cls.id),
                eq(attendanceTable.studentId, studentId),
              ),
            );

          const hasRecordOnDay = existingRecords.some((att) => {
            const attDate = new Date(att.date);
            return attDate >= startOfDay && attDate <= endOfDay;
          });

          if (hasRecordOnDay) {
            console.log(
              `  [skip] Attendance ${label} lớp "${cls.name}" ngày ${date.toLocaleDateString("vi-VN")} đã có`,
            );
            continue;
          }

          const status =
            attendancePool[Math.floor(Math.random() * attendancePool.length)];
          const note =
            status === "absent"
              ? "Vắng không phép"
              : status === "late"
                ? "Đến muộn 10 phút"
                : status === "excused"
                  ? "Có phép"
                  : null;

          await db.insert(attendanceTable).values({
            classId: cls.id,
            studentId,
            date,
            status,
            note,
          });

          console.log(
            `  [ok]   ${label} | "${cls.name}" | ${date.toLocaleDateString("vi-VN")} | ${status}`,
          );
        }
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 5. Seed assignments cho từng lớp (SCRUM-43)
    //    Chỉ tạo nếu lớp chưa có bài tập nào
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Bước 3: Seed assignments (SCRUM-43) ---");

    const assignmentIds: number[] = [];

    for (const cls of allClasses) {
      if (!["upcoming", "ongoing", "active"].includes(cls.status)) continue;

      const assignmentTemplates = [
        {
          title: `[${cls.name}] Bài tập số 1 — Ôn tập kiến thức cơ bản`,
          description:
            "Các em hoàn thành bài tập theo yêu cầu của thầy/cô và nộp đúng hạn. " +
            "Ghi rõ họ tên và lớp trên bài làm.",
          daysDue: 5,
          maxPoints: 10,
        },
        {
          title: `[${cls.name}] Bài tập số 2 — Bài tập nâng cao`,
          description:
            "Bài tập này yêu cầu vận dụng kiến thức đã học vào các bài toán nâng cao. " +
            "Khuyến khích các em tham khảo thêm tài liệu.",
          daysDue: 14,
          maxPoints: 10,
        },
        {
          title: `[${cls.name}] Kiểm tra giữa kỳ`,
          description:
            "Bài kiểm tra đánh giá năng lực giữa kỳ. Phạm vi: toàn bộ nội dung đã học. " +
            "Thời gian làm bài: 45 phút. Nghiêm túc làm bài cá nhân.",
          daysDue: 21,
          maxPoints: 10,
        },
      ];

      for (const template of assignmentTemplates) {
        // Kiểm tra bài tập đã tồn tại theo title + classId
        const existing = await db
          .select()
          .from(assignmentsTable)
          .where(
            and(
              eq(assignmentsTable.classId, cls.id),
              eq(assignmentsTable.title, template.title),
            ),
          )
          .limit(1);

        if (existing.length > 0) {
          console.log(
            `  [skip] Assignment "${template.title}" đã tồn tại (ID: ${existing[0].id})`,
          );
          assignmentIds.push(existing[0].id);
          continue;
        }

        const dueDate = new Date(today);
        dueDate.setDate(today.getDate() + template.daysDue);

        const [{ insertId }] = await db.insert(assignmentsTable).values({
          classId: cls.id,
          title: template.title,
          description: template.description,
          dueDate,
          maxPoints: template.maxPoints,
          attachmentType: "view",
          status: "active",
        });

        console.log(
          `  [ok]   Tạo assignment "${template.title}" (ID: ${insertId})`,
        );
        assignmentIds.push(insertId);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 6. Seed submissions từ học sinh thật (SCRUM-43)
    //    Chỉ tạo cho assignment thuộc lớp mà học sinh đã enroll
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- Bước 4: Seed submissions (SCRUM-43) ---");

    const submissionContents = [
      "Em đã hoàn thành bài tập theo yêu cầu. Kính nhờ thầy/cô xem và nhận xét ạ.",
      "Dạ em nộp bài ạ. Em có một số câu chưa chắc, mong thầy/cô chỉnh sửa giúp em.",
      "Em đã làm hết các bài trong đề. Có câu cuối em không chắc đáp án, em ghi cách làm để thầy/cô xem ạ.",
      "Kính gửi thầy/cô, em xin nộp bài tập ạ. Em đã cố gắng làm hết sức.",
    ];

    const feedbackPool = [
      "Bài làm tốt, trình bày rõ ràng. Tiếp tục phát huy!",
      "Đúng hướng nhưng cần trình bày chi tiết hơn ở phần 2.",
      "Bài giải xuất sắc, đạt điểm tuyệt đối!",
      "Có cố gắng, cần ôn lại lý thuyết phần đầu.",
      "Nộp bài đúng hạn, một số câu còn sai sót nhỏ.",
    ];

    const gradePool = ["7.0", "7.5", "8.0", "8.5", "9.0", "9.5", "10.0"];

    // Lấy lại toàn bộ assignments vừa tạo để map theo classId
    const allAssignments = await db.select().from(assignmentsTable);

    for (const assignment of allAssignments) {
      // Lấy học sinh đã enroll trong lớp của bài tập này
      const enrolledRows = await db
        .select()
        .from(classStudentsTable)
        .where(eq(classStudentsTable.classId, assignment.classId));

      if (enrolledRows.length === 0) continue;

      for (const enrollment of enrolledRows) {
        const studentId = enrollment.studentId;
        const student = allStudents.find((s) => s.id === studentId);
        const label = student ? student.username : `ID:${studentId}`;

        // Kiểm tra đã nộp chưa
        const existingSub = await db
          .select()
          .from(submissionsTable)
          .where(
            and(
              eq(submissionsTable.assignmentId, assignment.id),
              eq(submissionsTable.studentId, studentId),
            ),
          )
          .limit(1);

        if (existingSub.length > 0) {
          console.log(
            `  [skip] ${label} đã nộp bài assignment "${assignment.title}"`,
          );
          continue;
        }

        // 80% học sinh nộp bài, 20% chưa nộp (thực tế hơn)
        const shouldSubmit = Math.random() < 0.8;
        if (!shouldSubmit) {
          console.log(
            `  [skip] ${label} chưa nộp bài "${assignment.title}" (mô phỏng chưa nộp)`,
          );
          continue;
        }

        // Xác suất đã chấm điểm: 60% graded, 20% submitted, 20% returned
        const rand = Math.random();
        const status =
          rand < 0.6 ? "graded" : rand < 0.8 ? "submitted" : "returned";
        const isGraded = status === "graded" || status === "returned";
        const grade = isGraded
          ? gradePool[Math.floor(Math.random() * gradePool.length)]
          : null;
        const feedback = isGraded
          ? feedbackPool[Math.floor(Math.random() * feedbackPool.length)]
          : null;
        const content =
          submissionContents[
            Math.floor(Math.random() * submissionContents.length)
          ];

        await db.insert(submissionsTable).values({
          assignmentId: assignment.id,
          studentId,
          content,
          status,
          grade,
          feedback,
          isLate: false,
          unsubmitCount: 0,
        });

        // Cập nhật đếm submissions trong assignment
        await db.update(assignmentsTable)
          .set({ submissions: sql`submissions + 1` })
          .where(eq(assignmentsTable.id, assignment.id))
          .catch(() => {});

        console.log(
          `  [ok]   ${label} nộp "${assignment.title}" → ${status}${grade ? ` (${grade})` : ""}`,
        );
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // 6. SCRUM-59: Seed bài đăng Marketplace & Yêu cầu kết nối (Match requests)
    // ─────────────────────────────────────────────────────────────────────────
    console.log("\n--- SCRUM-59: Seed bài đăng Marketplace & Match Requests ---");
    const tutors = await db.select().from(usersTable).where(eq(usersTable.role, "tutor"));
    const teachers = await db.select().from(usersTable).where(eq(usersTable.role, "teacher"));
    const allTutors = [...tutors, ...teachers];
    const subjects = await db.select().from(subjectsTable);

    if (allTutors.length > 0 && subjects.length > 0) {
      const samplePosts = [
        {
          type: "teach",
          title: "Nhận dạy kèm Toán 12 ôn thi THPT QG - Cam kết 8+",
          description: "Phương pháp tư duy nhanh, luyện đề chuẩn cấu trúc Bộ GD&ĐT. Hỗ trợ 24/7 qua chat.",
          pricePerHour: 200000,
          grade: "Lớp 12",
          location: "Quận 1, TP.HCM",
          learningMode: "online",
          schedule: "Thứ 2, 4, 6 (19:30 - 21:00)",
        },
        {
          type: "teach",
          title: "Gia sư Tiếng Anh Giao Tiếp & Luyện Thi IELTS 6.5+",
          description: "Giáo trình chuẩn Cambridge, tập trung phản xạ nghe nói và viết essay đúng chuẩn.",
          pricePerHour: 250000,
          grade: "Đại học / Người đi làm",
          location: "Bình Thạnh, TP.HCM",
          learningMode: "hybrid",
          schedule: "Thứ 3, 5, 7 (18:00 - 19:30)",
        },
        {
          type: "learn",
          title: "Tìm gia sư Vật Lý lớp 10 luyện thi HSG",
          description: "Cần tìm thầy/cô kèm 1-1 chuyên sâu phần Cơ học và Nhiệt học. Học phí thỏa thuận.",
          pricePerHour: 180000,
          grade: "Lớp 10",
          location: "Cầu Giấy, Hà Nội",
          learningMode: "online",
          schedule: "Cuối tuần",
        },
      ];

      for (let i = 0; i < samplePosts.length; i++) {
        const p = samplePosts[i];
        const tutor = allTutors[i % allTutors.length];
        const subject = subjects[i % subjects.length];

        const existingPost = await db
          .select()
          .from(postsTable)
          .where(and(eq(postsTable.title, p.title), eq(postsTable.userId, tutor.id)))
          .limit(1);

        let postId: number;
        if (existingPost.length === 0) {
          const [{ insertId }] = await db.insert(postsTable).values({
            type: p.type,
            title: p.title,
            description: p.description,
            subjectId: subject.id,
            userId: tutor.id,
            pricePerHour: p.pricePerHour,
            isNegotiable: true,
            schedule: p.schedule,
            grade: p.grade,
            location: p.location,
            learningMode: p.learningMode,
            status: "active",
          });
          postId = insertId;
          console.log(`  [ok]   Tạo bài đăng: "${p.title}" bởi ${tutor.fullName}`);
        } else {
          postId = existingPost[0].id;
          console.log(`  [skip] Bài đăng "${p.title}" đã tồn tại.`);
        }

        // Seed match request từ student
        if (allStudents.length > 0) {
          const student = allStudents[i % allStudents.length];
          const existingMatch = await db
            .select()
            .from(matchesTable)
            .where(and(eq(matchesTable.postId, postId), eq(matchesTable.studentId, student.id)))
            .limit(1);

          if (existingMatch.length === 0) {
            await db.insert(matchesTable).values({
              teacherId: tutor.id,
              studentId: student.id,
              subjectId: subject.id,
              postId: postId,
              status: i === 0 ? "pending" : "accepted",
              message: "Em muốn đăng ký học lớp này ạ, mong thầy/cô duyệt yêu cầu!",
            });
            console.log(`  [ok]   Tạo match request từ ${student.fullName} -> ${tutor.fullName}`);
          }
        }
      }
    }

    console.log("\n✅ Seed hoàn tất!");
    console.log("   - Attendance records: đã seed cho 7 ngày gần nhất");
    console.log("   - Assignments: đã seed 3 bài/lớp");
    console.log("   - Submissions: đã seed từ học sinh thật (đã enroll)");
    console.log("   - Posts & Matches: đã seed bài đăng Marketplace và kết nối mẫu");
  } catch (error) {
    console.error("❌ Lỗi trong quá trình seed:", error);
    process.exit(1);
  }

  process.exit(0);
}

seedMoreData();
