import { Layout } from "@/components/layout";
import { useState, useEffect } from "react";
import { Star, MessageSquare, BookOpen, User } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { UserProfileModal } from "@/components/UserProfileModal";
import { format } from "date-fns";

interface Review {
  id: number;
  rating: number;
  comment: string;
  createdAt: string;
  reviewer: {
    fullName: string;
    avatarUrl: string;
  };
}

interface Teacher {
  id: number;
  fullName: string;
  avatarUrl: string;
  title: string;
  rating: number;
  reviewCount: number;
  reviews: Review[];
  bio: string;
  subjects: string[];
}

export default function Teachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetch("/api/teachers", {
      headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
    })
    .then(res => res.json())
    .then(data => {
      setTeachers(data);
      setIsLoading(false);
    })
    .catch(() => setIsLoading(false));
  }, []);

  return (
    <Layout title="Đội ngũ Giáo viên" subtitle="Xem đánh giá và thông tin các thầy cô">
      <div className="absolute inset-0 p-8 overflow-y-auto bg-gray-50/30">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teachers.map(t => (
              <div key={t.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4 mb-4">
                  <UserProfileModal user={t}>
                    <img 
                      src={t.avatarUrl || `https://ui-avatars.com/api/?name=${t.fullName}&background=random`} 
                      className="w-16 h-16 rounded-2xl object-cover shadow-sm hover:opacity-80 transition-opacity cursor-pointer"
                      alt={t.fullName}
                      title="Xem hồ sơ"
                    />
                  </UserProfileModal>
                  <div>
                    <h3 className="font-bold text-lg text-gray-800">{t.fullName}</h3>
                    <p className="text-sm text-primary font-medium">{t.title || "Giáo viên"}</p>
                    <div className="flex items-center gap-1 mt-1">
                      <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                      <span className="text-sm font-bold text-gray-700">{t.rating}</span>
                      <span className="text-xs text-gray-400">({t.reviewCount} đánh giá)</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <p className="text-sm text-gray-600 line-clamp-2 italic">"{t.bio || "Chưa có giới thiệu"}"</p>
                  <div className="flex flex-wrap gap-2">
                    {t.subjects?.map((s, idx) => (
                      <span key={idx} className="px-2 py-1 bg-gray-100 text-gray-600 text-[10px] font-bold rounded">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <Dialog>
                  <DialogTrigger asChild>
                    <button className="w-full py-2.5 bg-gray-50 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-100 transition-colors flex items-center justify-center gap-2">
                      <MessageSquare className="w-4 h-4" /> Xem đánh giá
                    </button>
                  </DialogTrigger>
                  <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
                    <DialogHeader>
                      <DialogTitle>Đánh giá về {t.fullName}</DialogTitle>
                    </DialogHeader>
                    <div className="flex-1 overflow-y-auto pr-2 mt-4 space-y-4">
                      {t.reviews.length > 0 ? t.reviews.map(r => (
                        <div key={r.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <img src={r.reviewer.avatarUrl} className="w-6 h-6 rounded-full" alt="" />
                              <span className="text-sm font-bold text-gray-700">{r.reviewer.fullName}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star key={i} className={`w-3 h-3 ${i < r.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'}`} />
                              ))}
                            </div>
                          </div>
                          <p className="text-sm text-gray-600 leading-relaxed">{r.comment}</p>
                          <p className="text-[10px] text-gray-400 mt-2">{format(new Date(r.createdAt), "dd/MM/yyyy HH:mm")}</p>
                        </div>
                      )) : (
                        <div className="text-center py-12">
                          <MessageSquare className="w-12 h-12 text-gray-200 mx-auto mb-2" />
                          <p className="text-gray-400">Chưa có đánh giá nào</p>
                        </div>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
