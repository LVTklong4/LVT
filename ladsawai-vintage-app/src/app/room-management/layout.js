import { AuthAdminProvider } from '@/context/AuthAdminContext';
import { RoomProvider } from '@/context/RoomContext';
import DashboardAuthGuard from '@/components/dashboard/DashboardAuthGuard';
import RoomFeedbackOverlay from '@/components/room/RoomFeedbackOverlay';

export const metadata = {
  title: 'ระบบบริหารจัดการห้องเช่า | ตลาดนัดลาดสวายวินเทจ',
  description: 'ระบบจัดการห้องเช่าเพื่อทำการค้า สัญญาเช่า จดมิเตอร์น้ำไฟ และออกใบแจ้งหนี้ SCB'
};

export default function RoomManagementLayout({ children }) {
  return (
    <AuthAdminProvider>
      <DashboardAuthGuard>
        <RoomProvider>
          <div className="min-h-screen bg-slate-50 text-gray-900 font-sans antialiased selection:bg-purple-200 selection:text-purple-900">
            <RoomFeedbackOverlay />
            {children}
          </div>
        </RoomProvider>
      </DashboardAuthGuard>
    </AuthAdminProvider>
  );
}
