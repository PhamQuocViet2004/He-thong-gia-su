import { Layout } from "@/components/layout";
import { useListNotifications, useMarkNotificationRead, getListNotificationsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Info, AlertCircle } from "lucide-react";
import { format } from "date-fns";

export default function Notifications() {
  const { data: notifications, isLoading } = useListNotifications();
  const markRead = useMarkNotificationRead();
  const queryClient = useQueryClient();

  const handleMarkRead = async (id: number) => {
    try {
      await markRead.mutateAsync({ id });
      queryClient.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <Layout title="Thông báo" subtitle="Cập nhật mới nhất">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {isLoading ? (
            <div className="p-4 space-y-4">
              {[1,2,3,4].map(i => <div key={i} className="h-20 bg-gray-50 rounded-xl animate-pulse" />)}
            </div>
          ) : notifications?.length ? (
            <div className="divide-y divide-gray-50">
              {notifications.map(notif => (
                <div 
                  key={notif.id} 
                  className={`p-6 flex gap-4 transition-colors ${notif.isRead ? 'opacity-70' : 'bg-primary/5 hover:bg-primary/10'}`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    notif.type === 'system' ? 'bg-gray-100 text-gray-600' :
                    notif.type.includes('match') ? 'bg-green-100 text-green-600' :
                    'bg-primary/20 text-primary'
                  }`}>
                    {notif.type === 'system' ? <Info className="w-5 h-5" /> : 
                     notif.type.includes('match') ? <Check className="w-5 h-5" /> : 
                     <Bell className="w-5 h-5" />}
                  </div>
                  <div className="flex-1">
                    <h4 className={`text-base ${!notif.isRead ? 'font-bold text-gray-900' : 'font-medium text-gray-800'}`}>
                      {notif.title}
                    </h4>
                    <p className="text-sm text-gray-600 mt-1">{notif.message}</p>
                    <p className="text-xs text-gray-400 mt-2">{format(new Date(notif.createdAt), "dd/MM/yyyy HH:mm")}</p>
                  </div>
                  {!notif.isRead && (
                    <button 
                      onClick={() => handleMarkRead(notif.id)}
                      className="text-xs font-bold text-primary hover:underline self-center shrink-0"
                    >
                      Đánh dấu đã đọc
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-20">
              <Bell className="w-16 h-16 text-gray-200 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-gray-800 mb-2">Không có thông báo</h3>
              <p className="text-gray-500">Bạn đã xem hết tất cả thông báo.</p>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
