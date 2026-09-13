import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useGetClass } from "@workspace/api-client-react";
import { useRoute } from "wouter";
import { useAuth } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Video, CheckCircle2, Star, Trash2, Activity, Calendar } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

// Import Refactored Tabs
import { AssignmentTab } from "@/components/class-tabs/AssignmentTab";
import { DocumentTab } from "@/components/class-tabs/DocumentTab";
import { AttendanceTab } from "@/components/class-tabs/AttendanceTab";

export default function ClassDetail() {
  const [, params] = useRoute("/classes/:id");
  const classId = Number(params?.id);
  const [tab, setTab] = useState<"overview" | "assignments" | "documents" | "attendance">("overview");
  
  const { data: cls, isLoading } = useGetClass(classId, { enabled: !!classId } as any);
  const { user } = useAuth();
  const { toast } = useToast();
  
  const isTeacher = user?.id === cls?.teacherId;

  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [hasReviewed, setHasReviewed] = useState(false);

  // Schedule request state
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [newSchedule, setNewSchedule] = useState("");
  const [scheduleReason, setScheduleReason] = useState("");
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState(false);

  useEffect(() => {
    if ((cls?.status as any) === "completed" && classId) {
      fetch(`/api/reviews?classId=${classId}`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            const reviewed = data.some(r => r.reviewerId === user?.id);
            setHasReviewed(reviewed);
          }
        })
        .catch(console.error);
    }
  }, [cls?.status, classId, user?.id]);

  const handleUpdateStatus = async (status: string) => {
    try {
      const res = await fetch(`/api/classes/${classId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`
        },
        body: JSON.stringify({ status })
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Lỗi cập nhật");
      }
      toast({ title: "Thành công", description: "Đã cập nhật trạng thái lớp học" });
      window.location.reload();
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cls) return;
    try {
      const revieweeId = isTeacher ? cls.students?.[0]?.id : cls.teacherId;
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`
        },
        body: JSON.stringify({
          classId,
          revieweeId,
          rating,
          comment: reviewComment
        })
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Lỗi gửi đánh giá");
      }
      toast({ title: "Thành công", description: "Cảm ơn bạn đã đánh giá!" });
      setIsReviewOpen(false);
      window.location.reload();
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
    }
  };

  const handleDeleteClass = async () => {
    if (!confirm("CẢNH BÁO: Hành động này sẽ xóa vĩnh viễn lớp học cùng toàn bộ bài tập, tin nhắn và tài liệu. Bạn có chắc chắn?")) return;
    try {
      const res = await fetch(`/api/classes/${classId}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      if (!res.ok) throw new Error("Lỗi xóa lớp học");
      toast({ title: "Thành công", description: "Đã xóa lớp học" });
      window.location.href = "/classes";
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchedule.trim()) return;
    setIsSubmittingSchedule(true);
    try {
      const res = await fetch(`/api/classes/${classId}/schedule-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          newSchedule: newSchedule.trim(),
          reason: scheduleReason.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Lỗi gửi yêu cầu");
      }
      toast({
        title: "Đã gửi yêu cầu đổi lịch 🎉",
        description: "Yêu cầu đã được chuyển tới Quản trị viên để xét duyệt.",
      });
      setIsScheduleOpen(false);
      setNewSchedule("");
      setScheduleReason("");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Lỗi", description: err.message });
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  if (isLoading) return <Layout title="Đang tải..."><div /></Layout>;
  if (!cls) return <Layout title="Không tìm thấy lớp học"><div /></Layout>;

  return (
    <Layout 
      title={cls.name} 
      subtitle={`${cls.subject?.name} • GV: ${cls.teacher?.fullName}`}
      extra={isTeacher && cls.status === "completed" && (
        <button 
          onClick={handleDeleteClass}
          className="text-red-500 hover:text-white hover:bg-red-500 p-2 rounded-lg transition-all border border-red-100 hover:border-red-500 flex items-center gap-2 font-bold text-xs"
        >
          <Trash2 className="w-4 h-4" /> Xóa lớp học
        </button>
      )}
    >
      <div className="absolute inset-0 flex flex-col">
        {/* Status Banner */}
        {(cls.status as any) === "completion_requested" && (
          <div className="bg-orange-50 border-b border-orange-100 p-4 px-8 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-orange-800">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-medium">
                {(cls as any).completionRequestedById === user?.id 
                  ? "Bạn đã gửi yêu cầu hoàn thành khóa học. Đang chờ đối phương xác nhận." 
                  : "Đối phương đã gửi yêu cầu hoàn thành khóa học. Bạn có đồng ý?"}
              </span>
            </div>
            {(cls as any).completionRequestedById !== user?.id && (
              <button 
                onClick={() => handleUpdateStatus("completed")}
                className="bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-sm transition-colors"
              >
                Xác nhận Hoàn thành
              </button>
            )}
          </div>
        )}
        
        {(cls.status as any) === "completed" && (
          <div className="bg-green-50 border-b border-green-100 p-4 px-8 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-green-800">
              <CheckCircle2 className="w-5 h-5" />
              <span className="font-bold">Khóa học này đã hoàn thành!</span>
            </div>
            
            {hasReviewed ? (
              <span className="text-sm font-bold text-green-700 bg-green-100 px-3 py-1.5 rounded-lg flex items-center gap-2">
                <Star className="w-4 h-4 fill-current" /> Đã đánh giá
              </span>
            ) : (
              <Dialog open={isReviewOpen} onOpenChange={setIsReviewOpen}>
                <DialogTrigger asChild>
                  <button className="bg-yellow-400 hover:bg-yellow-500 text-yellow-900 px-4 py-2 rounded-lg font-bold text-sm shadow-sm transition-colors flex items-center gap-2">
                    <Star className="w-4 h-4 fill-current" /> Viết đánh giá
                  </button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Đánh giá khóa học</DialogTitle></DialogHeader>
                  <form onSubmit={handleSubmitReview} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Đánh giá (Số sao)</label>
                      <div className="flex gap-2">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${rating >= star ? 'bg-yellow-400 text-white' : 'bg-gray-100 text-gray-400'}`}
                          >
                            <Star className="w-5 h-5 fill-current" />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Nhận xét của bạn</label>
                      <textarea 
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        className="w-full p-3 border rounded-xl h-24 bg-gray-50 focus:ring-2 focus:ring-primary outline-none" 
                        placeholder="Chia sẻ trải nghiệm của bạn..."
                        required 
                      />
                    </div>
                    <button type="submit" className="w-full bg-primary hover:bg-[#5b4eb8] text-white py-3 rounded-xl font-bold transition-colors">
                      Gửi đánh giá
                    </button>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        )}

        {/* Tabs */}
        <div className="bg-white border-b border-gray-100 px-8 flex items-center justify-between shrink-0">
          <div className="flex gap-8">
            <button 
              onClick={() => setTab("overview")}
              className={`py-4 font-bold border-b-2 transition-colors ${tab === "overview" ? "border-primary text-primary" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Tổng quan
            </button>
            <button 
              onClick={() => setTab("assignments")}
              className={`py-4 font-bold border-b-2 transition-colors ${tab === "assignments" ? "border-primary text-primary" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Bài tập
            </button>
            <button 
              onClick={() => setTab("documents")}
              className={`py-4 font-bold border-b-2 transition-colors ${tab === "documents" ? "border-primary text-primary" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Tài liệu
            </button>
            <button 
              onClick={() => setTab("attendance")}
              className={`py-4 font-bold border-b-2 transition-colors ${tab === "attendance" ? "border-primary text-primary" : "border-transparent text-gray-500 hover:text-gray-800"}`}
            >
              Điểm danh
            </button>
          </div>
          {cls.status === "upcoming" && (
            <button 
              onClick={() => handleUpdateStatus("completion_requested")}
              className="text-sm font-bold text-gray-500 hover:text-orange-600 transition-colors border border-gray-200 hover:border-orange-200 px-4 py-2 rounded-lg"
            >
              Yêu cầu hoàn thành khóa học
            </button>
          )}
        </div>

        <div className="flex-1 p-8 overflow-y-auto">
          {tab === "assignments" && <AssignmentTab classId={classId} isTeacher={isTeacher} user={user} />}
          {tab === "documents" && <DocumentTab classId={classId} isTeacher={isTeacher} />}
          {tab === "attendance" && <AttendanceTab classId={classId} isTeacher={isTeacher} students={cls?.students || []} />}

          {tab === "overview" && (
            <div className="max-w-4xl mx-auto space-y-8 mt-6 pb-20">
              {/* Meeting Link Section */}
              <div className="bg-gradient-to-r from-primary/10 to-blue-50 p-8 rounded-3xl border border-primary/20 flex flex-col md:flex-row items-center gap-8 shadow-sm">
                <div className="w-20 h-20 bg-white text-primary rounded-2xl flex items-center justify-center shadow-sm">
                  <Video className="w-10 h-10" />
                </div>
                <div className="flex-1 text-center md:text-left">
                  <h3 className="font-bold text-2xl text-gray-800 mb-2">Phòng học trực tuyến</h3>
                  <p className="text-gray-500 text-sm mb-4">Kết nối qua video để bắt đầu buổi học.</p>
                  {cls.meetingRoomId ? (
                    <a href={cls.meetingRoomId.startsWith('http') ? cls.meetingRoomId : `https://${cls.meetingRoomId}`} target="_blank" rel="noreferrer">
                      <button className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:bg-[#5b4eb8] transition-all shadow-lg shadow-primary/20 flex items-center gap-2 mx-auto md:mx-0">
                        <Video className="w-5 h-5" /> Tham gia lớp ngay
                      </button>
                    </a>
                  ) : (
                    <p className="text-orange-600 font-medium italic">Giáo viên chưa thiết lập link phòng học.</p>
                  )}
                </div>
              </div>

              {/* Class Schedule Section */}
              <div className="bg-white p-6 rounded-3xl border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center shadow-sm">
                    <Calendar className="w-7 h-7" />
                  </div>
                  <div>
                    <h4 className="font-bold text-lg text-gray-800">Lịch học của lớp</h4>
                    <p className="text-gray-600 font-medium">{cls.schedule || "Chưa xếp lịch học"}</p>
                  </div>
                </div>

                {isTeacher && (
                  <Dialog open={isScheduleOpen} onOpenChange={setIsScheduleOpen}>
                    <DialogTrigger asChild>
                      <button
                        onClick={() => setNewSchedule(cls.schedule || "")}
                        className="bg-purple-50 hover:bg-purple-100 text-purple-700 px-5 py-2.5 rounded-xl font-bold text-sm transition-colors flex items-center gap-2 border border-purple-200 shadow-sm"
                      >
                        <Calendar className="w-4 h-4" /> Đăng ký đổi lịch
                      </button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Đăng ký đổi lịch học</DialogTitle>
                      </DialogHeader>
                      <form onSubmit={handleScheduleSubmit} className="space-y-4 mt-2">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Lịch học hiện tại của lớp
                          </label>
                          <input
                            type="text"
                            disabled
                            value={cls.schedule || "Chưa xếp lịch"}
                            className="w-full p-3 border rounded-xl bg-gray-100 text-gray-600 text-sm font-medium"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Lịch học mới đề xuất (*)
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="VD: Sáng thứ 4 (7:00 - 9:00); sáng thứ 6 (7:00 - 9:00)"
                            value={newSchedule}
                            onChange={(e) => setNewSchedule(e.target.value)}
                            className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">
                            Lý do xin đổi lịch (gửi Quản trị viên)
                          </label>
                          <textarea
                            rows={3}
                            placeholder="VD: Trùng lịch thi trường của học sinh, điều chỉnh giờ học thuận tiện..."
                            value={scheduleReason}
                            onChange={(e) => setScheduleReason(e.target.value)}
                            className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none text-sm resize-none"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={isSubmittingSchedule}
                          className="w-full bg-primary hover:bg-[#5b4eb8] text-white py-3 rounded-xl font-bold transition-colors shadow-sm disabled:opacity-50"
                        >
                          {isSubmittingSchedule ? "Đang gửi..." : "Gửi yêu cầu đổi lịch tới Admin"}
                        </button>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>

            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
