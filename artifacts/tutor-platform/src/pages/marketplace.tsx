import { useState } from "react";
import { Layout } from "@/components/layout";
import { useListPosts, useCreateMatch, useListSubjects, useCreatePost, getListPostsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { BookOpen, MapPin, Clock, Search, Filter, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function Marketplace() {
  const [tab, setTab] = useState<"teach" | "learn">("teach");
  const [subjectId, setSubjectId] = useState<number | undefined>();
  const [isPostOpen, setIsPostOpen] = useState(false);

  const { data: posts, isLoading } = useListPosts({ type: tab, subjectId, status: "active" });
  const { data: subjects } = useListSubjects();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const createMatch = useCreateMatch();
  const createPost = useCreatePost();

  const handleMatch = async (postId: number) => {
    try {
      await createMatch.mutateAsync({ data: { postId, message: "Xin chào, tôi muốn kết nối với bạn!" } });
      toast({ title: "Thành công", description: "Đã gửi yêu cầu kết nối" });
    } catch (e) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể gửi yêu cầu" });
    }
  };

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
        }
      });
      toast({ title: "Thành công", description: "Đã đăng bài" });
      setIsPostOpen(false);
      queryClient.invalidateQueries({ queryKey: getListPostsQueryKey() });
    } catch (e) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể đăng bài" });
    }
  };

  return (
    <Layout title="Thị trường" subtitle="Tìm kiếm giáo viên và học sinh">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row justify-between gap-4 mb-8">
          <div className="flex bg-white rounded-xl p-1 shadow-sm border border-gray-100 self-start">
            <button
              onClick={() => setTab("teach")}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${tab === "teach" ? "bg-primary text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Tìm gia sư
            </button>
            <button
              onClick={() => setTab("learn")}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${tab === "learn" ? "bg-primary text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Tìm học sinh
            </button>
          </div>

          <div className="flex gap-2">
            <div className="relative">
              <select 
                className="appearance-none pl-10 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-1 focus:ring-primary outline-none"
                value={subjectId || ""}
                onChange={e => setSubjectId(e.target.value ? Number(e.target.value) : undefined)}
              >
                <option value="">Tất cả môn học</option>
                {subjects?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <Filter className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

            <Dialog open={isPostOpen} onOpenChange={setIsPostOpen}>
              <DialogTrigger asChild>
                <button className="bg-primary text-white px-4 py-2 rounded-xl text-sm font-bold hover:bg-opacity-90 flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Đăng bài
                </button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle>Tạo bài đăng mới</DialogTitle>
                </DialogHeader>
                <form onSubmit={handlePost} className="space-y-4 mt-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Loại bài đăng</label>
                    <select name="type" className="w-full p-2 border rounded-lg" required>
                      <option value="teach">Tôi muốn dạy (Tìm học sinh)</option>
                      <option value="learn">Tôi muốn học (Tìm gia sư)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Tiêu đề</label>
                    <input name="title" className="w-full p-2 border rounded-lg" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Môn học</label>
                    <select name="subjectId" className="w-full p-2 border rounded-lg" required>
                      {subjects?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Mô tả chi tiết</label>
                    <textarea name="description" className="w-full p-2 border rounded-lg h-24" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Học phí (VNĐ/Giờ)</label>
                    <input type="number" name="pricePerHour" className="w-full p-2 border rounded-lg" />
                  </div>
                  <button type="submit" className="w-full bg-primary text-white py-2 rounded-lg font-bold">Đăng bài</button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1,2,3,4,5,6].map(i => <div key={i} className="bg-white rounded-2xl h-64 animate-pulse border border-gray-100" />)}
          </div>
        ) : posts?.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {posts.map(post => (
              <div key={post.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex gap-3 items-center">
                    <img 
                      src={post.user?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(post.user?.fullName || "U")}&background=random`} 
                      className="w-10 h-10 rounded-full" 
                      alt=""
                    />
                    <div>
                      <p className="font-bold text-gray-800 text-sm">{post.user?.fullName}</p>
                      <p className="text-xs text-gray-500">{post.user?.role}</p>
                    </div>
                  </div>
                  <span className="bg-purple-50 text-purple-700 text-xs px-2 py-1 rounded font-bold">
                    {post.subject?.name}
                  </span>
                </div>
                
                <h4 className="font-bold text-lg text-gray-800 mb-2">{post.title}</h4>
                <p className="text-gray-600 text-sm mb-4 line-clamp-3 flex-1">{post.description}</p>
                
                <div className="space-y-2 mb-6">
                  {post.location && (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <MapPin className="w-4 h-4" /> {post.location}
                    </div>
                  )}
                  {post.pricePerHour && (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <BookOpen className="w-4 h-4" /> {post.pricePerHour.toLocaleString()} đ/giờ
                    </div>
                  )}
                </div>

                {user?.id !== post.userId && (
                  <button 
                    onClick={() => handleMatch(post.id)}
                    className="w-full py-2 bg-primary/10 text-primary font-bold rounded-xl hover:bg-primary hover:text-white transition-colors"
                  >
                    Kết nối ngay
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <Search className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-gray-800 mb-2">Không tìm thấy bài đăng nào</h3>
            <p className="text-gray-500">Thử thay đổi bộ lọc hoặc quay lại sau.</p>
          </div>
        )}
      </div>
    </Layout>
  );
}
