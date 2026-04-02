import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useUpdateUser, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { User, Mail, Phone, BookOpen, Save } from "lucide-react";

export default function Profile() {
  const { user } = useAuth();
  const updateUser = useUpdateUser();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    
    const formData = new FormData(e.currentTarget);
    try {
      await updateUser.mutateAsync({
        id: user.id,
        data: {
          fullName: formData.get("fullName") as string,
          phone: formData.get("phone") as string,
          bio: formData.get("bio") as string,
          grade: formData.get("grade") as string,
        }
      });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: "Thành công", description: "Đã cập nhật thông tin" });
    } catch (error) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể cập nhật" });
    }
  };

  if (!user) return null;

  return (
    <Layout title="Hồ sơ cá nhân">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Sidebar Info */}
          <div className="md:col-span-1">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 text-center">
              <img 
                src={user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=6C5DD3&color=fff&size=150`} 
                className="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-gray-50"
                alt="Avatar"
              />
              <h2 className="text-xl font-bold text-gray-800">{user.fullName}</h2>
              <p className="text-sm font-medium text-primary mt-1 uppercase tracking-wider">{user.role}</p>
              
              <div className="mt-6 pt-6 border-t border-gray-100 space-y-4 text-left">
                <div className="flex items-center gap-3 text-sm text-gray-600">
                  <User className="w-4 h-4 text-gray-400" />
                  <span>@{user.username}</span>
                </div>
                <div className="flex items-center gap-3 text-sm text-gray-600">
                  <Mail className="w-4 h-4 text-gray-400" />
                  <span>{user.email}</span>
                </div>
              </div>
            </div>
            
            <div className="bg-primary text-white rounded-2xl p-6 shadow-md mt-6">
              <h3 className="font-bold mb-4 opacity-90">Thống kê</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-3xl font-bold">{user.totalClasses || 0}</p>
                  <p className="text-xs opacity-80 mt-1">Lớp học</p>
                </div>
                <div>
                  <p className="text-3xl font-bold">{user.rating ? user.rating.toFixed(1) : '-'}</p>
                  <p className="text-xs opacity-80 mt-1">Đánh giá</p>
                </div>
              </div>
            </div>
          </div>

          {/* Edit Form */}
          <div className="md:col-span-2">
            <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100">
              <h3 className="text-lg font-bold text-gray-800 mb-6">Cập nhật thông tin</h3>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Họ và tên</label>
                    <input 
                      name="fullName" 
                      defaultValue={user.fullName}
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Số điện thoại</label>
                    <input 
                      name="phone" 
                      defaultValue={user.phone || ""}
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Lớp / Khối</label>
                    <input 
                      name="grade" 
                      defaultValue={user.grade || ""}
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Giới thiệu bản thân</label>
                  <textarea 
                    name="bio" 
                    defaultValue={user.bio || ""}
                    className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all h-32"
                    placeholder="Viết vài dòng giới thiệu về bạn..."
                  />
                </div>

                <div className="pt-4 flex justify-end">
                  <button 
                    type="submit"
                    className="bg-primary text-white px-8 py-3 rounded-xl font-bold hover:bg-[#5b4eb8] transition-colors flex items-center gap-2 shadow-lg shadow-primary/20"
                  >
                    <Save className="w-5 h-5" /> Lưu thay đổi
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
