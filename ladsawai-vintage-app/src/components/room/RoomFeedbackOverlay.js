'use client';

import React from 'react';
import { useRoom } from '@/context/RoomContext';
import { CheckCircle, AlertCircle, HelpCircle, X } from 'lucide-react';

export default function RoomFeedbackOverlay() {
  const { toastInfo, setToastInfo, confirmInfo } = useRoom();

  return (
    <>
      {/* Toast Notification */}
      {toastInfo && (
        <div
          className={`print:hidden fixed top-4 right-4 z-[9999] flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-sm max-w-md animate-pop-in ${
            toastInfo.isError
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {toastInfo.isError ? (
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
          ) : (
            <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
          )}
          <div className="flex-1">
            {toastInfo.title && <h4 className="font-extrabold text-xs">{toastInfo.title}</h4>}
            <p className="text-xs whitespace-pre-line font-medium">{toastInfo.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastInfo(null)}
            className="p-1 rounded-full hover:bg-black/5 text-gray-400 hover:text-gray-700 cursor-pointer shrink-0"
            title="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmInfo && (
        <div className="print:hidden fixed inset-0 z-[99999] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border-2 border-purple-800 overflow-hidden flex flex-col animate-pop-in">
            <div
              className={`px-5 py-3.5 flex items-center gap-2.5 text-white ${
                confirmInfo.isDanger ? 'bg-red-700' : 'bg-purple-900'
              }`}
            >
              {confirmInfo.isDanger ? (
                <AlertCircle className="w-5 h-5 text-amber-300 shrink-0" />
              ) : (
                <HelpCircle className="w-5 h-5 text-purple-200 shrink-0" />
              )}
              <h3 className="font-extrabold text-sm flex-1 truncate">{confirmInfo.title}</h3>
            </div>
            <div className="p-5 flex flex-col gap-4">
              <p className="text-xs font-bold text-gray-700 whitespace-pre-line leading-relaxed">
                {confirmInfo.message}
              </p>
              <div className="flex gap-2.5 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={confirmInfo.onCancel}
                  className="flex-1 min-h-[44px] py-2 rounded-xl font-bold text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                >
                  {confirmInfo.cancelText || 'ยกเลิก'}
                </button>
                <button
                  type="button"
                  onClick={confirmInfo.onConfirm}
                  className={`flex-1 min-h-[44px] py-2 rounded-xl font-extrabold text-xs text-white shadow cursor-pointer ${
                    confirmInfo.isDanger
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-purple-700 hover:bg-purple-800'
                  }`}
                >
                  {confirmInfo.confirmText || 'ยืนยัน'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
