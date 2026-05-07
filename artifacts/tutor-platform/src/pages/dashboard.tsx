import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { 
  useGetDashboardStats, 
  useGetUpcomingClasses, 
  useGetRecentActivity 
} from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Users, MessageSquare, FileText, Activity, GraduationCap, ChevronRight, UserPlus, X, Check, XCircle, Clock, Calendar, Star, Award, BadgeCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Link } from "wouter";
import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const apiCall = async (url: string) => {
  const res = await fetch(url, {
    headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
  });
  if (!res.ok) throw new Error("Fetch failed");
  return res.json();
};

const formatVNTime = (timestamp: any) => {
  if (!timestamp) return "";
  const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
  
  const options: Intl.DateTimeFormatOptions = {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  };
  const timeFormatter = new Intl.DateTimeFormat('vi-VN', options);
  const timePart = timeFormatter.format(date);

  const now = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const msgDate = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
  
  if (now === msgDate) {
    return timePart;
  }
  
  const datePart = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
  
  return `${timePart} - ${datePart}`;
};

export default function Dashboard() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isLinking, setIsLinking] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [childIdentifier, setChildIdentifier] = useState("");

  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: classes, isLoading: classesLoading } = useGetUpcomingClasses();
  const { data: activities, isLoading: activitiesLoading } = useGetRecentActivity();

  // For Parents: Get linked children
  const { data: children, isLoading: childrenLoading } = useQuery({
    queryKey: ["/api/users/children"],
    queryFn: () => apiCall("/api/users/children"),
    enabled: !!user && user.role === "parent"
  });

  // For Students/Tutors: Get pending connection requests
  const { data: connRequests, isLoading: connRequestsLoading } = useQuery({
    queryKey: ["/api/users/connection-requests"],
    queryFn: () => apiCall("/api/users/connection-requests"),
    enabled: !!user && (user.role === "student" || user.role === "tutor")
  });

  const handleLinkChild = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLinking(true);
    try {
      const res = await fetch("/api/users/link-child", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`
        },
        body: JSON.stringify({ identifier: childIdentifier })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể gửi yêu cầu");

      toast({ title: "Đã gửi yêu cầu", description: data.message });
      setIsLinkModalOpen(false);
      setChildIdentifier("");
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi kết nối", description: error.message });
    } finally {
      setIsLinking(false);
    }
  };

  const handleActionRequest = async (requestId: number, action: "accept" | "decline") => {
    try {
      const res = await fetch(`/api/users/connection-requests/${requestId}/${action}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Thao tác thất bại");

      toast({ title: "Thành công", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["/api/users/connection-requests"] });
      if (action === "accept") {
        window.location.reload();
      }
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi", description: error.message });
    }
  };

  return (
    <Layout title="Tổng quan" subtitle="Hệ thống quản lý học tập trực tuyến">
      <div className="absolute inset-0 p-8 overflow-y-auto bg-gray-50/30">
        <div className="max-w-7xl mx-auto space-y-8 pb-12">
          
          {/* Connection Requests for Students/Tutors */}
          {user && (user.role === "student" || user.role === "tutor") && connRequests && connRequests.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 p-6 rounded-[32px] animate-in fade-in slide-in-from-top-4 duration-500">
              <h3 className="font-black text-amber-800 mb-4 flex items-center gap-2">
                <Users className="w-5 h-5" /> Yêu cầu kết nối phụ huynh
              </h3>
              <div className="space-y-3">
                {connRequests.map((req: any) => (
                  <div key={req.id} className="bg-white p-4 rounded-2xl flex items-center justify-between shadow-sm border border-amber-100">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center font-black">
                        {req.parent?.fullName?.charAt(0)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-800">Phụ huynh {req.parent?.fullName}</p>
                        <p className="text-xs text-gray-500">Muốn kết nối với tài khoản của bạn</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleActionRequest(req.id, "accept")}
                        className="px-4 py-2 bg-amber-500 text-white text-xs font-bold rounded-lg hover:bg-amber-600 transition-colors shadow-lg shadow-amber-200 flex items-center gap-2"
                      >
                        <Check className="w-4 h-4" /> Chấp nhận
                      </button>
                      <button 
                        onClick={() => handleActionRequest(req.id, "decline")}
                        className="px-4 py-2 bg-gray-100 text-gray-500 text-xs font-bold rounded-lg hover:bg-gray-200 transition-colors"
                      >
                        <X className="w-4 h-4" /> Từ chối
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <StatCard 
              icon={BookOpen} 
              title="Tổng số lớp" 
              value={stats?.totalClasses || 0} 
              color="bg-blue-100 text-blue-600" 
              hoverColor="group-hover:bg-blue-600 group-hover:text-white"
              isLoading={statsLoading}
            />
            <StatCard 
              icon={Users} 
              title="Kết nối đang chờ" 
              value={stats?.activeMatches || 0} 
              color="bg-orange-100 text-orange-600" 
              hoverColor="group-hover:bg-orange-600 group-hover:text-white"
              isLoading={statsLoading}
            />
            <StatCard 
              icon={MessageSquare} 
              title="Tin nhắn mới" 
              value={stats?.totalMessages || 0} 
              color="bg-green-100 text-green-600" 
              hoverColor="group-hover:bg-green-600 group-hover:text-white"
              isLoading={statsLoading}
            />
            <StatCard 
              icon={FileText} 
              title="Tài liệu" 
              value={stats?.totalDocuments || 0} 
              color="bg-purple-100 text-purple-600" 
              hoverColor="group-hover:bg-purple-600 group-hover:text-white"
              isLoading={statsLoading}
            />
          </div>

          {/* Parent Section: Child Monitoring */}
          {user && (user.role as any) === "parent" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-2xl text-gray-800 flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 rounded-2xl flex items-center justify-center">
                    <GraduationCap className="text-primary w-6 h-6" />
                  </div>
                  Theo dõi tiến độ của con
                </h3>
                <button 
                  onClick={() => setIsLinkModalOpen(true)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-primary text-white rounded-xl font-bold text-sm hover:shadow-lg hover:shadow-primary/20 transition-all active:scale-95"
                >
                  <UserPlus className="w-4 h-4" /> Kết nối thêm con
                </button>
              </div>

              {childrenLoading ? (
                <div className="grid grid-cols-1 gap-8">
                  <div className="h-[400px] bg-white rounded-[32px] animate-pulse" />
                </div>
              ) : children?.length ? (
                <div className="grid grid-cols-1 gap-8">
                  {children.map((child: any) => (
                    <ChildEnhancedProgressCard key={child.id} child={child} />
                  ))}
                </div>
              ) : (
                <div className="max-w-2xl mx-auto py-16 px-6 text-center bg-white rounded-[40px] border border-gray-100 shadow-xl">
                  <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                    <Users className="w-12 h-12 text-gray-300" />
                  </div>
                  <h4 className="text-xl font-black text-gray-800 mb-3">Bắt đầu theo dõi học tập của con</h4>
                  <p className="text-gray-500 mb-10 max-w-sm mx-auto text-sm font-medium leading-relaxed">
                    Kết nối tài khoản của con để nhận báo cáo tiến độ, xem biểu đồ hoàn thành và nhận cảnh báo deadline bài tập.
                  </p>
                  <button 
                    onClick={() => setIsLinkModalOpen(true)}
                    className="px-12 py-5 bg-primary text-white rounded-[24px] font-black uppercase tracking-widest text-sm hover:bg-[#5b4eb8] transition-all shadow-2xl shadow-primary/30 active:scale-95"
                  >
                    Kết nối với con ngay
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Upcoming Classes */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-xl text-gray-800">Lớp học sắp tới</h3>
                <Link href="/classes">
                  <button className="text-sm font-bold text-primary hover:bg-primary/5 px-4 py-2 rounded-xl transition-all">Xem tất cả</button>
                </Link>
              </div>
              
              {classesLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-[24px] h-40 animate-pulse" />)}
                </div>
              ) : classes?.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {classes.map(cls => (
                    <Link key={cls.id} href={`/classes/${cls.id}`}>
                      <div className="bg-white p-6 rounded-[28px] shadow-sm border border-gray-100 hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer group">
                        <div className="flex justify-between items-start mb-6">
                          <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center text-xl group-hover:bg-blue-600 group-hover:text-white transition-all duration-300">
                            <BookOpen />
                          </div>
                          <span className="px-3 py-1.5 bg-green-50 text-green-600 text-[10px] font-black uppercase tracking-widest rounded-full">
                            Sắp diễn ra
                          </span>
                        </div>
                        <h4 className="font-black text-gray-800 text-lg mb-1 leading-tight group-hover:text-primary transition-colors">{cls.name}</h4>
                        <p className="text-sm text-gray-500 mb-4 font-medium">GV: {cls.teacher?.fullName}</p>
                        <div className="flex items-center gap-3 text-xs font-bold text-gray-600 bg-gray-50/80 p-3 rounded-2xl border border-gray-100">
                          <div className="w-2 h-2 rounded-full bg-primary animate-pulse shadow-[0_0_8px_rgba(108,93,211,0.6)]"></div>
                          {cls.startTime ? formatVNTime(cls.startTime) : "Chưa có lịch"}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-[32px] p-12 text-center border border-gray-100 shadow-sm">
                  <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6 text-gray-300">
                    <BookOpen className="w-10 h-10" />
                  </div>
                  <h4 className="text-gray-800 font-bold text-lg mb-2">Không có lớp học sắp tới</h4>
                  <p className="text-sm text-gray-500">Bạn hiện không có lớp học nào trong lịch trình.</p>
                </div>
              )}
            </div>

            {/* Activity Feed */}
            <div className="space-y-6">
              <h3 className="font-black text-xl text-gray-800">Hoạt động gần đây</h3>
              <div className="bg-white rounded-[32px] shadow-sm border border-gray-100 p-8">
                {activitiesLoading ? (
                  <div className="space-y-6">
                    {[1,2,3].map(i => <div key={i} className="h-16 bg-gray-50 animate-pulse rounded-2xl" />)}
                  </div>
                ) : activities?.length ? (
                  <div className="space-y-8 relative before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gray-100">
                    {activities.map(activity => (
                      <div key={activity.id} className="flex gap-5 relative z-10">
                        <div className="w-10 h-10 rounded-full bg-white border-2 border-gray-100 flex items-center justify-center shrink-0 text-primary shadow-sm">
                          <Activity className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-sm text-gray-800 font-black leading-tight mb-1">{activity.title}</p>
                          {activity.description && <p className="text-xs text-gray-500 font-medium mb-2 leading-relaxed">{activity.description}</p>}
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
                            {formatVNTime(activity.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10">
                    <p className="text-gray-400 text-sm font-medium italic">Chưa có hoạt động nào gần đây.</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Link Child Modal */}
      <Dialog open={isLinkModalOpen} onOpenChange={setIsLinkModalOpen}>
        <DialogContent className="rounded-[32px] border-0 shadow-2xl p-8 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black text-gray-800 flex items-center gap-3">
              <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
                <UserPlus className="text-primary w-6 h-6" />
              </div>
              Kết nối với con
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleLinkChild} className="space-y-6 mt-4">
            <div className="space-y-3">
              <label className="text-[11px] font-black text-gray-400 uppercase tracking-[0.2em] ml-1">Thông tin học viên</label>
              <input 
                value={childIdentifier}
                onChange={(e) => setChildIdentifier(e.target.value)}
                className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl outline-none focus:border-primary focus:bg-white transition-all font-bold text-gray-700 shadow-inner"
                placeholder="Nhập tên đăng nhập hoặc email của con..."
                required
              />
              <p className="text-[11px] text-gray-400 leading-relaxed ml-1">
                Lưu ý: Hệ thống sẽ gửi một yêu cầu kết nối tới tài khoản của con. Bạn sẽ chính thức được liên kết khi con nhấn **Chấp nhận**.
              </p>
            </div>
            <div className="flex gap-4 pt-2">
              <button 
                type="button" 
                onClick={() => setIsLinkModalOpen(false)}
                className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-gray-200 transition-all"
              >
                Hủy
              </button>
              <button 
                type="submit" 
                disabled={isLinking}
                className="flex-1 py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/30 hover:bg-[#5b4eb8] transition-all disabled:opacity-50"
              >
                {isLinking ? "Đang gửi..." : "Gửi yêu cầu"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}

function ChildEnhancedProgressCard({ child }: { child: any }) {
  const [selectedTutor, setSelectedTutor] = useState<any>(null);
  
  const { data } = useQuery({
    queryKey: ["/api/users", child.id, "progress"],
    queryFn: () => apiCall(`/api/users/${child.id}/progress`),
    refetchInterval: 30000 // Refetch every 30s
  });

  const progress = data?.progress || 0;
  const attendance = data?.attendance || { attended: 0, total: 0, percentage: 0 };
  const alerts = data?.alerts || [];
  const teachers = data?.teachers || [];

  return (
    <div className="bg-white rounded-[40px] shadow-xl border border-gray-100 overflow-hidden flex flex-col lg:flex-row min-h-[450px]">
      {/* Left: Quick Profile & Progress Chart */}
      <div className="lg:w-1/3 p-10 bg-gray-50/50 border-r border-gray-100 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-5 mb-8">
            <div className="relative">
              <img src={child.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${child.username}`} className="w-20 h-20 rounded-3xl border-4 border-white shadow-lg object-cover" alt="" />
              <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 border-4 border-white rounded-full"></div>
            </div>
            <div>
              <h4 className="font-black text-2xl text-gray-800 leading-tight mb-1">{child.fullName}</h4>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black text-primary bg-primary/10 px-3 py-1 rounded-full uppercase tracking-wider">{child.role === 'tutor' ? 'Sinh viên' : 'Học sinh'}</span>
                <span className="text-[11px] font-black text-gray-500">Khối: {child.grade || "Chưa cập nhật"}</span>
              </div>
            </div>
          </div>

          <div className="space-y-8">
            {/* Circular Progress (Simplified) */}
            <div className="space-y-4">
              <div className="flex justify-between items-end">
                <span className="text-sm font-black text-gray-500 uppercase tracking-widest">Tiến độ bài tập</span>
                <span className="text-3xl font-black text-primary">{progress}%</span>
              </div>
              <div className="h-4 w-full bg-gray-200 rounded-full overflow-hidden p-1 shadow-inner">
                <div className="h-full bg-primary rounded-full transition-all duration-1000 shadow-lg shadow-primary/30" style={{ width: `${progress}%` }}></div>
              </div>
              <p className="text-xs text-gray-400 font-medium italic text-right">Đã hoàn thành {data?.completedAssignments || 0}/{data?.totalAssignments || 0} bài tập</p>
            </div>

            {/* Attendance Stat */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm group hover:border-primary/30 transition-all">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-green-100 text-green-600 rounded-2xl flex items-center justify-center">
                  <Calendar className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Tỉ lệ chuyên cần</p>
                  <p className="text-xl font-black text-gray-800">{attendance.percentage}%</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Deadline Alerts & Tutors */}
      <div className="flex-1 p-10 space-y-10">
        {/* Deadline Alerts Section */}
        <div>
          <h5 className="font-black text-gray-800 text-sm uppercase tracking-widest mb-6 flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-500" /> Cảnh báo Deadline (24h)
          </h5>
          {alerts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {alerts.map((alert: any) => (
                <div key={alert.id} className="bg-orange-50/50 border border-orange-100 p-5 rounded-3xl flex items-start gap-4">
                  <div className="p-2 bg-white rounded-xl shadow-sm text-orange-500">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-gray-800 leading-tight mb-1">{alert.title}</p>
                    <p className="text-xs text-gray-500 font-bold">{alert.className}</p>
                    <p className="text-[10px] text-orange-600 font-black mt-2 uppercase tracking-wider">Hết hạn lúc: {formatVNTime(alert.dueDate)}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-gray-50 border border-gray-100 p-8 rounded-[32px] text-center border-dashed">
              <CheckCircle2 className="w-10 h-10 text-green-400 mx-auto mb-3" />
              <p className="text-sm text-gray-400 font-bold">Hiện không có bài tập nào sắp đến hạn!</p>
            </div>
          )}
        </div>

        {/* Tutors Section */}
        <div>
          <h5 className="font-black text-gray-800 text-sm uppercase tracking-widest mb-6 flex items-center gap-2">
            <Award className="w-4 h-4 text-blue-500" /> Gia sư đang dạy con
          </h5>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {teachers.map((tutor: any) => (
              <div 
                key={tutor.id} 
                onClick={() => setSelectedTutor(tutor)}
                className="bg-white border border-gray-100 p-5 rounded-3xl flex items-center gap-4 hover:shadow-lg hover:-translate-y-1 transition-all cursor-pointer group"
              >
                <img src={tutor.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${tutor.fullName}`} className="w-12 h-12 rounded-xl object-cover" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-gray-800 truncate leading-tight group-hover:text-primary transition-colors">{tutor.fullName}</p>
                  <p className="text-[10px] text-gray-500 font-bold truncate">{tutor.specialization || "Giáo viên"}</p>
                </div>
                <div className="flex items-center gap-1 bg-amber-50 text-amber-600 px-2 py-1 rounded-lg">
                  <Star className="w-3 h-3 fill-amber-600" />
                  <span className="text-[10px] font-black">{tutor.rating?.toFixed(1) || "5.0"}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tutor Profile Modal */}
      <Dialog open={!!selectedTutor} onOpenChange={() => setSelectedTutor(null)}>
        <DialogContent className="rounded-[40px] border-0 shadow-2xl p-0 max-w-lg overflow-hidden">
          <DialogTitle className="sr-only">Hồ sơ gia sư: {selectedTutor?.fullName}</DialogTitle>
          <DialogDescription className="sr-only">Thông tin chi tiết về giáo viên đang giảng dạy con của bạn.</DialogDescription>
          <div className="bg-primary h-32 relative">
            <div className="absolute -bottom-12 left-10">
              <img src={selectedTutor?.avatarUrl} className="w-24 h-24 rounded-[32px] border-4 border-white shadow-xl object-cover" alt="" />
            </div>
          </div>
          <div className="p-10 pt-16 space-y-6">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h3 className="text-2xl font-black text-gray-800">{selectedTutor?.fullName}</h3>
                <BadgeCheck className="text-blue-500 w-6 h-6 fill-blue-50" />
              </div>
              <p className="text-sm font-bold text-primary flex items-center gap-2">
                <GraduationCap className="w-4 h-4" /> {selectedTutor?.specialization || "Giáo viên chuyên nghiệp"}
              </p>
            </div>

            <div className="flex gap-4">
              <div className="flex-1 bg-gray-50 p-4 rounded-2xl text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Đánh giá</p>
                <div className="flex items-center justify-center gap-1 text-amber-500 font-black">
                  <Star className="w-4 h-4 fill-amber-500" /> {selectedTutor?.rating?.toFixed(1) || "5.0"}
                </div>
              </div>
              <div className="bg-gray-50 p-4 rounded-2xl flex-1 text-center">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Kinh nghiệm</p>
                <p className="text-sm font-black text-gray-800">{selectedTutor?.experience || "Chưa cập nhật"}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h5 className="text-xs font-black text-gray-400 uppercase tracking-[0.15em]">Giới thiệu bản thân</h5>
              <p className="text-sm text-gray-600 leading-relaxed font-medium">
                {selectedTutor?.bio || "Chưa có thông tin giới thiệu."}
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ icon: Icon, title, value, color, hoverColor, isLoading }: any) {
  return (
    <div className="bg-white p-7 rounded-[28px] shadow-sm border border-gray-100 group transition-all hover:shadow-xl hover:-translate-y-1 overflow-hidden relative">
      <div className="absolute top-0 left-0 w-full h-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: 'linear-gradient(90deg, #6C5DD3, #8E82E2)' }}></div>
      <div className="flex justify-between items-center relative z-10">
        <div>
          <p className="text-[11px] font-black text-gray-400 uppercase tracking-[0.15em] mb-3">{title}</p>
          {isLoading ? (
            <div className="h-10 w-20 bg-gray-50 animate-pulse rounded-xl" />
          ) : (
            <h3 className="text-4xl font-black text-gray-800 tracking-tight">{value}</h3>
          )}
        </div>
        <div className={`w-16 h-16 ${color} rounded-[24px] flex items-center justify-center text-2xl ${hoverColor} transition-all duration-500 shadow-sm group-hover:scale-110 group-hover:rotate-6`}>
          <Icon className="w-8 h-8" />
        </div>
      </div>
    </div>
  );
}
