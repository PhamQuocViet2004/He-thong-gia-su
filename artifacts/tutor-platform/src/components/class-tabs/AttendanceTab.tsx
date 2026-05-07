import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Check, X, Clock, Calendar as CalendarIcon, UserCheck, AlertCircle } from "lucide-react";
import { format } from "date-fns";

interface AttendanceTabProps {
  classId: number;
  isTeacher: boolean;
  students: any[];
}

const formatVNTime = (timestamp: any) => {
  if (!timestamp) return "";
  const date = typeof timestamp === 'number' ? new Date(timestamp) : new Date(timestamp);
  
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date);
};

export function AttendanceTab({ classId, isTeacher, students }: AttendanceTabProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [records, setRecords] = useState<Record<number, "present" | "absent" | "late">>({});
  const [notes, setNotes] = useState<Record<number, string>>({});

  const { data: attendanceHistory, isLoading } = useQuery({
    queryKey: ["/api/classes", classId, "attendance"],
    queryFn: async () => {
      const res = await fetch(`/api/classes/${classId}/attendance`, {
        headers: { "Authorization": `Bearer ${sessionStorage.getItem("token")}` }
      });
      return res.json();
    }
  });

  const handleMarkAttendance = async () => {
    if (Object.keys(records).length === 0) {
      toast({ variant: "destructive", title: "Lỗi", description: "Vui lòng chọn trạng thái điểm danh" });
      return;
    }

    setIsSubmitting(true);
    try {
      const attendanceRecords = Object.entries(records).map(([studentId, status]) => ({
        studentId: Number(studentId),
        status,
        note: notes[Number(studentId)] || ""
      }));

      const res = await fetch(`/api/classes/${classId}/attendance`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}`
        },
        body: JSON.stringify({ records: attendanceRecords })
      });

      if (!res.ok) throw new Error("Lỗi lưu điểm danh");

      toast({ title: "Thành công", description: "Đã lưu điểm danh buổi học này" });
      queryClient.invalidateQueries({ queryKey: ["/api/classes", classId, "attendance"] });
      setRecords({});
      setNotes({});
    } catch (e: any) {
      toast({ variant: "destructive", title: "Lỗi", description: e.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <div className="p-8 text-center text-gray-400">Đang tải lịch sử điểm danh...</div>;

  return (
    <div className="max-w-5xl mx-auto space-y-10 pb-20">
      {/* Teacher Marking Section */}
      {isTeacher && (
        <div className="bg-white rounded-[32px] border border-gray-100 shadow-xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-primary p-6 px-8 flex items-center justify-between">
            <h3 className="font-black text-white text-lg flex items-center gap-3">
              <UserCheck className="w-6 h-6" /> Điểm danh buổi học hôm nay
            </h3>
            <span className="text-primary-foreground/80 text-sm font-bold bg-white/10 px-4 py-1.5 rounded-full">
              {formatVNTime(new Date())}
            </span>
          </div>
          
          <div className="p-8">
            <div className="space-y-4">
              {students.map((student) => (
                <div key={student.id} className="flex flex-col md:flex-row md:items-center gap-4 p-5 bg-gray-50 rounded-2xl border border-gray-100 hover:border-primary/20 transition-all">
                  <div className="flex items-center gap-4 flex-1">
                    <img src={student.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${student.fullName}`} className="w-12 h-12 rounded-xl object-cover shadow-sm" alt="" />
                    <div>
                      <p className="font-black text-gray-800">{student.fullName}</p>
                      <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">{student.role === 'tutor' ? 'Sinh viên' : 'Học sinh'}</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button 
                      onClick={() => setRecords(prev => ({ ...prev, [student.id]: "present" }))}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${records[student.id] === "present" ? "bg-green-500 text-white shadow-lg shadow-green-100" : "bg-white text-gray-400 hover:bg-gray-100 border border-gray-100"}`}
                    >
                      <Check className="w-3.5 h-3.5" /> Có mặt
                    </button>
                    <button 
                      onClick={() => setRecords(prev => ({ ...prev, [student.id]: "absent" }))}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${records[student.id] === "absent" ? "bg-red-500 text-white shadow-lg shadow-red-100" : "bg-white text-gray-400 hover:bg-gray-100 border border-gray-100"}`}
                    >
                      <X className="w-3.5 h-3.5" /> Vắng mặt
                    </button>
                    <button 
                      onClick={() => setRecords(prev => ({ ...prev, [student.id]: "late" }))}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${records[student.id] === "late" ? "bg-amber-500 text-white shadow-lg shadow-amber-100" : "bg-white text-gray-400 hover:bg-gray-100 border border-gray-100"}`}
                    >
                      <Clock className="w-3.5 h-3.5" /> Đi muộn
                    </button>
                  </div>

                  <input 
                    placeholder="Ghi chú (nếu có)..."
                    value={notes[student.id] || ""}
                    onChange={(e) => setNotes(prev => ({ ...prev, [student.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] px-4 py-2.5 bg-white border border-gray-200 rounded-xl outline-none focus:border-primary text-sm font-medium transition-all"
                  />
                </div>
              ))}
            </div>

            <button 
              onClick={handleMarkAttendance}
              disabled={isSubmitting}
              className="mt-8 w-full py-4 bg-primary text-white rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl shadow-primary/20 hover:bg-[#5b4eb8] transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {isSubmitting ? "Đang lưu..." : "Lưu điểm danh buổi học này"}
            </button>
          </div>
        </div>
      )}

      {/* History Section */}
      <div className="space-y-6">
        <h3 className="font-black text-xl text-gray-800 flex items-center gap-3">
          <CalendarIcon className="w-6 h-6 text-primary" /> Lịch sử điểm danh
        </h3>

        {attendanceHistory?.length ? (
          <div className="grid grid-cols-1 gap-4">
            {attendanceHistory.map((row: any) => (
              <div key={row.id} className="bg-white p-6 rounded-[28px] border border-gray-100 shadow-sm flex items-center justify-between hover:shadow-md transition-all">
                <div className="flex items-center gap-6">
                  <div className="bg-gray-50 p-3 rounded-2xl text-center min-w-[80px]">
                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Ngày</p>
                    <p className="text-sm font-black text-gray-800">{formatVNTime(row.date)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <img src={row.student?.avatarUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${row.student?.fullName}`} className="w-10 h-10 rounded-xl object-cover" alt="" />
                    <div>
                      <p className="font-bold text-gray-800 text-sm">{row.student?.fullName}</p>
                      {row.note && <p className="text-xs text-gray-500 italic mt-0.5">"{row.note}"</p>}
                    </div>
                  </div>
                </div>

                <div className={`px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-widest ${
                  row.status === 'present' ? 'bg-green-100 text-green-600' :
                  row.status === 'absent' ? 'bg-red-100 text-red-600' :
                  'bg-amber-100 text-amber-600'
                }`}>
                  {row.status === 'present' ? 'Có mặt' : row.status === 'absent' ? 'Vắng mặt' : 'Đi muộn'}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-gray-50 border border-gray-100 border-dashed p-16 rounded-[40px] text-center">
            <AlertCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-400 font-bold">Chưa có dữ liệu điểm danh nào cho lớp này.</p>
          </div>
        )}
      </div>
    </div>
  );
}
