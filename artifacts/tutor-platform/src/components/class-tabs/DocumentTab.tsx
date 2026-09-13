import { useState, useRef } from "react";
import { useListDocuments, useCreateDocument, getListDocumentsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { FileBox, Plus, Download, UploadCloud, Link as LinkIcon, FileText, Loader2 } from "lucide-react";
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
  const [uploadMode, setUploadMode] = useState<"file" | "url">("file");
  const [title, setTitle] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      toast({ variant: "destructive", title: "File quá lớn", description: "Vui lòng chọn tệp nhỏ hơn 20MB." });
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name);
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFileUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadDocument = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) {
      toast({ variant: "destructive", title: "Lỗi", description: "Vui lòng nhập tên tài liệu." });
      return;
    }
    if (!fileUrl.trim()) {
      toast({ variant: "destructive", title: "Lỗi", description: uploadMode === "file" ? "Vui lòng chọn tệp tin từ máy tính." : "Vui lòng nhập liên kết tài liệu." });
      return;
    }

    setIsUploading(true);
    try {
      const fileType = selectedFile?.type || (uploadMode === "url" ? "url" : "application/octet-stream");
      await createDocument.mutateAsync({
        data: {
          classId,
          title: title.trim(),
          fileUrl: fileUrl.trim(),
          fileType: fileType.slice(0, 250),
          fileSize: selectedFile?.size,
        }
      });
      toast({ title: "Thành công 🎉", description: "Đã tải lên tài liệu học tập!" });
      setIsDocOpen(false);
      setTitle("");
      setFileUrl("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      queryClient.invalidateQueries({ queryKey: getListDocumentsQueryKey() });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Lỗi tải lên", description: error?.message || "Không thể tải lên tài liệu." });
    } finally {
      setIsUploading(false);
    }
  };

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const getFileBadge = (type?: string | null, docTitle?: string) => {
    const t = (type || docTitle || "").toLowerCase();
    if (t.includes("pdf")) return { label: "PDF", bg: "bg-red-50 text-red-600 border-red-200" };
    if (t.includes("word") || t.includes("doc")) return { label: "WORD", bg: "bg-blue-50 text-blue-600 border-blue-200" };
    if (t.includes("sheet") || t.includes("excel") || t.includes("xls")) return { label: "EXCEL", bg: "bg-emerald-50 text-emerald-600 border-emerald-200" };
    if (t.includes("presentation") || t.includes("powerpoint") || t.includes("ppt")) return { label: "PPT", bg: "bg-amber-50 text-amber-600 border-amber-200" };
    if (t.includes("url") || t.includes("http")) return { label: "LINK", bg: "bg-purple-50 text-purple-600 border-purple-200" };
    return { label: "FILE", bg: "bg-gray-50 text-gray-600 border-gray-200" };
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <div>
          <h3 className="font-bold text-lg text-gray-800">Tài liệu học tập 📁</h3>
          <p className="text-xs text-gray-500 mt-1">Chia sẻ tài liệu, bài giảng và tài nguyên cho học sinh</p>
        </div>
        {isTeacher && (
          <Dialog open={isDocOpen} onOpenChange={setIsDocOpen}>
            <DialogTrigger asChild>
              <button className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-opacity-90 flex items-center gap-2 shadow-sm transition">
                <Plus className="w-4 h-4" /> Tải lên tài liệu
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <DialogHeader>
                <DialogTitle>Tải lên tài liệu lớp học</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleUploadDocument} className="space-y-4 pt-2">
                {/* Mode Selector */}
                <div className="flex gap-2 p-1 bg-gray-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setUploadMode("file")}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 ${
                      uploadMode === "file" ? "bg-white text-primary shadow-sm" : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" /> Chọn tệp từ máy
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode("url")}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition flex items-center justify-center gap-1.5 ${
                      uploadMode === "url" ? "bg-white text-primary shadow-sm" : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" /> Dán liên kết (URL)
                  </button>
                </div>

                {uploadMode === "file" ? (
                  <div>
                    <label className="block text-sm font-medium mb-1.5 text-gray-700">Tệp đính kèm (PDF, Word, Excel, PPT...)</label>
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-gray-200 hover:border-primary/50 bg-gray-50/50 hover:bg-primary/5 rounded-xl p-5 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2"
                    >
                      <UploadCloud className="w-8 h-8 text-primary/70" />
                      {selectedFile ? (
                        <div>
                          <p className="text-sm font-medium text-gray-800">{selectedFile.name}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{formatFileSize(selectedFile.size)}</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm font-medium text-gray-700">Bấm để chọn tệp tin từ máy tính</p>
                          <p className="text-xs text-gray-400 mt-0.5">Hỗ trợ tài liệu tối đa 20MB</p>
                        </div>
                      )}
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium mb-1 text-gray-700">Liên kết tài liệu (Google Drive, Dropbox, Web...)</label>
                    <input
                      value={fileUrl}
                      onChange={(e) => setFileUrl(e.target.value)}
                      type="url"
                      placeholder="https://..."
                      className="w-full p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium mb-1 text-gray-700">Tên hiển thị tài liệu</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="VD: Đề cương ôn tập HK1, Bài giảng Chương 3..."
                    className="w-full p-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isUploading}
                  className="w-full bg-primary text-white py-2.5 rounded-lg font-bold hover:bg-primary/90 transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Đang tải lên...
                    </>
                  ) : (
                    "Lưu tài liệu"
                  )}
                </button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="p-4 text-xs font-semibold text-gray-500 uppercase">Tên tài liệu</th>
              <th className="p-4 text-xs font-semibold text-gray-500 uppercase">Người tải lên</th>
              <th className="p-4 text-xs font-semibold text-gray-500 uppercase">Dung lượng</th>
              <th className="p-4 text-xs font-semibold text-gray-500 uppercase text-right">Tải về</th>
            </tr>
          </thead>
          <tbody>
            {documents?.map((d: any) => {
              const badge = getFileBadge(d.fileType, d.title);
              return (
                <tr key={d.id} className="border-b last:border-0 hover:bg-gray-50 transition">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <FileText className="text-primary w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-gray-800">{d.title}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${badge.bg}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {new Date(d.createdAt).toLocaleDateString("vi-VN")}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-gray-600">{d.uploadedBy?.fullName || "—"}</td>
                  <td className="p-4 text-sm text-gray-500">{formatFileSize(d.fileSize) || "—"}</td>
                  <td className="p-4 text-right">
                    <a
                      href={d.fileUrl}
                      download={d.title}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:text-primary/80 bg-primary/5 hover:bg-primary/10 p-2 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition"
                    >
                      <Download className="w-4 h-4" /> Tải về
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!documents?.length && (
          <div className="text-center py-12">
            <p className="text-4xl mb-2">📂</p>
            <p className="text-gray-500 font-medium">Chưa có tài liệu nào trong lớp học.</p>
            {isTeacher && <p className="text-xs text-gray-400 mt-1">Bấm nút "Tải lên tài liệu" để chia sẻ cho học sinh.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

