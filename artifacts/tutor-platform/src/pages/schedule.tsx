import { Layout } from "@/components/layout";
import { useGetSchedule } from "@workspace/api-client-react";
import { format, startOfWeek, addDays, parseISO, isSameDay, getHours } from "date-fns";
import { vi } from "date-fns/locale";
import { useAuth } from "@/lib/auth";
import { useState, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { CalendarClock, Clock, User, BookOpen, Printer, Calendar, Sun, Sunrise, Moon } from "lucide-react";

type SessionType = "sáng" | "chiều" | "tối";

export default function Schedule() {
  const { data: schedule, isLoading } = useGetSchedule();
  const { user } = useAuth();
  const { toast } = useToast();
  const [currentWeekStart, setCurrentWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }));

  const days = useMemo(() => Array.from({ length: 7 }).map((_, i) => addDays(currentWeekStart, i)), [currentWeekStart]);
  const today = new Date();

  const sessions: { type: SessionType; label: string; icon: any; color: string }[] = [
    { type: "sáng", label: "Sáng", icon: Sunrise, color: "text-orange-500" },
    { type: "chiều", label: "Chiều", icon: Sun, color: "text-blue-500" },
    { type: "tối", label: "Tối", icon: Moon, color: "text-purple-600" },
  ];

  const weekOptions = useMemo(() => {
    const base = startOfWeek(new Date(), { weekStartsOn: 1 });
    return Array.from({ length: 21 }).map((_, i) => {
      const start = addDays(base, (i - 10) * 7);
      const end = addDays(start, 6);
      return {
        label: `Tuần ${format(start, "dd/MM")} - ${format(end, "dd/MM/yyyy")}`,
        value: start.toISOString(),
      };
    });
  }, []);

  const [requestModal, setRequestModal] = useState<{ open: boolean; classId?: number; className?: string }>({ open: false });

  const handleRequestSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!requestModal.classId) return;
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/classes/${requestModal.classId}/schedule-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${sessionStorage.getItem("token")}` },
        body: JSON.stringify({ newSchedule: fd.get("newSchedule"), reason: fd.get("reason") })
      });
      if (!res.ok) throw new Error();
      toast({ title: "Thành công", description: "Đã gửi yêu cầu đổi lịch đến Admin" });
      setRequestModal({ open: false });
    } catch {
      toast({ variant: "destructive", title: "Lỗi", description: "Không thể gửi yêu cầu" });
    }
  };

  const getProcessedItems = (item: any, dayIdx: number, session: SessionType) => {
    const rawSchedule = (item.class?.schedule || "");
    const scheduleText = rawSchedule.trim();
    const startTime = item.startTime ? parseISO(item.startTime) : new Date();
    const day = days[dayIdx];

    if (scheduleText.length > 0) {
      // 1. Tách chuỗi theo dấu chấm phẩy (;), xuống dòng (\n)
      let segments = scheduleText.split(/[;\n]+/).map((s: string) => s.trim()).filter(Boolean);

      // Nếu chỉ có 1 đoạn nhưng có nhiều mốc sáng/chiều/tối
      if (segments.length === 1 && /(?=sáng|chiều|tối)/i.test(segments[0])) {
        const parts = segments[0].split(/(?=sáng|chiều|tối)/gi).map((s: string) => s.trim()).filter(Boolean);
        if (parts.length > 1) segments = parts;
      }

      // Tách tiếp nếu trong 1 đoạn có nhiều cặp thứ + giờ e.g. "T3 (14h-16h), T5 (18h-20h)"
      const refinedSegments: string[] = [];
      for (const seg of segments) {
        const parenCount = (seg.match(/\([^)]+\)/g) || []).length;
        if (parenCount > 1) {
          const sub = seg.split(/,\s*(?=(?:thứ\s*[2-7]|t[2-7]|chủ\s*nhật|cn)\b)/gi).map((s: string) => s.trim()).filter(Boolean);
          refinedSegments.push(...sub);
        } else {
          refinedSegments.push(seg);
        }
      }

      const matchingItems: any[] = [];

      for (const segment of refinedSegments) {
        const cleanSeg = segment.toLowerCase().replace(/\s+/g, ' ');

        // Tìm các thứ trong đoạn này
        const matchedDays = new Set<number>();
        if (/\b(?:cn|chủ\s*nhật|chu\s*nhat)\b/i.test(cleanSeg)) {
          matchedDays.add(6); // Chủ nhật
        }
        const dayMatches = cleanSeg.matchAll(/(?:thứ|thu|t)\s*([2-7])/gi);
        for (const m of dayMatches) {
          matchedDays.add(parseInt(m[1]) - 2);
        }
        if (matchedDays.size > 0) {
          const extraDays = cleanSeg.matchAll(/,\s*([2-7])\b/g);
          for (const m of extraDays) {
            matchedDays.add(parseInt(m[1]) - 2);
          }
        }

        // Nếu ngày hiện tại (dayIdx) không có trong đoạn này, bỏ qua
        if (!matchedDays.has(dayIdx)) continue;

        // Trích xuất khung giờ hiển thị e.g. "14h-16h", "14:00 - 16:00"
        let displayTime = '';
        const parenMatch = segment.match(/\(([^)]+)\)/);
        if (parenMatch) {
          displayTime = parenMatch[1].trim();
        } else {
          const timeMatch = segment.match(/(\d{1,2}(?:[h:]\d{0,2})?\s*-\s*\d{1,2}(?:[h:]\d{0,2})?)/i);
          if (timeMatch) {
            displayTime = timeMatch[1].trim();
          } else {
            displayTime = segment
              .replace(/t[2-7]|thứ\s*[2-7]|chủ\s*nhật|cn|sáng|chiều|tối|và/gi, '')
              .replace(/[\(\)]/g, '')
              .trim();
          }
        }

        // Xác định buổi: sáng / chiều / tối
        let itemSession: SessionType | null = null;
        if (/\bsáng\b/i.test(cleanSeg)) itemSession = 'sáng';
        else if (/\bchiều\b|\bchieu\b/i.test(cleanSeg)) itemSession = 'chiều';
        else if (/\btối\b|\btoi\b/i.test(cleanSeg)) itemSession = 'tối';

        // Nếu người dùng không ghi chữ "sáng/chiều/tối", tự động bóc tách từ số giờ (VD: 14h -> chiều, 18h -> tối)
        if (!itemSession && displayTime) {
          const hourMatch = displayTime.match(/^(\d{1,2})/);
          if (hourMatch) {
            const h = parseInt(hourMatch[1]);
            if (h >= 4 && h < 12) itemSession = 'sáng';
            else if (h >= 12 && h < 18) itemSession = 'chiều';
            else if (h >= 18 || h < 4) itemSession = 'tối';
            else if (h >= 1 && h <= 5) itemSession = 'chiều';
          }
        }

        if (!itemSession) itemSession = 'sáng';

        if (itemSession === session) {
          matchingItems.push({
            ...item,
            displayTime:
              displayTime ||
              `${format(startTime, 'HH:mm')} - ${format(
                item.endTime ? parseISO(item.endTime) : startTime,
                'HH:mm'
              )}`,
          });
        }
      }

      if (matchingItems.length > 0) return matchingItems;
    }

    // Fallback nếu không có mô tả (chỉ hiện đúng ngày start)
    if (isSameDay(startTime, day)) {
      const hour = getHours(startTime);
      let itemSession: SessionType = "sáng";
      if (hour >= 12 && hour < 18) itemSession = "chiều";
      else if (hour >= 18 || hour < 4) itemSession = "tối";
      
      if (itemSession === session) {
        return [{ ...item, displayTime: `${format(startTime, "HH:mm")} - ${format(item.endTime ? parseISO(item.endTime) : startTime, "HH:mm")}` }];
      }
    }

    return [];
  };

  return (
    <Layout title="Lịch học" subtitle="Thời khóa biểu chi tiết Sáng - Chiều - Tối">
      <div className="absolute inset-0 p-8 overflow-y-auto bg-gray-50/50">
        <div className="max-w-full mx-auto space-y-6">
          
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm print:hidden">
            <div className="flex items-center gap-4 w-full md:w-auto">
              <div className="relative flex-1 md:flex-none">
                <select 
                  value={currentWeekStart.toISOString()}
                  onChange={(e) => setCurrentWeekStart(new Date(e.target.value))}
                  className="w-full md:w-[320px] pl-12 pr-4 py-3 bg-gray-50 border-0 rounded-2xl font-bold text-gray-700 appearance-none focus:ring-2 focus:ring-primary outline-none transition-all cursor-pointer"
                >
                  {weekOptions.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <Calendar className="w-5 h-5 text-primary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
              <button 
                onClick={() => setCurrentWeekStart(startOfWeek(new Date(), { weekStartsOn: 1 }))}
                className="hidden md:block px-6 py-3 text-sm font-black text-primary bg-primary/5 rounded-2xl hover:bg-primary/10 transition-all uppercase tracking-wider"
              >
                Hôm nay
              </button>
            </div>
            <button onClick={() => window.print()} className="flex items-center gap-2 px-8 py-3.5 bg-gray-900 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-gray-800 transition-all shadow-lg shadow-gray-200">
              <Printer className="w-4 h-4" /> In lịch học
            </button>
          </div>

          <div className="bg-white rounded-[40px] shadow-2xl shadow-gray-200/50 border border-gray-100 overflow-hidden">
            <div className="grid grid-cols-[100px_repeat(7,1fr)] border-b border-gray-100 bg-white">
              <div className="p-6 bg-gray-50/50 border-r border-gray-100 flex items-center justify-center">
                <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">BUỔI</span>
              </div>
              {days.map((day, i) => (
                <div key={i} className={`p-6 text-center border-r last:border-r-0 border-gray-100 ${isSameDay(day, today) ? 'bg-primary/5' : ''}`}>
                  <p className={`text-[10px] font-black uppercase tracking-[0.2em] mb-2 ${isSameDay(day, today) ? 'text-primary' : 'text-gray-400'}`}>
                    Thứ {i === 6 ? 'CN' : i + 2}
                  </p>
                  <div className="flex flex-col items-center">
                    <span className={`text-2xl font-black ${isSameDay(day, today) ? 'text-primary' : 'text-gray-800'}`}>
                      {format(day, 'dd')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="divide-y divide-gray-100">
              {sessions.map((session) => (
                <div key={session.type} className="grid grid-cols-[100px_repeat(7,1fr)] group">
                  <div className="p-4 border-r border-gray-100 bg-gray-50/30 flex flex-col items-center justify-center gap-2">
                    <session.icon className={`w-6 h-6 ${session.color}`} />
                    <span className={`text-xs font-black uppercase tracking-widest ${session.color}`}>{session.label}</span>
                  </div>

                  {days.map((day, dayIdx) => {
                    const matchedItems = schedule?.flatMap(item => getProcessedItems(item, dayIdx, session.type)) || [];
                    
                    return (
                      <div key={dayIdx} className={`p-3 border-r last:border-r-0 border-gray-100 min-h-[160px] ${isSameDay(day, today) ? 'bg-primary/[0.01]' : 'group-hover:bg-gray-50/30'} transition-colors`}>
                        {matchedItems.map((item, idx) => (
                          <div 
                            key={`${item.id}-${idx}`} 
                            className="bg-white p-4 rounded-[24px] border border-gray-100 shadow-sm hover:shadow-xl hover:shadow-primary/10 transition-all mb-3 last:mb-0 group/card relative overflow-hidden"
                          >
                            <div className="absolute top-0 left-0 w-full h-1 bg-primary/10 group-hover/card:bg-primary" />
                            <div className="space-y-3">
                              <span className="text-[10px] font-black text-primary bg-primary/10 px-3 py-1 rounded-full uppercase tracking-widest flex items-center gap-1.5 w-fit">
                                <Clock className="w-3 h-3" />
                                {item.displayTime}
                              </span>
                              
                              <h5 className="text-[13px] font-black leading-tight text-gray-800 uppercase tracking-tight line-clamp-2">
                                {item.class?.name}
                              </h5>

                              <div className="space-y-1.5 pt-2 border-t border-gray-50">
                                <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500">
                                  <User className="w-3 h-3 text-primary/60" />
                                  <span className="line-clamp-1">{item.class?.teacher?.fullName}</span>
                                </div>
                                <div className="flex items-center gap-2 text-[10px] font-bold text-gray-500">
                                  <BookOpen className="w-3 h-3 text-primary/60" />
                                  <span className="line-clamp-1">{item.class?.subject?.name}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Dialog open={requestModal.open} onOpenChange={(open) => setRequestModal(prev => ({ ...prev, open }))}>
        <DialogContent className="rounded-[32px] border-0 shadow-2xl p-8">
          <DialogHeader>
            <DialogTitle className="text-2xl font-black text-gray-800 flex items-center gap-3">
              <CalendarClock className="w-8 h-8 text-primary" />
              Đề xuất đổi lịch học
            </DialogTitle>
          </DialogHeader>
          <div className="bg-primary/5 p-4 rounded-2xl mb-4">
            <p className="text-xs font-black text-primary uppercase tracking-widest mb-1">Đang chọn lớp</p>
            <p className="text-lg font-bold text-gray-700">{requestModal.className}</p>
          </div>
          <form onSubmit={handleRequestSubmit} className="space-y-6">
            <div className="space-y-2">
              <label className="block text-[11px] font-black text-gray-400 uppercase tracking-[0.2em]">Lịch học mong muốn</label>
              <input name="newSchedule" className="w-full p-4 bg-gray-50 border-2 border-transparent rounded-2xl outline-none focus:border-primary focus:bg-white transition-all font-bold text-gray-700" placeholder="VD: Sáng T6 (8h-10h), Chiều CN (14h-16h)" required />
            </div>
            <div className="space-y-2">
              <label className="block text-[11px] font-black text-gray-400 uppercase tracking-[0.2em]">Lý do thay đổi</label>
              <textarea name="reason" className="w-full p-4 bg-gray-50 border-2 border-transparent rounded-2xl outline-none focus:border-primary focus:bg-white transition-all h-32 font-medium text-gray-600" placeholder="Lý do cụ thể..." />
            </div>
            <div className="flex gap-4 pt-4">
              <button type="button" onClick={() => setRequestModal({ open: false })} className="flex-1 py-4 bg-gray-100 text-gray-500 rounded-2xl font-black uppercase tracking-widest hover:bg-gray-200 transition-all">Hủy</button>
              <button type="submit" className="flex-1 py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-primary/30 hover:bg-[#5b4eb8] transition-all">Gửi đề xuất</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
