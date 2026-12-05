"use client";

import React from "react";
import { BookingProvider } from "@/context/BookingContext";
import { AuthAdminProvider } from "@/context/AuthAdminContext";
import { MonthlyBookingProvider } from "@/context/MonthlyBookingContext";
import { StorageProvider } from "@/context/StorageContext";
import { LineFriendshipProvider } from "@/context/LineFriendshipContext";
import LineFriendshipGuard from "@/components/booking/LineFriendshipGuard";
import KioskBookingLayout from "@/components/booking/KioskBookingLayout";

export default function KioskPage() {
  return (
    <AuthAdminProvider>
      <MonthlyBookingProvider>
        <BookingProvider>
          <StorageProvider>
            <LineFriendshipProvider>
              <LineFriendshipGuard>
                <KioskBookingLayout />
              </LineFriendshipGuard>
            </LineFriendshipProvider>
          </StorageProvider>
        </BookingProvider>
      </MonthlyBookingProvider>
    </AuthAdminProvider>
  );
}
