import { Layout } from "@/components/layout";
import { useGetSchedule } from "@workspace/api-client-react";
import { format, startOfWeek, addDays } from "date-fns";
import { vi } from "date-fns/locale";

export default function Schedule() {
  const { data: schedule, isLoading } = useGetSchedule();
  const today = new Date();
  const start = startOfWeek(today, { weekStartsOn: 1 });

  const days = Array.from({ length: 7 }).map((_, i) => addDays(start, i));

  return (
    <Layout title="Lịch học" subtitle="Thời khóa biểu tuần này">
      <div className="absolute inset-0 p-8 overflow-y-auto">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50">
            {days.map((day, i) => (
              <div key={i} className="p-4 text-center border-r last:border-r-0 border-gray-100">
                <p className="text-xs font-bold text-gray-500 uppercase mb-1">Thứ {i === 6 ? 'CN' : i + 2}</p>
                <p className={`text-lg font-bold ${format(day, 'dd/MM') === format(today, 'dd/MM') ? 'text-primary' : 'text-gray-800'}`}>
                  {format(day, 'dd/MM')}
                </p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 min-h-[500px]">
            {days.map((day, i) => {
              const dayItems = schedule?.filter(item => item.date === format(day, 'yyyy-MM-dd')) || [];
              return (
                <div key={i} className="border-r last:border-r-0 border-gray-100 p-2 bg-white relative">
                  {isLoading && <div className="absolute inset-2 bg-gray-50 rounded-lg animate-pulse" />}
                  {dayItems.map(item => (
                    <div 
                      key={item.id} 
                      className="bg-primary/10 border-l-4 border-primary p-3 rounded-r-lg mb-2 text-left"
                    >
                      <p className="text-xs font-bold text-primary mb-1">
                        {item.startTime.substring(0,5)} - {item.endTime.substring(0,5)}
                      </p>
                      <p className="text-sm font-bold text-gray-800 leading-tight mb-1">{item.class?.name}</p>
                      <p className="text-xs text-gray-500">{item.class?.subject?.name}</p>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Layout>
  );
}
