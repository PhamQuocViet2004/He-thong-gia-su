import { useState, useEffect } from "react";
import { useListAssignments, useCreateAssignment, getListAssignmentsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { FileText, Plus, Clock, Link as LinkIcon, Paperclip, CheckCircle2, AlertCircle, MoreVertical, Send, User, ChevronRight, Activity, X } from "lucide-react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

interface AssignmentTabProps {
  classId: number;
  isTeacher: boolean;
  user: any;
}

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

export function AssignmentTab({ classId, isTeacher, user }: AssignmentTabProps) {
  const { data: assignments } = useListAssignments(classId, { enabled: !!classId } as any);
  const createAssignment = useCreateAssignment();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [submissionData, setSubmissionData] = useState<Record<number, any>>({});
  const [activeAssignmentId, setActiveAssignmentId] = useState<number | null>(null);
  
  // States for student submission
  const [selectedFile, setSelectedFile] = useState<{ name: string, data: string } | null>(null);
  const [enteredLink, setEnteredLink] = useState<string>("");

  // States for teacher assignment creation
  const [teacherFile, setTeacherFile] = useState<{ name: string, data: string } | null>(null);
  const [teacherLink, setTeacherLink] = useState<string>("");

  useEffect(() => {
    if (assignments && user) {
      assignments.forEach(a => {
        fetch(`/api/classes/${classId}/assignments/${a.id}/submissions`, {
          headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
        })
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            setSubmissionData(prev => ({ ...prev, [a.id]: isTeacher ? data : (data.length > 0 ? data[0] : null) }));
          }
        });
      });
    }
  }, [assignments, user, classId, isTeacher]);

  const handleSubmitWork = async (assignmentId: number, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/classes/${classId}/assignments/${assignmentId}/submissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`
        },
        body: JSON.stringify({
          fileUrl: selectedFile?.data || formData.get("fileUrl") || undefined,
          linkUrl: enteredLink || formData.get("linkUrl") || undefined,
          content: formData.get("content") || undefined,
        })
      });
      if (!res.ok) throw new Error("Lỗi nộp bài");
      toast({ title: "Thành công", description: "Đã nộp bài tập" });
      setSelectedFile(null);
      setEnteredLink("");
      window.location.reload();
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể nộp bài" });
    }
  };

  const handleUnsubmit = async (assignmentId: number, submissionId: number) => {
    if (!confirm("Hủy nộp bài? Nếu bạn hủy nộp, giáo viên sẽ không thấy bài của bạn cho đến khi bạn nộp lại.")) return;
    try {
      const res = await fetch(`/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      if (!res.ok) throw new Error();
      toast({ title: "Đã hủy nộp", description: "Bạn có thể chỉnh sửa và nộp lại bài." });
      setSubmissionData(prev => ({ ...prev, [assignmentId]: null }));
    } catch {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể hủy nộp" });
    }
  };

  const handleGradeSubmit = async (assignmentId: number, submissionId: number, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/classes/${classId}/assignments/${assignmentId}/submissions/${submissionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sessionStorage.getItem("token")}` },
        body: JSON.stringify({ grade: fd.get("grade"), feedback: fd.get("feedback"), status: "graded" })
      });
      if (!res.ok) throw new Error();
      toast({ title: "Đã chấm điểm", description: "Học sinh sẽ nhận được thông báo về điểm số." });
      window.location.reload();
    } catch {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể lưu điểm" });
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createAssignment.mutateAsync({
        id: classId,
        data: {
          classId,
          title: formData.get("title") as string,
          description: formData.get("description") as string,
          dueDate: formData.get("dueDate") as string,
          fileUrl: teacherFile?.data || formData.get("fileUrl") || undefined,
          linkUrl: teacherLink || formData.get("linkUrl") || undefined,
          maxPoints: parseInt(formData.get("maxPoints") as string || "100"),
          attachmentType: formData.get("attachmentType") as string,
        } as any
      });
      toast({ title: "Đã giao bài", description: "Bài tập mới đã được giao cho cả lớp." });
      setTeacherFile(null);
      setTeacherLink("");
      setIsAssignOpen(false);
      queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey(classId) });
    } catch {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể tạo bài tập" });
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-6">
      <div className="flex justify-between items-center mb-8">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Bài tập trên lớp</h2>
          <p className="text-gray-500 text-sm mt-1">Quản lý bài tập và tiến độ học tập của bạn</p>
        </div>
        {isTeacher && (
          <Dialog open={isAssignOpen} onOpenChange={setIsAssignOpen}>
            <DialogTrigger asChild>
              <button className="bg-primary text-white px-6 py-2.5 rounded-full font-bold shadow-lg shadow-primary/20 hover:bg-[#5b4eb8] transition-all flex items-center gap-2">
                <Plus className="w-5 h-5" /> Tạo bài tập
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader><DialogTitle>Giao bài tập mới</DialogTitle></DialogHeader>
              <form onSubmit={handleCreateAssignment} className="space-y-6 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Tiêu đề</label>
                    <input name="title" className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none transition-all" placeholder="VD: Bài tập về nhà tuần 1" required />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Hướng dẫn (Không bắt buộc)</label>
                    <textarea name="description" className="w-full p-3 border rounded-xl bg-gray-50 h-32 focus:ring-2 focus:ring-primary outline-none" placeholder="Viết hướng dẫn chi tiết cho học sinh..." />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Hạn nộp</label>
                    <input type="datetime-local" name="dueDate" className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none" required />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-1">Thang điểm</label>
                    <input type="number" name="maxPoints" defaultValue="100" className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none" />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Quyền hạn tệp đính kèm</label>
                    <select name="attachmentType" className="w-full p-3 border rounded-xl bg-gray-50 focus:ring-2 focus:ring-primary outline-none">
                      <option value="view">Học sinh chỉ có thể xem</option>
                      <option value="edit">Học sinh có thể chỉnh sửa tệp chung</option>
                      <option value="copy">Tạo bản sao cho mỗi học sinh</option>
                    </select>
                  </div>
                  
                  {/* Teacher Attachments */}
                  <div className="col-span-2 space-y-3">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Tài liệu đính kèm bài tập</label>
                    <div className="grid grid-cols-2 gap-4">
                      {teacherFile ? (
                        <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-100 rounded-xl">
                          <div className="flex items-center gap-2 text-blue-700 overflow-hidden">
                            <Paperclip className="w-4 h-4 shrink-0" />
                            <span className="text-sm font-bold truncate">{teacherFile.name}</span>
                          </div>
                          <button type="button" onClick={() => setTeacherFile(null)} className="text-blue-400 hover:text-blue-600">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div className="p-4 border-2 border-dashed border-gray-200 rounded-xl hover:border-primary hover:bg-primary/5 transition-all group relative cursor-pointer text-center">
                          <input 
                            type="file" 
                            className="absolute inset-0 opacity-0 cursor-pointer" 
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const reader = new FileReader();
                                reader.onloadend = () => setTeacherFile({ name: file.name, data: reader.result as string });
                                reader.readAsDataURL(file);
                              }
                            }} 
                          />
                          <div className="flex flex-col items-center gap-1.5 text-gray-400 group-hover:text-primary transition-colors">
                            <Plus className="w-5 h-5" />
                            <span className="text-xs font-bold uppercase tracking-wider">Tệp từ máy</span>
                          </div>
                        </div>
                      )}

                      {teacherLink ? (
                        <div className="flex items-center justify-between p-3 bg-green-50 border border-green-100 rounded-xl">
                          <div className="flex items-center gap-2 text-green-700 overflow-hidden">
                            <LinkIcon className="w-4 h-4 shrink-0" />
                            <span className="text-sm font-bold truncate">{teacherLink}</span>
                          </div>
                          <button type="button" onClick={() => setTeacherLink("")} className="text-green-400 hover:text-green-600">
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <div 
                          onClick={() => {
                            const l = prompt("Nhập đường dẫn tài liệu đính kèm (URL):");
                            if (l) setTeacherLink(l);
                          }}
                          className="p-4 border-2 border-dashed border-gray-200 rounded-xl hover:border-primary hover:bg-primary/5 transition-all group cursor-pointer text-center"
                        >
                          <div className="flex flex-col items-center gap-1.5 text-gray-400 group-hover:text-primary transition-colors">
                            <LinkIcon className="w-5 h-5" />
                            <span className="text-xs font-bold uppercase tracking-wider">Đường liên kết</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t">
                  <button type="button" onClick={() => setIsAssignOpen(false)} className="px-6 py-2.5 font-bold text-gray-500 hover:bg-gray-100 rounded-xl transition-all">Hủy</button>
                  <button type="submit" className="px-8 py-2.5 bg-primary text-white font-bold rounded-xl shadow-lg shadow-primary/20 hover:bg-[#5b4eb8] transition-all">Giao bài</button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="space-y-4">
        {assignments?.map(a => {
          const mySubmission = submissionData[a.id];
          const isLate = mySubmission?.isLate;
          const isGraded = mySubmission?.status === "graded";
          
          return (
            <div key={a.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden hover:shadow-md transition-all group">
              <div className="p-6 flex items-start gap-5">
                <div className="w-12 h-12 bg-primary/5 text-primary rounded-2xl flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-white transition-all">
                  <FileText className="w-6 h-6" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3">
                    <h4 className="font-bold text-gray-900 text-lg truncate cursor-pointer hover:text-primary transition-colors" onClick={() => setActiveAssignmentId(activeAssignmentId === a.id ? null : a.id)}>
                      {a.title}
                    </h4>
                    {isTeacher ? (
                      <span className="text-xs font-bold text-gray-400 bg-gray-50 px-2 py-1 rounded">
                        {a.submissions || 0} lượt nộp
                      </span>
                    ) : (
                      mySubmission ? (
                        <span className={`text-xs font-bold px-2 py-1 rounded flex items-center gap-1 ${isGraded ? 'bg-blue-50 text-blue-600' : 'bg-green-50 text-green-600'}`}>
                          {isGraded ? <CheckCircle2 className="w-3 h-3"/> : <Send className="w-3 h-3"/>}
                          {isGraded ? 'Đã chấm điểm' : 'Đã nộp'}
                          {isLate && <span className="ml-1 text-red-500">(Nộp muộn)</span>}
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-red-500 bg-red-50 px-2 py-1 rounded flex items-center gap-1">
                          <Clock className="w-3 h-3"/> Chưa nộp
                        </span>
                      )
                    )}
                  </div>
                  <p className="text-gray-500 text-sm mt-1 line-clamp-1">{a.description}</p>
                  
                  <div className="flex items-center gap-6 mt-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-gray-400">
                      <Clock className="w-4 h-4" />
                      Hạn nộp: {formatVNTime(a.dueDate)}
                    </div>
                    {(a as any).maxPoints && (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-gray-400">
                        <Activity className="w-4 h-4" />
                        {(a as any).maxPoints} điểm
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Dialog open={activeAssignmentId === a.id} onOpenChange={(open) => setActiveAssignmentId(open ? a.id : null)}>
                    <DialogTrigger asChild>
                      <button className="p-2 hover:bg-gray-50 rounded-full text-gray-400 transition-all">
                        <ChevronRight className="w-6 h-6" />
                      </button>
                    </DialogTrigger>
                    <DialogContent className="max-w-4xl max-h-[90vh] overflow-hidden flex flex-col p-0">
                      <div className="p-8 border-b border-gray-100 flex items-start justify-between bg-white shrink-0">
                        <div className="flex gap-4">
                          <div className="w-12 h-12 bg-primary/5 text-primary rounded-2xl flex items-center justify-center shrink-0">
                            <FileText className="w-6 h-6" />
                          </div>
                          <div>
                            <h2 className="text-2xl font-bold text-gray-900">{a.title}</h2>
                            <div className="flex items-center gap-4 mt-2 text-sm text-gray-500 font-medium">
                              <span>GV: {user?.fullName}</span>
                              <span>•</span>
                              <span>{(a as any).maxPoints || 100} điểm</span>
                              <span>•</span>
                              <span className="text-red-500 font-bold">Hạn nộp: {formatVNTime(a.dueDate)}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex-1 overflow-y-auto p-8 bg-gray-50/30 flex gap-8">
                        <div className="flex-1 space-y-6">
                          <div className="bg-white p-6 rounded-2xl border border-gray-100">
                            <h3 className="font-bold text-gray-900 mb-3">Hướng dẫn</h3>
                            <p className="text-gray-600 whitespace-pre-wrap leading-relaxed">{a.description || "Không có hướng dẫn chi tiết."}</p>
                          </div>
                          
                          {(a.fileUrl || (a as any).linkUrl) && (
                            <div className="bg-white p-6 rounded-2xl border border-gray-100">
                              <h3 className="font-bold text-gray-900 mb-3">Tài liệu đính kèm</h3>
                              <div className="grid grid-cols-2 gap-3">
                                {a.fileUrl && (
                                  <a href={a.fileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 border rounded-xl hover:border-primary hover:bg-primary/5 transition-all group">
                                    <div className="w-10 h-10 bg-blue-50 text-blue-500 rounded-lg flex items-center justify-center">
                                      <Paperclip className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-gray-800 truncate">Tài liệu hướng dẫn</p>
                                      <p className="text-xs text-gray-400 uppercase">File đính kèm</p>
                                    </div>
                                  </a>
                                )}
                                {(a as any).linkUrl && (
                                  <a href={(a as any).linkUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 border rounded-xl hover:border-primary hover:bg-primary/5 transition-all group">
                                    <div className="w-10 h-10 bg-green-50 text-green-500 rounded-lg flex items-center justify-center">
                                      <LinkIcon className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-gray-800 truncate">Liên kết tham khảo</p>
                                      <p className="text-xs text-gray-400 uppercase">Website</p>
                                    </div>
                                  </a>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Right Sidebar - Student Work or Teacher Stats */}
                        <div className="w-80 shrink-0">
                          {isTeacher ? (
                            <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6 sticky top-0">
                              <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <Activity className="w-5 h-5 text-primary" /> Tiến độ lớp học
                              </h3>
                              <div className="grid grid-cols-2 gap-4 text-center">
                                <div className="p-3 bg-green-50 rounded-xl">
                                  <p className="text-2xl font-bold text-green-600">{submissionData[a.id]?.length || 0}</p>
                                  <p className="text-xs font-bold text-green-700 uppercase">Đã nộp</p>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-xl">
                                  <p className="text-2xl font-bold text-gray-400">0</p>
                                  <p className="text-xs font-bold text-gray-500 uppercase">Chưa nộp</p>
                                </div>
                              </div>
                              <div className="space-y-3 pt-4 border-t">
                                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider">Danh sách bài nộp</h4>
                                {submissionData[a.id]?.map((sub: any) => (
                                  <Dialog key={sub.id}>
                                    <DialogTrigger asChild>
                                      <button className="w-full flex items-center gap-3 p-2 hover:bg-gray-50 rounded-xl transition-all group">
                                        <img src={sub.student?.avatarUrl || `https://ui-avatars.com/api/?name=${sub.student?.fullName}&background=random`} className="w-8 h-8 rounded-full border border-gray-100" alt="" />
                                        <div className="flex-1 text-left">
                                          <p className="text-sm font-bold text-gray-800">{sub.student?.fullName}</p>
                                          <p className="text-[10px] text-gray-400 uppercase">{sub.isLate ? "Nộp muộn" : "Đúng hạn"}</p>
                                        </div>
                                        {sub.grade && <span className="text-xs font-bold text-primary">{sub.grade}đ</span>}
                                      </button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-xl">
                                      <DialogHeader><DialogTitle>Chấm bài: {sub.student?.fullName}</DialogTitle></DialogHeader>
                                      <div className="space-y-6 py-4">
                                        <div className="p-4 bg-gray-50 rounded-xl space-y-4">
                                          <h4 className="font-bold text-sm text-gray-700">Tệp học sinh đính kèm:</h4>
                                          <div className="space-y-2">
                                            {sub.fileUrl && <a href={sub.fileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 bg-white border rounded-xl hover:border-primary transition-all"><Paperclip className="w-4 h-4 text-blue-500"/> Xem bài làm</a>}
                                            {sub.linkUrl && <a href={sub.linkUrl} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-3 bg-white border rounded-xl hover:border-primary transition-all"><LinkIcon className="w-4 h-4 text-green-500"/> Link bài làm</a>}
                                          </div>
                                          {sub.content && <p className="text-sm text-gray-600 bg-white p-4 rounded-xl border border-gray-100 italic">"{sub.content}"</p>}
                                        </div>
                                        <form onSubmit={(e) => handleGradeSubmit(a.id, sub.id, e)} className="space-y-4 pt-4 border-t">
                                          <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Điểm số (Trên {(a as any).maxPoints || 100})</label>
                                            <input name="grade" defaultValue={sub.grade || ""} type="number" max={(a as any).maxPoints || 100} className="w-full p-3 border rounded-xl focus:ring-2 focus:ring-primary outline-none" required />
                                          </div>
                                          <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Nhận xét riêng tư</label>
                                            <textarea name="feedback" defaultValue={sub.feedback || ""} className="w-full p-3 border rounded-xl h-24 focus:ring-2 focus:ring-primary outline-none" />
                                          </div>
                                          <button type="submit" className="w-full bg-primary text-white py-3 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-[#5b4eb8] transition-all">Lưu điểm</button>
                                        </form>
                                      </div>
                                    </DialogContent>
                                  </Dialog>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-lg space-y-6 sticky top-0">
                              <div className="flex items-center justify-between">
                                <h3 className="font-bold text-gray-900 text-lg">Bài tập của bạn</h3>
                                <span className={`text-xs font-bold ${mySubmission ? "text-green-600" : "text-red-500"}`}>
                                  {mySubmission ? (isGraded ? "Đã chấm điểm" : "Đã nộp") : "Chưa nộp"}
                                </span>
                              </div>
                              
                              {mySubmission ? (
                                <div className="space-y-4">
                                  <div className="p-4 bg-gray-50 rounded-xl space-y-3">
                                    {mySubmission.fileUrl && (
                                      <a href={mySubmission.fileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-blue-600 font-bold hover:underline">
                                        <Paperclip className="w-4 h-4" /> File bài làm
                                      </a>
                                    )}
                                    {mySubmission.linkUrl && (
                                      <a href={mySubmission.linkUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-green-600 font-bold hover:underline">
                                        <LinkIcon className="w-4 h-4" /> Link bài làm
                                      </a>
                                    )}
                                    {mySubmission.grade && (
                                      <div className="pt-3 border-t border-gray-200 mt-2">
                                        <p className="text-xs font-bold text-gray-400 uppercase">ĐIỂM SỐ</p>
                                        <p className="text-xl font-bold text-primary">{mySubmission.grade}/{(a as any).maxPoints || 100}</p>
                                      </div>
                                    )}
                                    {mySubmission.feedback && (
                                      <div className="pt-3 border-t border-gray-200">
                                        <p className="text-xs font-bold text-gray-400 uppercase mb-1">NHẬN XÉT RIÊNG TƯ</p>
                                        <p className="text-sm text-gray-700 italic">"{mySubmission.feedback}"</p>
                                      </div>
                                    )}
                                  </div>
                                  {!isGraded && (
                                    <button 
                                      onClick={() => handleUnsubmit(a.id, mySubmission.id)}
                                      className="w-full py-3 border-2 border-gray-100 text-gray-500 font-bold rounded-xl hover:bg-red-50 hover:text-red-600 hover:border-red-100 transition-all"
                                    >
                                      Hủy nộp bài
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <form onSubmit={(e) => handleSubmitWork(a.id, e)} className="space-y-4">
                                  <div className="space-y-3">
                                    {selectedFile ? (
                                      <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-100 rounded-xl">
                                        <div className="flex items-center gap-2 text-blue-700 overflow-hidden">
                                          <Paperclip className="w-4 h-4 shrink-0" />
                                          <span className="text-sm font-bold truncate max-w-[150px]">{selectedFile.name}</span>
                                        </div>
                                        <button type="button" onClick={() => setSelectedFile(null)} className="text-blue-400 hover:text-blue-600">
                                          <X className="w-4 h-4" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="p-4 border-2 border-dashed border-gray-100 rounded-xl hover:border-primary hover:bg-primary/5 transition-all group relative cursor-pointer">
                                        <input 
                                          type="file" 
                                          className="absolute inset-0 opacity-0 cursor-pointer" 
                                          onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                              const reader = new FileReader();
                                              reader.onloadend = () => setSelectedFile({ name: file.name, data: reader.result as string });
                                              reader.readAsDataURL(file);
                                            }
                                          }} 
                                        />
                                        <div className="flex flex-col items-center gap-1.5 text-gray-400 group-hover:text-primary transition-colors">
                                          <Plus className="w-6 h-6" />
                                          <span className="text-sm font-bold">Thêm tệp bài làm</span>
                                        </div>
                                      </div>
                                    )}

                                    {enteredLink ? (
                                      <div className="flex items-center justify-between p-3 bg-green-50 border border-green-100 rounded-xl">
                                        <div className="flex items-center gap-2 text-green-700 overflow-hidden">
                                          <LinkIcon className="w-4 h-4 shrink-0" />
                                          <span className="text-sm font-bold truncate max-w-[150px]">{enteredLink}</span>
                                        </div>
                                        <button type="button" onClick={() => setEnteredLink("")} className="text-green-400 hover:text-green-600">
                                          <X className="w-4 h-4" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div 
                                        onClick={() => {
                                          const l = prompt("Nhập đường dẫn liên kết bài làm của bạn:");
                                          if (l) setEnteredLink(l);
                                        }}
                                        className="p-4 border-2 border-dashed border-gray-100 rounded-xl hover:border-primary hover:bg-primary/5 transition-all group cursor-pointer"
                                      >
                                        <div className="flex flex-col items-center gap-1.5 text-gray-400 group-hover:text-primary transition-colors">
                                          <LinkIcon className="w-6 h-6" />
                                          <span className="text-sm font-bold">Thêm liên kết</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                  <textarea name="content" className="w-full p-3 bg-gray-50 border rounded-xl text-sm h-20 outline-none focus:ring-1 focus:ring-primary" placeholder="Ghi chú thêm cho giáo viên..." />
                                  <button type="submit" className="w-full py-3 bg-primary text-white rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-[#5b4eb8] transition-all">
                                    Nộp bài
                                  </button>
                                  <p className="text-[10px] text-gray-400 text-center italic">Đảm bảo bạn đã kiểm tra kỹ tệp trước khi nộp.</p>
                                </form>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </div>
          );
        })}
        {!assignments?.length && (
          <div className="text-center py-20 bg-gray-50 rounded-3xl border border-dashed border-gray-200">
            <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4 text-gray-300">
              <FileText className="w-8 h-8" />
            </div>
            <p className="text-gray-500 font-medium">Lớp học hiện chưa có bài tập nào.</p>
          </div>
        )}
      </div>
    </div>
  );
}
