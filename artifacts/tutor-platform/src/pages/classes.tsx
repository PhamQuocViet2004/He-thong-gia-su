import { Layout } from "@/components/layout";
import { useListClasses } from "@workspace/api-client-react";
import { BookOpen, Calendar, Users, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { format } from "date-fns";

export default function Classes() {
  const { data: classes, isLoading } = useListClasses();

  return (
    <Layout title="Lớp học của tôi" subtitle="Danh sách các lớp học bạn đang tham gia">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-2xl h-48 animate-pulse border border-gray-100" />)}
          </div>
        ) : classes?.length ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {classes.map(cls => (
              <Link key={cls.id} href={`/classes/${cls.id}`}>
                <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:shadow-lg hover:border-primary/30 hover:-translate-y-1 transition-all cursor-pointer group flex flex-col h-full">
                  <div className="flex justify-between items-start mb-4">
                    <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      <BookOpen className="w-6 h-6" />
                    </div>
                    <span className={`px-3 py-1 text-xs font-bold rounded-lg uppercase ${
                      cls.status === 'ongoing' ? 'bg-green-100 text-green-700' :
                      cls.status === 'upcoming' ? 'bg-blue-100 text-blue-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {cls.status === 'ongoing' ? 'Đang học' : cls.status === 'upcoming' ? 'Sắp diễn ra' : 'Đã kết thúc'}
                    </span>
                  </div>
                  
                  <h3 className="font-bold text-xl text-gray-800 mb-1">{cls.name}</h3>
                  <p className="text-sm text-gray-500 mb-4">{cls.subject?.name}</p>
                  
                  <div className="space-y-2 mt-auto">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Users className="w-4 h-4 text-gray-400" />
                      <span>GV: <span className="font-medium text-gray-800">{cls.teacher?.fullName}</span></span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>Lịch: {cls.schedule || "Chưa có"}</span>
                    </div>
                  </div>
                  
                  <div className="mt-6 pt-4 border-t border-gray-50 flex justify-between items-center text-sm font-bold text-primary group-hover:text-[#5b4eb8]">
                    <span>Xem chi tiết</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 shadow-sm">
            <BookOpen className="w-16 h-16 text-gray-200 mx-auto mb-4" />
            <h3 className="text-xl font-bold text-gray-800 mb-2">Bạn chưa tham gia lớp học nào</h3>
            <p className="text-gray-500 mb-6">Hãy tìm kiếm giáo viên và kết nối để bắt đầu học tập.</p>
            <Link href="/marketplace">
              <button className="bg-primary text-white px-6 py-3 rounded-xl font-bold hover:bg-[#5b4eb8] transition-colors shadow-lg shadow-primary/20">
                Tìm lớp học ngay
              </button>
            </Link>
          </div>
        )}
      </div>
    </Layout>
  );
}
