import { useState } from "react";
import { Layout } from "@/components/layout";
import { useListPosts, useCreateMatch, useListSubjects, useCreatePost, getListPostsQueryKey } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { BookOpen, MapPin, Clock, Search, Filter, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { CreatePostModal } from "@/components/marketplace/CreatePostModal";

export default function Marketplace() {
  const [tab, setTab] = useState<"teach" | "learn" | "my_posts">("learn");
  const [subjectId, setSubjectId] = useState<number | undefined>();
  const [isPostOpen, setIsPostOpen] = useState(false);
  const [pendingMatchIds, setPendingMatchIds] = useState<Set<number>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const { user } = useAuth();
  
  // Fetch lists based on tab
  const actualTabType = tab === "my_posts" ? undefined : tab;
  const actualUserId = tab === "my_posts" ? user?.id : undefined;
  const { data: posts, isLoading } = useListPosts({ 
    type: actualTabType as any, 
    subjectId: subjectId as any, 
    status: "active" as any,
    userId: actualUserId as any
  } as any);
  const { data: subjects } = useListSubjects();
  
  const displayPosts = posts?.filter(post => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      post.title?.toLowerCase().includes(query) || 
      post.description?.toLowerCase().includes(query) ||
      post.user?.fullName?.toLowerCase().includes(query)
    );
  });
    
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const createMatch = useCreateMatch();

  const handleMatch = async (postId: number) => {
    if (pendingMatchIds.has(postId)) return;
    setPendingMatchIds(prev => new Set(prev).add(postId));
    try {
      await createMatch.mutateAsync({ data: { postId, message: "Xin chào, tôi muốn kết nối với bạn!" } });
      toast({ title: "Thành công", description: "Đã gửi yêu cầu kết nối" });
    } catch (e: any) {
      const errorMsg = e.response?.data?.error || "Không thể gửi yêu cầu";
      toast({ variant: "destructive", title: "Lỗi", description: errorMsg });
    } finally {
      // We don't remove it from pending to prevent re-clicking in the same session
      // or we can remove it if we want to allow retry on error
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!confirm("Bạn có chắc chắn muốn xóa bài đăng này?")) return;
    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      if (!res.ok) throw new Error("Lỗi xóa bài");
      toast({ title: "Thành công", description: "Đã xóa bài đăng" });
      queryClient.invalidateQueries({ queryKey: getListPostsQueryKey() });
    } catch (e) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể xóa bài đăng" });
    }
  };

  return (
    <Layout title="Thị trường" subtitle="Tìm kiếm giáo viên và học sinh">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row justify-between gap-4 mb-8">
          <div className="flex bg-white rounded-xl p-1 shadow-sm border border-gray-100 self-start">
            <button
              onClick={() => setTab("learn")}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${tab === "learn" ? "bg-primary text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Tìm gia sư
            </button>
            <button
              onClick={() => setTab("teach")}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${tab === "teach" ? "bg-primary text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Tìm học sinh
            </button>
            <button
              onClick={() => setTab("my_posts")}
              className={`px-6 py-2 text-sm font-bold rounded-lg transition-all ${tab === "my_posts" ? "bg-primary text-white" : "text-gray-500 hover:bg-gray-50"}`}
            >
              Bài của tôi
            </button>
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-center flex-1 md:flex-none">
            <div className="relative w-full md:w-80">
              <input 
                type="text"
                placeholder="Tìm từ khóa (tên GV, nội dung...)"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:ring-1 focus:ring-primary outline-none shadow-sm"
              />
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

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

            <button 
              onClick={() => setIsPostOpen(true)}
              className="bg-primary text-white w-full md:w-auto px-6 py-2 rounded-xl text-sm font-bold hover:bg-opacity-90 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 transition-all"
            >
              <Plus className="w-4 h-4" />
              Đăng bài
            </button>
            <CreatePostModal 
              isOpen={isPostOpen} 
              onOpenChange={setIsPostOpen} 
              subjects={subjects} 
              onSuccess={() => queryClient.invalidateQueries({ queryKey: getListPostsQueryKey() })} 
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1,2,3,4,5,6].map(i => <div key={i} className="bg-white rounded-2xl h-64 animate-pulse border border-gray-100" />)}
          </div>
        ) : displayPosts?.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayPosts.map((post: any) => (
              <div key={post.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
                <div className="flex justify-between items-start mb-4">
                  <div className="flex gap-3 items-center">
                    <img 
                      src={post.user?.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(String(post.user?.fullName || "U"))}&background=random`} 
                      className="w-10 h-10 rounded-full" 
                      alt=""
                    />
                    <div>
                      <p className="font-bold text-gray-800 text-sm flex items-center gap-1">
                        {post.user?.fullName}
                        {post.user?.isVerified && <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 fill-blue-500/10" />}
                        {post.user?.title && <span className="text-xs font-normal text-gray-400 ml-1">({post.user.title})</span>}
                      </p>
                      <p className="text-xs text-gray-500">{(post.user?.role as string) === "teacher" ? "Giáo viên" : (post.user?.role as string) === "tutor" ? "Sinh viên" : "Học sinh"}</p>
                    </div>
                  </div>
                  <span className="bg-purple-50 text-purple-700 text-xs px-2 py-1 rounded font-bold">
                    {post.subject?.name}
                  </span>
                </div>
                
                <h4 className="font-bold text-lg text-gray-800 mb-2">{post.title}</h4>
                <p className="text-gray-600 text-sm mb-4 line-clamp-3 flex-1">{post.description}</p>
                
                <div className="space-y-2 mb-6 bg-gray-50 p-3 rounded-xl">
                  {post.learningMode === "online" ? (
                    <div className="flex items-center gap-2 text-xs font-bold text-green-600 bg-green-100/50 w-fit px-2 py-1 rounded">
                      <MapPin className="w-3.5 h-3.5" /> Dạy/Học Online
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs font-bold text-orange-600 bg-orange-100/50 w-fit px-2 py-1 rounded">
                      <MapPin className="w-3.5 h-3.5" /> Dạy/Học Trực tiếp (Offline)
                    </div>
                  )}

                  {post.location && post.learningMode !== "online" && (
                    <div className="flex items-start gap-2 text-sm text-gray-600">
                      <MapPin className="w-4 h-4 mt-0.5 text-gray-400" /> {post.location}
                    </div>
                  )}

                  {post.schedule && (
                    <div className="flex items-start gap-2 text-sm text-gray-600">
                      <Clock className="w-4 h-4 mt-0.5 text-gray-400" /> {post.schedule}
                    </div>
                  )}

                  <div className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                    <BookOpen className="w-4 h-4 text-gray-400" /> 
                    {post.pricePerHour ? `${post.pricePerHour.toLocaleString()} đ/giờ` : "Chưa có mức phí"}
                    {post.isNegotiable && <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded ml-1">Có thỏa thuận</span>}
                  </div>
                </div>

                {user?.id !== post.userId ? (
                  <button 
                    onClick={() => handleMatch(post.id)}
                    disabled={pendingMatchIds.has(post.id)}
                    className={`w-full py-2 font-bold rounded-xl transition-colors ${
                      pendingMatchIds.has(post.id) 
                      ? "bg-gray-100 text-gray-400 cursor-not-allowed" 
                      : "bg-primary/10 text-primary hover:bg-primary hover:text-white"
                    }`}
                  >
                    {pendingMatchIds.has(post.id) ? "Đã gửi yêu cầu" : "Kết nối ngay"}
                  </button>
                ) : (
                  <button 
                    onClick={() => handleDeletePost(post.id)}
                    className="w-full py-2 bg-red-50 text-red-600 font-bold rounded-xl hover:bg-red-600 hover:text-white transition-colors flex items-center justify-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" /> Xóa bài đăng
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
