import { useState } from "react";
import { Layout } from "@/components/layout";
import { useGetClass, useListAssignments, useCreateAssignment, useListDocuments, useCreateDocument, getListAssignmentsQueryKey, getListDocumentsQueryKey } from "@workspace/api-client-react";
import { useRoute } from "wouter";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Video, FileText, FileBox, Plus, Download, Clock } from "lucide-react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function ClassDetail() {
  const [, params] = useRoute("/classes/:id");
  const classId = Number(params?.id);
  const [tab, setTab] = useState<"assignments" | "documents" | "meeting">("assignments");
  
  const { data: cls, isLoading } = useGetClass(classId, { query: { enabled: !!classId } });
  const { data: assignments } = useListAssignments(classId, { query: { enabled: !!classId && tab === "assignments" } });
  const { data: documents } = useListDocuments({ classId }, { query: { enabled: !!classId && tab === "documents" } });
  
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createAssignment = useCreateAssignment();
  const createDocument = useCreateDocument();
  
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isDocOpen, setIsDocOpen] = useState(false);

  const isTeacher = user?.id === cls?.teacherId;

  const handleCreateAssignment = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createAssignment.mutateAsync({
        data: {
          classId,
          title: formData.get("title") as string,
          description: formData.get("description") as string,
          dueDate: formData.get("dueDate") as string,
        }
      });
      toast({ title: "Thành công", description: "Đã giao bài tập" });
      setIsAssignOpen(false);
      queryClient.invalidateQueries({ queryKey: getListAssignmentsQueryKey(classId) });
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể tạo bài tập" });
    }
  };

  const handleUploadDocument = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createDocument.mutateAsync({
        data: {
          classId,
          title: formData.get("title") as string,
          fileUrl: formData.get("fileUrl") as string,
          fileType: "pdf",
        }
      });
      toast({ title: "Thành công", description: "Đã tải lên tài liệu" });
      setIsDocOpen(false);
      queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() });
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể tải lên" });
    }
  };

  if (isLoading) return <Layout title="Đang tải..."><div /></Layout>;
  if (!cls) return <Layout title="Không tìm thấy lớp học"><div /></Layout>;

  return (
    <Layout title={cls.name} subtitle={`${cls.subject?.name} • GV: ${cls.teacher?.fullName}`}>
      <div className="absolute inset-0 flex flex-col">
        {/* Tabs */}
        <div className="bg-white border-b border-gray-100 px-8 flex gap-8 shrink-0">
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
            onClick={() => setTab("meeting")}
            className={`py-4 font-bold border-b-2 transition-colors ${tab === "meeting" ? "border-primary text-primary" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            Cuộc họp trực tuyến
          </button>
        </div>

        <div className="flex-1 p-8 overflow-y-auto">
          {tab === "assignments" && (
            <div>
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-lg text-gray-800">Danh sách bài tập</h3>
                {isTeacher && (
                  <Dialog open={isAssignOpen} onOpenChange={setIsAssignOpen}>
                    <DialogTrigger asChild>
                      <button className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-opacity-90 flex items-center gap-2">
                        <Plus className="w-4 h-4" /> Giao bài
                      </button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Giao bài tập mới</DialogTitle></DialogHeader>
                      <form onSubmit={handleCreateAssignment} className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium mb-1">Tiêu đề</label>
                          <input name="title" className="w-full p-2 border rounded-lg" required />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Mô tả</label>
                          <textarea name="description" className="w-full p-2 border rounded-lg h-24" />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Hạn nộp</label>
                          <input type="datetime-local" name="dueDate" className="w-full p-2 border rounded-lg" required />
                        </div>
                        <button type="submit" className="w-full bg-primary text-white py-2 rounded-lg font-bold">Lưu bài tập</button>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              <div className="space-y-4">
                {assignments?.map(a => (
                  <div key={a.id} className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex items-start gap-4">
                    <div className="w-12 h-12 bg-orange-50 text-orange-500 rounded-xl flex items-center justify-center shrink-0">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-bold text-gray-800 text-lg">{a.title}</h4>
                      <p className="text-sm text-gray-500 mt-1">{a.description}</p>
                      <div className="flex items-center gap-4 mt-4">
                        <span className="flex items-center gap-1 text-xs font-bold text-red-500 bg-red-50 px-2 py-1 rounded">
                          <Clock className="w-3 h-3" /> Hạn nộp: {format(new Date(a.dueDate), "dd/MM/yyyy HH:mm")}
                        </span>
                        {isTeacher && <span className="text-xs font-bold text-gray-500">{a.submissions || 0} bài nộp</span>}
                      </div>
                    </div>
                    {!isTeacher && (
                      <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-lg text-sm transition-colors">
                        Nộp bài
                      </button>
                    )}
                  </div>
                ))}
                {!assignments?.length && <p className="text-gray-500 text-center py-10">Chưa có bài tập nào.</p>}
              </div>
            </div>
          )}

          {tab === "documents" && (
            <div>
              <div className="flex justify-between items-center mb-6">
                <h3 className="font-bold text-lg text-gray-800">Tài liệu học tập</h3>
                {isTeacher && (
                  <Dialog open={isDocOpen} onOpenChange={setIsDocOpen}>
                    <DialogTrigger asChild>
                      <button className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-opacity-90 flex items-center gap-2">
                        <Plus className="w-4 h-4" /> Tải lên
                      </button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader><DialogTitle>Tải lên tài liệu</DialogTitle></DialogHeader>
                      <form onSubmit={handleUploadDocument} className="space-y-4">
                        <div>
                          <label className="block text-sm font-medium mb-1">Tên tài liệu</label>
                          <input name="title" className="w-full p-2 border rounded-lg" required />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">URL (Tạm thời)</label>
                          <input name="fileUrl" type="url" className="w-full p-2 border rounded-lg" required />
                        </div>
                        <button type="submit" className="w-full bg-primary text-white py-2 rounded-lg font-bold">Lưu tài liệu</button>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </div>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr><th className="p-4">Tên tài liệu</th><th className="p-4">Người tải lên</th><th className="p-4 text-right">Tải về</th></tr>
                  </thead>
                  <tbody>
                    {documents?.map(d => (
                      <tr key={d.id} className="border-b last:border-0 hover:bg-gray-50">
                        <td className="p-4 flex items-center gap-3">
                          <FileBox className="text-primary w-5 h-5" /> 
                          <span className="font-medium text-gray-800">{d.title}</span>
                        </td>
                        <td className="p-4 text-sm text-gray-500">{d.uploadedBy?.fullName}</td>
                        <td className="p-4 text-right">
                          <a href={d.fileUrl} target="_blank" rel="noreferrer" className="text-primary hover:text-[#5b4eb8] p-2 inline-block">
                            <Download className="w-5 h-5" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!documents?.length && <p className="text-gray-500 text-center py-6">Chưa có tài liệu.</p>}
              </div>
            </div>
          )}

          {tab === "meeting" && (
            <div className="max-w-2xl mx-auto text-center mt-10">
              <div className="w-24 h-24 bg-purple-100 text-primary rounded-full flex items-center justify-center mx-auto mb-6">
                <Video className="w-12 h-12" />
              </div>
              <h3 className="font-bold text-2xl text-gray-800 mb-2">Phòng học trực tuyến</h3>
              <p className="text-gray-500 mb-8">Tham gia vào phòng học trực tuyến qua video để bắt đầu buổi học cùng giáo viên và các bạn.</p>
              {cls.meetingRoomId ? (
                <a href={cls.meetingRoomId} target="_blank" rel="noreferrer">
                  <button className="bg-primary text-white px-8 py-4 rounded-xl font-bold text-lg hover:bg-[#5b4eb8] transition-all shadow-lg shadow-primary/30 flex items-center justify-center gap-3 w-full sm:w-auto mx-auto">
                    <Video className="w-5 h-5" />
                    Tham gia cuộc họp ngay
                  </button>
                </a>
              ) : (
                <div className="bg-orange-50 text-orange-700 p-4 rounded-xl border border-orange-100">
                  <p className="font-bold">Giáo viên chưa tạo liên kết phòng học.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
