import { Layout } from "@/components/layout";
import { useListUsers, useListSubjects, useCreateSubject, getListSubjectsQueryKey, getListUsersQueryKey } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, UserCircle, Book, Trash2, KeyRound, GraduationCap, Users, BookOpen, BarChart3, Lock, Unlock, AlertTriangle, CheckCircle2, Calendar, XCircle, Heart, Star } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { UserProfileModal } from "@/components/UserProfileModal";
import { useQuery } from "@tanstack/react-query";

type UserTab = "student" | "tutor" | "teacher" | "parent";

interface AdminStats {
  users: { total: number; students: number; tutors: number; teachers: number; parents: number; online: number };
  posts: { total: number; active: number; teach: number; learn: number };
  matches: { total: number; pending: number; accepted: number };
  classes: { total: number };
}

function useAdminStats() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const fetchStats = async () => {
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch("/api/admin/stats", { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setStats(await res.json());
    } catch { }
  };
  useEffect(() => { fetchStats(); }, []);
  return { stats, refetch: fetchStats };
}

export default function Admin() {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<UserTab>("student");
  const { data: users, isLoading: usersLoading } = useListUsers({ search, role: tab, excludeAdmin: "true" } as any);
  const { data: subjects } = useListSubjects();
  const { stats, refetch: refetchStats } = useAdminStats();

  const createSubject = useCreateSubject();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isSubjOpen, setIsSubjOpen] = useState(false);

  const [resetId, setResetId] = useState<number | null>(null);
  const [newPw, setNewPw] = useState("");

  const handleCreateSubject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      await createSubject.mutateAsync({ data: { name: fd.get("name") as string, description: fd.get("description") as string } });
      toast({ title: "Thành công", description: "Đã thêm môn học" });
      setIsSubjOpen(false);
      queryClient.invalidateQueries({ queryKey: getListSubjectsQueryKey() });
    } catch { toast({ variant: "destructive", title: "Lỗi", description: "Không thể thêm môn học" }); }
  };

  const apiCall = async (url: string, method: string, body?: any) => {
    const token = sessionStorage.getItem("token");
    const res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: body ? JSON.stringify(body) : undefined
    });
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || "Thao tác thất bại");
    }
    return res.json().catch(() => ({}));
  };



  const handleDelete = async (id: number, name: string) => {
    if (!confirm(`Bạn có chắc chắn muốn xóa tài khoản "${name}"?`)) return;
    try {
      await apiCall(`/api/admin/users/${id}`, "DELETE");
      toast({ title: "Đã xóa", description: `Tài khoản "${name}" đã bị xóa` });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
      refetchStats();
    } catch (err: any) { toast({ variant: "destructive", title: "Lỗi", description: err.message }); }
  };

  const handleToggleStatus = async (id: number, name: string, currentStatus: string) => {
    const newStatus = currentStatus === "locked" ? "active" : "locked";
    if (!confirm(`Bạn có chắc muốn ${newStatus === "locked" ? "khóa" : "mở khóa"} tài khoản "${name}"?`)) return;
    try {
      await apiCall(`/api/admin/users/${id}/status`, "PATCH", { status: newStatus });
      toast({ title: "Thành công", description: `Đã ${newStatus === "locked" ? "khóa" : "mở khóa"} tài khoản "${name}"` });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
    } catch (err: any) { toast({ variant: "destructive", title: "Lỗi", description: err.message }); }
  };



  const handleToggleVerify = async (id: number, name: string) => {
    try {
      const res = await apiCall(`/api/admin/users/${id}/verify`, "PATCH");
      toast({ title: "Thành công", description: res.message });
      queryClient.invalidateQueries({ queryKey: getListUsersQueryKey() });
    } catch (err: any) { toast({ variant: "destructive", title: "Lỗi", description: err.message }); }
  };

  const handleResetPw = async () => {
    if (!resetId || !newPw) return;
    try {
      await apiCall(`/api/admin/users/${resetId}/reset-password`, "PATCH", { newPassword: newPw });
      toast({ title: "Thành công", description: "Đã đặt lại mật khẩu" });
      setResetId(null); setNewPw("");
    } catch (err: any) { toast({ variant: "destructive", title: "Lỗi", description: err.message }); }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case "teacher": return "Giáo viên";
      case "tutor": return "Sinh viên";
      case "parent": return "Phụ huynh";
      default: return "Học sinh";
    }
  };
  const getRoleBadge = (role: string) => {
    switch (role) {
      case "teacher": return "bg-blue-100 text-blue-700";
      case "tutor": return "bg-amber-100 text-amber-700";
      case "parent": return "bg-purple-100 text-purple-700";
      default: return "bg-emerald-100 text-emerald-700";
    }
  };

  const allTabs: { key: UserTab; label: string; icon: any; count: number }[] = [
    { key: "student", label: "Học sinh", icon: GraduationCap, count: stats?.users.students || 0 },
    { key: "tutor", label: "Sinh viên", icon: Users, count: stats?.users.tutors || 0 },
    { key: "teacher", label: "Giáo viên", icon: BookOpen, count: stats?.users.teachers || 0 },
    { key: "parent", label: "Phụ huynh", icon: Heart, count: stats?.users.parents || 0 },
  ];
  // Only show tabs with users
  const tabs = allTabs.filter(t => t.count > 0);

  // Auto-select first visible tab if current has 0
  const activeTab = tabs.find(t => t.key === tab) ? tab : (tabs[0]?.key || "student");

  // Schedule requests (admin)
  const { data: scheduleRequests, refetch: refetchSchedule } = useQuery({
    queryKey: ["/api/admin/schedule-requests"],
    queryFn: async () => {
      const token = sessionStorage.getItem("token");
      const res = await fetch("/api/admin/schedule-requests", { headers: { Authorization: `Bearer ${token}` } });
      return res.ok ? res.json() : [];
    }
  });

  const handleScheduleAction = async (id: number, status: "approved" | "rejected") => {
    try {
      await apiCall(`/api/admin/schedule-requests/${id}`, "PATCH", { status });
      toast({ title: "Thành công", description: status === "approved" ? "Đã duyệt đổi lịch" : "Đã từ chối" });
      refetchSchedule();
    } catch (err: any) { toast({ variant: "destructive", title: "Lỗi", description: err.message }); }
  };

  return (
    <Layout title="Quản trị hệ thống" subtitle="Quản lý người dùng, môn học và nền tảng">
      <div className="absolute inset-0 p-8 overflow-y-auto">


        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[
            { label: "Tổng người dùng", value: stats?.users.total || 0, color: "bg-primary/10 text-primary", icon: Users },
            { label: "Bài đăng", value: stats?.posts.active || 0, color: "bg-green-100 text-green-600", icon: BookOpen },
            { label: "Kết nối thành công", value: stats?.matches.accepted || 0, color: "bg-blue-100 text-blue-600", icon: BarChart3 },
            { label: "Đang chờ duyệt", value: stats?.matches.pending || 0, color: "bg-orange-100 text-orange-600", icon: UserCircle },
          ].map((s, i) => (
            <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
              <div className="flex justify-between items-start">
                <div><p className="text-xs font-medium text-gray-500 mb-1">{s.label}</p><p className="text-2xl font-bold text-gray-800">{s.value}</p></div>
                <div className={`w-10 h-10 ${s.color} rounded-xl flex items-center justify-center`}><s.icon className="w-5 h-5" /></div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          {/* User Management */}
          <div className="xl:col-span-2 space-y-4">
            {/* 3 Role Tabs - only show roles with users */}
            <div className="flex gap-2 flex-wrap">
              {tabs.map(t => (
                <button key={t.key} onClick={() => { setTab(t.key); setSearch(""); }}
                  className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${activeTab === t.key ? "bg-primary text-white shadow-md" : "bg-white text-gray-600 hover:bg-gray-50 border border-gray-100"}`}>
                  <t.icon className="w-4 h-4" /> {t.label} <span className={`ml-1 px-1.5 py-0.5 text-[10px] rounded-full ${activeTab === t.key ? "bg-white/20" : "bg-gray-100"}`}>{t.count}</span>
                </button>
              ))}
            </div>

            {/* User Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col h-[520px]">
              <div className="p-4 border-b border-gray-100 flex justify-between gap-3 items-center bg-gray-50/50">
                <div className="relative flex-1 max-w-xs">
                  <input type="text" placeholder="Tìm kiếm..." value={search} onChange={e => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border rounded-xl text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary" />
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100 sticky top-0">
                    <tr>
                      <th className="p-3 text-xs font-bold text-gray-500">Người dùng</th>
                      <th className="p-3 text-xs font-bold text-gray-500">Username</th>
                      <th className="p-3 text-xs font-bold text-gray-500">Lớp/Khóa</th>
                      {(tab === "teacher" || tab === "tutor") && (
                        <th className="p-3 text-xs font-bold text-gray-500">Đánh giá</th>
                      )}
                      <th className="p-3 text-xs font-bold text-gray-500">Trạng thái</th>
                      <th className="p-3 text-xs font-bold text-gray-500 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading ? <tr><td colSpan={5} className="p-6 text-center text-gray-400">Đang tải...</td></tr>
                      : !users?.length ? <tr><td colSpan={5} className="p-8 text-center text-gray-400">Không có {getRoleLabel(tab).toLowerCase()} nào</td></tr>
                        : users.map(u => (
                          <tr key={u.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                            <td className="p-3">
                              <div className="flex items-center gap-3">
                                <UserProfileModal user={u}>
                                  <img src={u.avatarUrl || `https://ui-avatars.com/api/?name=${u.fullName}&background=random`} className="w-8 h-8 rounded-full border border-gray-100" alt="" title="Xem hồ sơ" />
                                </UserProfileModal>
                                <div><p className="font-bold text-sm text-gray-800">{u.fullName}</p><p className="text-xs text-gray-500">{u.email}</p></div>
                              </div>
                            </td>
                            <td className="p-3 text-sm text-gray-600 font-mono">{u.username}</td>
                            <td className="p-3 text-sm text-gray-600">{u.grade || "—"}</td>
                            {(tab === "teacher" || tab === "tutor") && (
                              <td className="p-3">
                                {(u as any).reviewCount > 0 ? (
                                  <div className="flex flex-col gap-1">
                                    <div className="flex items-center gap-1">
                                      <Star className={`w-4 h-4 ${(u as any).rating >= 4 ? 'text-yellow-400 fill-yellow-400' : 'text-gray-400 fill-gray-400'}`} />
                                      <span className={`font-bold text-sm ${(u as any).rating >= 4 ? 'text-yellow-600' : 'text-gray-600'}`}>
                                        {(u as any).rating}
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-gray-500">{(u as any).reviewCount} lượt</span>
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-400">Chưa có</span>
                                )}
                              </td>
                            )}
                            <td className="p-3">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${u.isOnline ? 'bg-green-500' : 'bg-gray-300'}`} /><span className="text-xs text-gray-600">{u.isOnline ? "Online" : "Offline"}</span></div>
                                {(u as any).status === "locked" && <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold self-start">Bị khóa</span>}
                              </div>
                            </td>
                            <td className="p-3 text-right">
                              <div className="flex gap-1 justify-end">
                                <button onClick={() => handleToggleStatus(u.id, u.fullName, (u as any).status || "active")} title={(u as any).status === "locked" ? "Mở khóa" : "Khóa tài khoản"} className={`p-1.5 rounded-lg transition-colors ${(u as any).status === "locked" ? "text-green-600 hover:bg-green-50" : "text-orange-500 hover:bg-orange-50"}`}>
                                  {(u as any).status === "locked" ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                                </button>
                                <button onClick={() => handleToggleVerify(u.id, u.fullName)} title={(u as any).isVerified ? "Thu hồi tích xanh" : "Cấp tích xanh"} className={`p-1.5 rounded-lg transition-colors ${(u as any).isVerified ? "text-blue-600 hover:bg-blue-50" : "text-gray-400 hover:bg-gray-50"}`}>
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                                <button onClick={() => { setResetId(u.id); setNewPw(""); }} title="Đặt lại mật khẩu" className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><KeyRound className="w-4 h-4" /></button>
                                <button onClick={() => handleDelete(u.id, u.fullName)} title="Xóa tài khoản" className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Subjects + Schedule Requests */}
          <div className="xl:col-span-1 space-y-6">
            {/* Schedule Change Requests */}
            {scheduleRequests?.filter((r: any) => r.status === "pending").length > 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex items-center gap-3 bg-orange-50/50">
                  <div className="w-10 h-10 bg-orange-100 text-orange-500 rounded-xl flex items-center justify-center"><Calendar className="w-5 h-5" /></div>
                  <div><h3 className="font-bold text-gray-800">Yêu cầu đổi lịch</h3><p className="text-xs text-gray-500">{scheduleRequests?.filter((r: any) => r.status === "pending").length} đang chờ</p></div>
                </div>
                <div className="p-4 space-y-3 max-h-[250px] overflow-y-auto">
                  {scheduleRequests?.filter((r: any) => r.status === "pending").map((r: any) => (
                    <div key={r.id} className="p-3 border border-gray-100 rounded-xl bg-gray-50">
                      <p className="font-bold text-sm text-gray-800">{r.className}</p>
                      <p className="text-xs text-gray-500">GV: {r.requesterName}</p>
                      <p className="text-xs text-gray-600 mt-1">Lịch mới: <span className="font-medium text-primary">{r.newSchedule}</span></p>
                      {r.reason && <p className="text-xs text-gray-400 mt-1">Lý do: {r.reason}</p>}
                      <div className="flex gap-2 mt-2">
                        <button onClick={() => handleScheduleAction(r.id, "approved")} className="flex-1 bg-green-500 text-white text-xs py-1.5 rounded-lg font-bold hover:bg-green-600 flex items-center justify-center gap-1"><CheckCircle2 className="w-3 h-3" /> Duyệt</button>
                        <button onClick={() => handleScheduleAction(r.id, "rejected")} className="flex-1 bg-red-500 text-white text-xs py-1.5 rounded-lg font-bold hover:bg-red-600 flex items-center justify-center gap-1"><XCircle className="w-3 h-3" /> Từ chối</button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden h-[600px] flex flex-col">
              <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 text-orange-500 rounded-xl flex items-center justify-center"><Book className="w-5 h-5" /></div>
                  <div><h3 className="font-bold text-gray-800">Môn học</h3><p className="text-xs text-gray-500">{subjects?.length || 0} môn</p></div>
                </div>
                <Dialog open={isSubjOpen} onOpenChange={setIsSubjOpen}>
                  <DialogTrigger asChild><button className="p-2 bg-primary text-white rounded-lg hover:bg-[#5b4eb8]"><Plus className="w-4 h-4" /></button></DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Thêm môn học mới</DialogTitle></DialogHeader>
                    <form onSubmit={handleCreateSubject} className="space-y-4">
                      <div><label className="block text-sm font-medium mb-1">Tên môn học</label><input name="name" className="w-full p-2 border rounded-lg" required /></div>
                      <div><label className="block text-sm font-medium mb-1">Mô tả</label><textarea name="description" className="w-full p-2 border rounded-lg" /></div>
                      <button type="submit" className="w-full bg-primary text-white py-2 rounded-lg font-bold">Thêm</button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {subjects?.map(s => (
                  <div key={s.id} className="p-4 border border-gray-100 rounded-xl bg-gray-50">
                    <h4 className="font-bold text-gray-800">{s.name}</h4>
                    {s.description && <p className="text-xs text-gray-500 mt-1">{s.description}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Reset Password Dialog */}
        <Dialog open={resetId !== null} onOpenChange={o => { if (!o) { setResetId(null); setNewPw(""); } }}>
          <DialogContent className="sm:max-w-[380px]">
            <DialogHeader><DialogTitle className="flex items-center gap-2"><KeyRound className="w-5 h-5 text-blue-600" /> Đặt lại mật khẩu</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div><label className="block text-sm font-medium mb-1">Mật khẩu mới</label>
                <input type="text" value={newPw} onChange={e => setNewPw(e.target.value)} placeholder="Nhập mật khẩu mới (≥ 6 ký tự)" className="w-full p-2.5 border rounded-xl text-sm outline-none focus:ring-1 focus:ring-primary" minLength={6} /></div>
              <button onClick={handleResetPw} disabled={newPw.length < 6} className="w-full bg-blue-600 text-white py-2.5 rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50">Xác nhận</button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </Layout>
  );
}
