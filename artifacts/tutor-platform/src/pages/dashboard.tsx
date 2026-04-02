import { Layout } from "@/components/layout";
import { 
  useGetDashboardStats, 
  useGetUpcomingClasses, 
  useGetRecentActivity 
} from "@workspace/api-client-react";
import { BookOpen, Users, MessageSquare, FileText, Activity } from "lucide-react";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useGetDashboardStats();
  const { data: classes, isLoading: classesLoading } = useGetUpcomingClasses();
  const { data: activities, isLoading: activitiesLoading } = useGetRecentActivity();

  return (
    <Layout title="Tổng quan" subtitle="Hệ thống quản lý học tập trực tuyến">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard 
            icon={BookOpen} 
            title="Tổng số lớp" 
            value={stats?.totalClasses || 0} 
            color="bg-blue-100 text-blue-600" 
            hoverColor="group-hover:bg-blue-600 group-hover:text-white"
            isLoading={statsLoading}
          />
          <StatCard 
            icon={Users} 
            title="Kết nối đang chờ" 
            value={stats?.activeMatches || 0} 
            color="bg-orange-100 text-orange-600" 
            hoverColor="group-hover:bg-orange-600 group-hover:text-white"
            isLoading={statsLoading}
          />
          <StatCard 
            icon={MessageSquare} 
            title="Tin nhắn mới" 
            value={stats?.totalMessages || 0} 
            color="bg-green-100 text-green-600" 
            hoverColor="group-hover:bg-green-600 group-hover:text-white"
            isLoading={statsLoading}
          />
          <StatCard 
            icon={FileText} 
            title="Tài liệu" 
            value={stats?.totalDocuments || 0} 
            color="bg-purple-100 text-purple-600" 
            hoverColor="group-hover:bg-purple-600 group-hover:text-white"
            isLoading={statsLoading}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Upcoming Classes */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-lg text-gray-800">Lớp học sắp tới</h3>
              <Link href="/classes">
                <span className="text-sm font-medium text-primary hover:underline cursor-pointer">Xem tất cả</span>
              </Link>
            </div>
            
            {classesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1,2,3,4].map(i => <div key={i} className="bg-white rounded-2xl h-32 animate-pulse" />)}
              </div>
            ) : classes?.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {classes.map(cls => (
                  <Link key={cls.id} href={`/classes/${cls.id}`}>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-lg hover:-translate-y-1 transition-all cursor-pointer group">
                      <div className="flex justify-between items-start mb-4">
                        <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center text-xl group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          <BookOpen />
                        </div>
                        <span className="px-2 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-lg uppercase">
                          Sắp diễn ra
                        </span>
                      </div>
                      <h4 className="font-bold text-gray-800 text-lg mb-1">{cls.name}</h4>
                      <p className="text-sm text-gray-500 mb-2">GV: {cls.teacher?.fullName}</p>
                      <div className="flex items-center gap-2 text-xs font-medium text-gray-600 bg-gray-50 p-2 rounded-lg">
                        <span className="w-2 h-2 rounded-full bg-primary"></span>
                        {cls.startTime ? format(new Date(cls.startTime), "HH:mm, dd/MM/yyyy") : "Chưa có lịch"}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-8 text-center border border-gray-100">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                  <BookOpen className="w-8 h-8" />
                </div>
                <h4 className="text-gray-800 font-bold mb-1">Không có lớp học sắp tới</h4>
                <p className="text-sm text-gray-500">Bạn hiện không có lớp học nào trong thời gian này.</p>
              </div>
            )}
          </div>

          {/* Activity Feed */}
          <div>
            <h3 className="font-bold text-lg text-gray-800 mb-4">Hoạt động gần đây</h3>
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
              {activitiesLoading ? (
                <div className="space-y-4">
                  {[1,2,3].map(i => <div key={i} className="h-12 bg-gray-100 animate-pulse rounded-xl" />)}
                </div>
              ) : activities?.length ? (
                <div className="space-y-6">
                  {activities.map(activity => (
                    <div key={activity.id} className="flex gap-4">
                      <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0 text-gray-500">
                        <Activity className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-sm text-gray-800 font-medium">{activity.title}</p>
                        {activity.description && <p className="text-xs text-gray-500 mt-1">{activity.description}</p>}
                        <p className="text-xs text-gray-400 mt-1">
                          {format(new Date(activity.createdAt), "dd/MM/yyyy HH:mm")}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-gray-500 text-sm">
                  Chưa có hoạt động nào gần đây.
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </Layout>
  );
}

function StatCard({ icon: Icon, title, value, color, hoverColor, isLoading }: any) {
  return (
    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 group transition-all">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-gray-500 mb-1">{title}</p>
          {isLoading ? (
            <div className="h-8 w-16 bg-gray-100 animate-pulse rounded" />
          ) : (
            <h3 className="text-3xl font-bold text-gray-800">{value}</h3>
          )}
        </div>
        <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center text-xl ${hoverColor} transition-colors`}>
          <Icon className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
}
