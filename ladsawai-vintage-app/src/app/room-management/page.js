'use client';

import React, { useState } from 'react';
import RoomTopBar from '@/components/room/RoomTopBar';
import RoomGrid from '@/components/room/RoomGrid';
import RoomAddEditModal from '@/components/room/RoomAddEditModal';

export default function RoomManagementPage() {
  const [isAddRoomOpen, setIsAddRoomOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Dedicated Room PMS Top Bar */}
      <RoomTopBar onOpenAddRoom={() => setIsAddRoomOpen(true)} />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <RoomGrid />
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-4 px-6 text-center text-xs text-gray-500">
        ระบบบริหารจัดการห้องเช่า (52/34-01 ถึง 52/34-15) • ตลาดนัดลาดสวายวินเทจ • บัญชีรับชำระ ธนาคารไทยพาณิชย์ (SCB) 429-233518-4
      </footer>

      {/* Add Room Modal */}
      <RoomAddEditModal
        isOpen={isAddRoomOpen}
        onClose={() => setIsAddRoomOpen(false)}
        editRoom={null}
      />
    </div>
  );
}
