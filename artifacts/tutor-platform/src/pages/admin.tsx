import { Layout } from "@/components/layout";
import { useListUsers, useListSubjects, useCreateSubject, getListSubjectsQueryKey } from "@workspace/api-client-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { ShieldAlert, Search, Plus, UserCircle, Book } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function Admin() {
  const [search, setSearch] = useState("");
  const { data: users, isLoading: usersLoading } = useListUsers({ search });
  const { data: subjects } = useListSubjects();
  
  const createSubject = useCreateSubject();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isSubjOpen, setIsSubjOpen] = useState(false);

  const handleCreateSubject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createSubject.mutateAsync({
        data: {
          name: formData.get("name") as string,
          description: formData.get("description") as string,
        }
      });
      toast({ title: "Thành công", description: "Đã thêm môn học" });
      setIsSubjOpen(false);
      queryClient.invalidateQueries({ queryKey: getListSubjectsQueryKey() });
    } catch (err) {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể thêm môn học" });
    }
  };

  return (
    <Layout title="Quản trị hệ thống" subtitle="Quản lý người dùng và môn học (Admin Only)">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
          
          {/* User Management */}
          <div className="xl:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col h-[600px]">
              <div className="p-6 border-b border-gray-100 flex flex-col sm:flex-row justify-between gap-4 items-center bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center">
                    <UserCircle className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-lg text-gray-800">Tài khoản người dùng</h3>
                </div>
                <div className="relative w-full sm:w-64">
                  <input 
                    type="text" 
                    placeholder="Tìm kiếm..." 
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border rounded-xl text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                  />
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>
              
              <div className="flex-1 overflow-y-auto p-0">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100 sticky top-0">
                    <tr>
                      <th className="p-4 text-sm font-bold text-gray-600">Người dùng</th>
                      <th className="p-4 text-sm font-bold text-gray-600">Username</th>
                      <th className="p-4 text-sm font-bold text-gray-600">Vai trò</th>
                      <th className="p-4 text-sm font-bold text-gray-600">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersLoading ? (
                      <tr><td colSpan={4} className="p-4 text-center">Đang tải...</td></tr>
                    ) : users?.map(u => (
                      <tr key={u.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <img src={`https://ui-avatars.com/api/?name=${u.fullName}&background=random`} className="w-8 h-8 rounded-full" alt="" />
                            <div>
                              <p className="font-bold text-sm text-gray-800">{u.fullName}</p>
                              <p className="text-xs text-gray-500">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4 text-sm text-gray-600 font-mono">{u.username}</td>
                        <td className="p-4">
                          <span className={`px-2 py-1 text-[10px] font-bold rounded uppercase ${
                            u.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                            u.role === 'teacher' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-green-500"></span>
                            <span className="text-xs text-gray-600">Hoạt động</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Subject Management */}
          <div className="xl:col-span-1">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden h-[600px] flex flex-col">
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 text-orange-500 rounded-xl flex items-center justify-center">
                    <Book className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-lg text-gray-800">Danh mục Môn học</h3>
                </div>
                
                <Dialog open={isSubjOpen} onOpenChange={setIsSubjOpen}>
                  <DialogTrigger asChild>
                    <button className="p-2 bg-primary text-white rounded-lg hover:bg-[#5b4eb8]">
                      <Plus className="w-4 h-4" />
                    </button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Thêm môn học mới</DialogTitle></DialogHeader>
                    <form onSubmit={handleCreateSubject} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium mb-1">Tên môn học</label>
                        <input name="name" className="w-full p-2 border rounded-lg" required />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Mô tả</label>
                        <textarea name="description" className="w-full p-2 border rounded-lg" />
                      </div>
                      <button type="submit" className="w-full bg-primary text-white py-2 rounded-lg font-bold">Thêm</button>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {subjects?.map(s => (
                  <div key={s.id} className="p-4 border border-gray-100 rounded-xl bg-gray-50 flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-gray-800">{s.name}</h4>
                      {s.description && <p className="text-xs text-gray-500 mt-1">{s.description}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          
        </div>
      </div>
    </Layout>
  );
}
