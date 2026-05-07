import { useCreatePost } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface CreatePostModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  subjects: { id: number; name: string }[] | undefined;
  onSuccess: () => void;
}

export function CreatePostModal({ isOpen, onOpenChange, subjects, onSuccess }: CreatePostModalProps) {
  const { toast } = useToast();
  const createPost = useCreatePost();

  const handlePost = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createPost.mutateAsync({
        data: {
          type: formData.get("type") as "teach" | "learn",
          title: formData.get("title") as string,
          description: formData.get("description") as string,
          subjectId: Number(formData.get("subjectId")),
          pricePerHour: Number(formData.get("pricePerHour")),
          location: formData.get("location") as string,
          schedule: formData.get("schedule") as string,
          learningMode: formData.get("learningMode") as string,
          isNegotiable: formData.get("isNegotiable") === "on",
        } as any
      });
      toast({ title: "Thành công", description: "Đã đăng bài" });
      onOpenChange(false);
      onSuccess();
    } catch (e) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể đăng bài" });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Tạo bài đăng mới</DialogTitle>
        </DialogHeader>
        <form onSubmit={handlePost} className="space-y-4 mt-2 max-h-[70vh] overflow-y-auto pr-2">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Loại bài đăng</label>
              <select name="type" className="w-full p-2.5 border rounded-xl text-sm" required>
                <option value="teach">Tôi muốn dạy (Tìm HS)</option>
                <option value="learn">Tôi muốn học (Tìm GS)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Môn học</label>
              <select name="subjectId" className="w-full p-2.5 border rounded-xl text-sm" required>
                {subjects?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Tiêu đề</label>
            <input name="title" className="w-full p-2.5 border rounded-xl text-sm" required placeholder="VD: Nhận dạy kèm Toán lớp 12" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Hình thức học</label>
              <select name="learningMode" className="w-full p-2.5 border rounded-xl text-sm">
                <option value="online">Học Online trên nền tảng</option>
                <option value="offline">Học Trực tiếp (Offline)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Thời gian/Lịch học</label>
              <input name="schedule" className="w-full p-2.5 border rounded-xl text-sm" placeholder="VD: Tối Thứ 2-4-6" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Khu vực / Địa điểm (nếu học Offline)</label>
            <input name="location" className="w-full p-2.5 border rounded-xl text-sm" placeholder="VD: Quận Cầu Giấy, Hà Nội" />
          </div>

          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold mb-1">Mức phí dự kiến (VNĐ/Giờ)</label>
              <input type="number" name="pricePerHour" className="w-full p-2.5 border rounded-xl text-sm" placeholder="VD: 150000" />
            </div>
            <div className="flex items-center gap-2 mb-3">
              <input type="checkbox" name="isNegotiable" id="isNegotiable" defaultChecked className="w-4 h-4 rounded text-primary" />
              <label htmlFor="isNegotiable" className="text-sm text-gray-700 font-medium cursor-pointer">Có thể thỏa thuận</label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Mô tả chi tiết</label>
            <textarea name="description" className="w-full p-2.5 border rounded-xl text-sm h-24" placeholder="Giới thiệu bản thân, phương pháp dạy..." />
          </div>

          <button type="submit" className="w-full bg-primary text-white py-3 rounded-xl font-bold hover:bg-opacity-90">Đăng bài</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
