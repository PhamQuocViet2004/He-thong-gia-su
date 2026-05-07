import { useState } from "react";
import { useListDocuments, useCreateDocument, getListDocumentsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { FileBox, Plus, Download } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

interface DocumentTabProps {
  classId: number;
  isTeacher: boolean;
}

export function DocumentTab({ classId, isTeacher }: DocumentTabProps) {
  const { data: documents } = useListDocuments({ classId }, { enabled: !!classId } as any);
  const createDocument = useCreateDocument();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isDocOpen, setIsDocOpen] = useState(false);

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

  return (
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
  );
}
