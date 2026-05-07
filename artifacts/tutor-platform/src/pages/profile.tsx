import { Layout } from "@/components/layout";
import { useAuth } from "@/lib/auth";
import { useUpdateUser, getGetMeQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { User, Mail, Phone, BookOpen, Save, Star } from "lucide-react";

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
          dob: formData.get("dob") as string,
          occupation: formData.get("occupation") as string,
          address: formData.get("address") as string,
          experience: formData.get("experience") as string,
          avatarUrl: (window as any)._pendingAvatar || user.avatarUrl,
          specialization: formData.get("specialization") as string,
        }
      });
      delete (window as any)._pendingAvatar;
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
                  <div className="flex justify-center h-9 items-center">
                    {user.rating ? (
                      <span className="text-3xl font-bold flex items-center gap-1">
                        {user.rating.toFixed(1)} <Star className="w-5 h-5 fill-current text-yellow-400" />
                      </span>
                    ) : (
                      <span className="text-sm font-medium bg-white/20 px-2 py-1 rounded">Chưa có</span>
                    )}
                  </div>
                  <p className="text-xs opacity-80 mt-2">Đánh giá</p>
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
                  <div className="md:col-span-2 bg-gray-50 p-6 rounded-2xl border border-gray-100 mb-4">
                    <div className="flex items-center gap-6">
                      <div className="relative group">
                        <img 
                          id="avatar-preview"
                          src={user.avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=6C5DD3&color=fff&size=100`} 
                          className="w-24 h-24 rounded-2xl object-cover border-4 border-white shadow-md transition-transform group-hover:scale-105"
                          alt="Avatar Preview"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-sm font-black text-gray-700 mb-2">Thay đổi ảnh đại diện</label>
                        <input 
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () => {
                                const preview = document.getElementById('avatar-preview') as HTMLImageElement;
                                if (preview) preview.src = reader.result as string;
                                (window as any)._pendingAvatar = reader.result;
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-black file:bg-primary/10 file:text-primary hover:file:bg-primary/20 cursor-pointer"
                        />
                        <p className="text-[10px] text-gray-400 mt-2 font-medium italic">Hỗ trợ: JPG, PNG, GIF. Kích thước tối đa 2MB.</p>
                      </div>
                    </div>
                  </div>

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
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Ngày sinh</label>
                    <input 
                      name="dob" 
                      type="date"
                      defaultValue={(user as any).dob || ""}
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Nghề nghiệp</label>
                    <input 
                      name="occupation" 
                      defaultValue={(user as any).occupation || ""}
                      placeholder="VD: Sinh viên, Giáo viên tự do..."
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Môn giảng dạy / Chuyên môn</label>
                    <input 
                      name="specialization" 
                      defaultValue={(user as any).specialization || ""}
                      placeholder="VD: Toán, Lý, Hóa, Tiếng Anh..."
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Kinh nghiệm giảng dạy</label>
                    <input 
                      name="experience" 
                      defaultValue={(user as any).experience || ""}
                      placeholder="VD: 5 năm kinh nghiệm dạy Toán cấp 2"
                      className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Nơi ở hiện tại</label>
                    <input 
                      name="address" 
                      defaultValue={(user as any).address || ""}
                      placeholder="VD: Quận 1, TP.HCM"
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
                    disabled={updateUser.isPending}
                    className="bg-primary text-white px-8 py-3 rounded-xl font-bold hover:bg-[#5b4eb8] transition-all flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {updateUser.isPending ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Đang lưu...
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" /> Lưu thay đổi
                      </>
                    )}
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
