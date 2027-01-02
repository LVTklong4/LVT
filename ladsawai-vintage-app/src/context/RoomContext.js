'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { BANK_ACCOUNTS } from '@/config/bankConfig';
import { DEFAULT_ROOM_WATER_RATE, DEFAULT_ROOM_ELEC_RATE } from '@/config/roomRatesConfig';
import {
  fetchLifecycleRoomData,
  insertRoomPaymentRecord,
  createRoomReservationRecord,
  updateRoomReservationStatus,
  insertMoveOutSettlementRecord,
  deleteRoomPaymentAndRevert,
  resetRoomMonthBillingRecords
} from '@/services/room/roomLifecycleService';

const RoomContext = createContext(null);

const STORAGE_KEYS = {
  ROOMS: 'lvt_pms_rooms',
  CONTRACTS: 'lvt_pms_contracts',
  METER_READINGS: 'lvt_pms_meter_readings',
  INVOICES: 'lvt_pms_invoices'
};

// Safe UUID generator that works in both HTTPS and non-HTTPS LAN environments
const generateSafeId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export function RoomProvider({ children }) {
  const [rooms, setRooms] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [meterReadings, setMeterReadings] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [roomPayments, setRoomPayments] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [moveOutSettlements, setMoveOutSettlements] = useState([]);
  const [contractAlertLogs, setContractAlertLogs] = useState([]);
  const [alertsExpanded, setAlertsExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [toastInfo, setToastInfo] = useState(null);
  const [confirmInfo, setConfirmInfo] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, title = 'แจ้งเตือน', isError = false) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastInfo({ message, title, isError });
    toastTimerRef.current = setTimeout(() => setToastInfo(null), 4000);
  }, []);

  const showConfirm = useCallback(({ title = 'ยืนยันการทำรายการ', message, confirmText = 'ยืนยัน', cancelText = 'ยกเลิก', isDanger = false }) => {
    return new Promise((resolve) => {
      setConfirmInfo({
        title,
        message,
        confirmText,
        cancelText,
        isDanger,
        onConfirm: () => {
          setConfirmInfo(null);
          resolve(true);
        },
        onCancel: () => {
          setConfirmInfo(null);
          resolve(false);
        }
      });
    });
  }, []);
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  });

  // --- Helpers for LocalStorage Fallback ---
  const getLocal = (key) => {
    if (typeof window === 'undefined') return [];
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn(`Error reading ${key} from localStorage:`, e);
      return [];
    }
  };

  const setLocal = (key, val) => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {
      console.warn(`Error writing ${key} to localStorage:`, e);
    }
  };

  // --- Fetch All Data (Supabase Single Source of Truth — No Mock Fallback) ---
  const fetchAllRoomData = useCallback(async () => {
    setLoading(true);
    try {
      const meterColsFull = 'id, room_id, contract_id, billing_month, reading_date, prev_water, curr_water, used_water, water_rate, water_amount, prev_elec, curr_elec, used_elec, elec_rate, elec_amount, meter_photo_url, water_photo_url, elec_photo_url, recorded_by, created_at';
      const meterColsFallback = 'id, room_id, contract_id, billing_month, reading_date, prev_water, curr_water, used_water, water_rate, water_amount, prev_elec, curr_elec, used_elec, elec_rate, elec_amount, meter_photo_url, recorded_by, created_at';

      const [roomsRes, contractsRes, metersResInitial, invoicesRes, alertsRes, lifecycleData] = await Promise.all([
        supabase.from('rooms').select('id, room_no, floor, building, container_size, room_type, rent_price, water_rate, elec_rate, status, note, created_at, updated_at').order('room_no', { ascending: true }),
        supabase.from('room_contracts').select('*').order('created_at', { ascending: false }),
        supabase.from('room_meter_readings').select(meterColsFull).order('reading_date', { ascending: false }),
        supabase.from('room_invoices').select('id, invoice_no, room_id, contract_id, billing_month, issue_date, due_date, rent_amount, water_amount, elec_amount, common_fee, other_fees, discount, total_amount, paid_amount, payment_status, payment_method, payment_date, bank_account, note, created_at, updated_at').order('created_at', { ascending: false }),
        supabase.from('room_contract_alert_logs').select('id, contract_id, room_id, milestone_days, channel, notified_by, note, notified_at').order('notified_at', { ascending: false }),
        fetchLifecycleRoomData()
      ]);

      let metersRes = metersResInitial;
      if (metersRes.error && /column|does not exist|42703/i.test(String(metersRes.error.message || ''))) {
        metersRes = await supabase.from('room_meter_readings').select(meterColsFallback).order('reading_date', { ascending: false });
      }

      if (roomsRes.error) console.error('Error fetching rooms:', roomsRes.error.message);
      if (contractsRes.error) console.error('Error fetching room_contracts:', contractsRes.error.message);
      if (metersRes.error) console.error('Error fetching room_meter_readings:', metersRes.error.message);
      if (invoicesRes.error) console.error('Error fetching room_invoices:', invoicesRes.error.message);

      setRooms(roomsRes.data || []);
      setContracts(contractsRes.data || []);
      setMeterReadings(metersRes.data || []);
      setInvoices(invoicesRes.data || []);
      setRoomPayments(lifecycleData?.roomPayments || []);
      setReservations(lifecycleData?.reservations || []);
      setMoveOutSettlements(lifecycleData?.moveOutSettlements || []);
      setContractAlertLogs(!alertsRes.error && alertsRes.data ? alertsRes.data : []);
    } catch (err) {
      console.error('Error fetching room PMS data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllRoomData();
  }, [fetchAllRoomData]);

  // --- Room Actions ---
  const createRoom = async (roomData) => {
    const size = roomData.container_size || (roomData.room_no >= '52/34-09' ? '6 เมตร' : '3 เมตร');
    const newRoom = {
      id: generateSafeId(),
      room_no: roomData.room_no.trim(),
      floor: parseInt(roomData.floor, 10) || 1,
      building: roomData.building || 'ตลาดนัดลาดสวายวินเทจ',
      container_size: size,
      room_type: roomData.room_type || `ห้องเช่าขนาด ${size}`,
      rent_price: parseFloat(roomData.rent_price) || 0,
      water_rate: Number.isFinite(parseFloat(roomData.water_rate)) ? parseFloat(roomData.water_rate) : DEFAULT_ROOM_WATER_RATE,
      elec_rate: Number.isFinite(parseFloat(roomData.elec_rate)) ? parseFloat(roomData.elec_rate) : DEFAULT_ROOM_ELEC_RATE,
      status: roomData.status || 'available',
      note: roomData.note || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await supabase.from('rooms').insert([newRoom]).select();
    if (error) {
      throw new Error(`เพิ่มห้องเช่าลงฐานข้อมูลไม่สำเร็จ: ${error.message}`);
    }
    const saved = data && data[0] ? data[0] : newRoom;
    setRooms(prev => {
      const next = [...prev, saved].sort((a, b) => a.room_no.localeCompare(b.room_no));
      setLocal(STORAGE_KEYS.ROOMS, next);
      return next;
    });
    return { success: true, room: saved };
  };

  const updateRoom = async (id, roomData) => {
    const updated = {
      ...roomData,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('rooms').update(updated).eq('id', id);
    if (error) {
      throw new Error(`อัปเดตข้อมูลห้องเช่าไม่สำเร็จ: ${error.message}`);
    }

    setRooms(prev => {
      const next = prev.map(r => r.id === id ? { ...r, ...updated } : r);
      setLocal(STORAGE_KEYS.ROOMS, next);
      return next;
    });
    return { success: true };
  };

  const updateAllRoomUtilityRates = async ({ waterRate, elecRate, applyToActiveContracts = true }) => {
    const w = Number(waterRate);
    const el = Number(elecRate);
    const nowIso = new Date().toISOString();

    const roomIds = (rooms || []).map(r => r.id).filter(Boolean);
    if (roomIds.length > 0) {
      const { error: roomErr } = await supabase
        .from('rooms')
        .update({ water_rate: w, elec_rate: el, updated_at: nowIso })
        .in('id', roomIds);
      if (roomErr) {
        throw new Error(`อัปเดตค่าน้ำ-ค่าไฟของห้องเช่าไม่สำเร็จ: ${roomErr.message}`);
      }
    }

    if (applyToActiveContracts) {
      const activeIds = (contracts || []).filter(c => c.status === 'active').map(c => c.id).filter(Boolean);
      if (activeIds.length > 0) {
        const { error: conErr } = await supabase
          .from('room_contracts')
          .update({ water_rate: w, elec_rate: el, updated_at: nowIso })
          .in('id', activeIds);
        if (conErr) {
          throw new Error(`อัปเดตค่าน้ำ-ค่าไฟในสัญญาเช่าไม่สำเร็จ: ${conErr.message}`);
        }
      }
    }

    await fetchAllRoomData();
    return { success: true };
  };

  const deleteRoom = async (id) => {
    try {
      const { error } = await supabase.from('rooms').delete().eq('id', id);
      if (error) throw error;
    } catch (e) {
      console.warn('Falling back to local storage for deleteRoom:', e.message);
    }

    setRooms(prev => {
      const next = prev.filter(r => r.id !== id);
      setLocal(STORAGE_KEYS.ROOMS, next);
      return next;
    });
    return { success: true };
  };

  // --- Contract Actions ---
  const createContract = async (contractData) => {
    const contractNo = `RC-${contractData.start_date.replace(/-/g, '').slice(0, 6)}-${contractData.room_no.replace('/', '_')}`;
    const newContract = {
      id: generateSafeId(),
      contract_no: contractNo,
      room_id: contractData.room_id,
      room_no: contractData.room_no,
      container_size: contractData.container_size || '3 เมตร',
      citizen_id: String(contractData.citizen_id || '').replace(/\D/g, ''),
      tenant_name: contractData.tenant_name.trim(),
      business_type: contractData.business_type || 'ค้าขายทั่วไป',
      phone: contractData.phone.trim(),
      address: contractData.address || '',
      id_card_photo_url: contractData.id_card_photo_url || null,
      start_date: contractData.start_date,
      end_date: contractData.end_date || null,
      rent_amount: parseFloat(contractData.rent_amount) || 0,
      deposit_amount: parseFloat(contractData.deposit_amount) || 0,
      advance_rent: parseFloat(contractData.advance_rent) || 0,
      water_rate: Number.isFinite(parseFloat(contractData.water_rate)) ? parseFloat(contractData.water_rate) : DEFAULT_ROOM_WATER_RATE,
      elec_rate: Number.isFinite(parseFloat(contractData.elec_rate)) ? parseFloat(contractData.elec_rate) : DEFAULT_ROOM_ELEC_RATE,
      init_water_meter: parseFloat(contractData.init_water_meter) || 0,
      init_elec_meter: parseFloat(contractData.init_elec_meter) || 0,
      status: 'active',
      special_terms: contractData.special_terms || '',
      created_by: contractData.created_by || 'Admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const existingId = contractData.existing_contract_id || null;
    const dbContractPayload = {
      contract_no: contractNo,
      room_id: uuidRegex.test(String(contractData.room_id || '')) ? contractData.room_id : null,
      room_no: contractData.room_no || '',
      container_size: contractData.container_size || '3 เมตร',
      citizen_id: String(contractData.citizen_id || '').replace(/\D/g, ''),
      tenant_name: contractData.tenant_name.trim(),
      business_type: contractData.business_type || 'ค้าขายทั่วไป',
      phone: contractData.phone.trim(),
      address: contractData.address || '',
      id_card_photo_url: contractData.id_card_photo_url || null,
      start_date: contractData.start_date,
      end_date: contractData.end_date || null,
      rent_amount: parseFloat(contractData.rent_amount) || 0,
      deposit_amount: parseFloat(contractData.deposit_amount) || 0,
      advance_rent: parseFloat(contractData.advance_rent) || 0,
      water_rate: Number.isFinite(parseFloat(contractData.water_rate)) ? parseFloat(contractData.water_rate) : DEFAULT_ROOM_WATER_RATE,
      elec_rate: Number.isFinite(parseFloat(contractData.elec_rate)) ? parseFloat(contractData.elec_rate) : DEFAULT_ROOM_ELEC_RATE,
      init_water_meter: parseFloat(contractData.init_water_meter) || 0,
      init_elec_meter: parseFloat(contractData.init_elec_meter) || 0,
      special_terms: contractData.special_terms || '',
      witness1_name: contractData.witness1_name || null,
      witness2_name: contractData.witness2_name || null,
      created_by: contractData.created_by || 'Admin',
      status: 'active'
    };

    // Update existing contract directly by ID when editing (prevents duplicates if start_date changed)
    const runWrite = (payload) => {
      if (existingId) {
        const { contract_no: _ignoreNo, ...updateFields } = payload;
        return supabase
          .from('room_contracts')
          .update({ ...updateFields, updated_at: new Date().toISOString() })
          .eq('id', existingId)
          .select()
          .single();
      }
      return supabase
        .from('room_contracts')
        .upsert([payload], { onConflict: 'contract_no' })
        .select()
        .single();
    };

    let { data: insertedRow, error } = await runWrite(dbContractPayload);
    if (error && /column|does not exist|42703/i.test(String(error.message || ''))) {
      const minimalPayload = {
        contract_no: contractNo,
        room_id: dbContractPayload.room_id,
        room_no: dbContractPayload.room_no,
        citizen_id: dbContractPayload.citizen_id,
        tenant_name: dbContractPayload.tenant_name,
        phone: dbContractPayload.phone,
        address: dbContractPayload.address,
        id_card_photo_url: dbContractPayload.id_card_photo_url,
        start_date: dbContractPayload.start_date,
        end_date: dbContractPayload.end_date,
        rent_amount: dbContractPayload.rent_amount,
        deposit_amount: dbContractPayload.deposit_amount,
        water_rate: dbContractPayload.water_rate,
        elec_rate: dbContractPayload.elec_rate,
        witness1_name: dbContractPayload.witness1_name,
        witness2_name: dbContractPayload.witness2_name,
        status: 'active'
      };
      const retry = await runWrite(minimalPayload);
      insertedRow = retry.data;
      error = retry.error;
    }
    if (error) {
      throw new Error(`บันทึกสัญญาลงฐานข้อมูลไม่สำเร็จ: ${error.message}`);
    }
    if (insertedRow?.id) {
      newContract.id = insertedRow.id;
      if (insertedRow.contract_no) newContract.contract_no = insertedRow.contract_no;
    }

    // If renewing from a previous contract, mark old contract as 'renewed'
    if (contractData.renew_from_contract_id && contractData.renew_from_contract_id !== newContract.id) {
      try {
        await supabase
          .from('room_contracts')
          .update({ status: 'renewed', updated_at: new Date().toISOString() })
          .eq('id', contractData.renew_from_contract_id);
      } catch (e) {
        console.warn('Could not mark previous contract renewed:', e.message);
      }
    }

    // If converting from a reservation, mark reservation as 'converted'
    if (contractData.reservation_id) {
      try {
        await updateRoomReservationStatus(contractData.reservation_id, 'converted');
        setReservations(prev =>
          prev.map(r => (r.id === contractData.reservation_id ? { ...r, status: 'converted' } : r))
        );
      } catch (e) {
        console.warn('Could not mark reservation converted:', e.message);
      }
    }

    // Update room status to occupied
    await updateRoom(contractData.room_id, {
      status: 'occupied',
      current_contract_id: newContract.id
    });

    setContracts(prev => {
      const updatedOld = prev.map(c =>
        contractData.renew_from_contract_id && c.id === contractData.renew_from_contract_id && c.id !== newContract.id
          ? { ...c, status: 'renewed' }
          : c
      );
      const withoutDup = updatedOld.filter(c => c.id !== newContract.id);
      const next = [newContract, ...withoutDup];
      setLocal(STORAGE_KEYS.CONTRACTS, next);
      return next;
    });

    return { success: true, contract: newContract };
  };

  const terminateContract = async (contractId, roomId) => {
    try {
      await supabase.from('room_contracts').update({ status: 'terminated', updated_at: new Date().toISOString() }).eq('id', contractId);
    } catch (e) {
      console.warn('Falling back to local storage for terminateContract:', e.message);
    }

    setContracts(prev => {
      const next = prev.map(c => c.id === contractId ? { ...c, status: 'terminated' } : c);
      setLocal(STORAGE_KEYS.CONTRACTS, next);
      return next;
    });

    // Reset room status
    await updateRoom(roomId, {
      status: 'available',
      current_contract_id: null
    });

    return { success: true };
  };

  // --- Meter Reading Actions ---
  const saveMeterReading = async (reading) => {
    const prevWater = parseFloat(reading.prev_water ?? reading.water_prev) || 0;
    const currWater = parseFloat(reading.curr_water ?? reading.water_curr) || 0;
    const usedWater = Math.max(0, currWater - prevWater);
    const waterRate = Number.isFinite(parseFloat(reading.water_rate)) ? parseFloat(reading.water_rate) : DEFAULT_ROOM_WATER_RATE;
    const waterAmount = Math.round(usedWater * waterRate * 100) / 100;

    const prevElec = parseFloat(reading.prev_elec ?? reading.elec_prev) || 0;
    const currElec = parseFloat(reading.curr_elec ?? reading.elec_curr) || 0;
    const usedElec = Math.max(0, currElec - prevElec);
    const elecRate = Number.isFinite(parseFloat(reading.elec_rate)) ? parseFloat(reading.elec_rate) : DEFAULT_ROOM_ELEC_RATE;
    const elecAmount = Math.round(usedElec * elecRate * 100) / 100;

    const waterPhotoUrl = reading.water_photo_url ?? null;
    const elecPhotoUrl = reading.elec_photo_url ?? null;
    const packedPhotoFallback =
      waterPhotoUrl || elecPhotoUrl
        ? JSON.stringify({ water: waterPhotoUrl, elec: elecPhotoUrl })
        : (reading.meter_photo_url || null);

    const existingReading = meterReadings.find(
      (r) => r.room_id === reading.room_id && r.billing_month === reading.billing_month
    );

    const newReading = {
      id: existingReading?.id || generateSafeId(),
      room_id: reading.room_id,
      contract_id: reading.contract_id || existingReading?.contract_id || null,
      billing_month: reading.billing_month,
      reading_date: reading.reading_date || new Date().toISOString().split('T')[0],
      prev_water: prevWater,
      curr_water: currWater,
      used_water: usedWater,
      water_rate: waterRate,
      water_amount: waterAmount,
      prev_elec: prevElec,
      curr_elec: currElec,
      used_elec: usedElec,
      elec_rate: elecRate,
      elec_amount: elecAmount,
      meter_photo_url: packedPhotoFallback,
      water_photo_url: waterPhotoUrl,
      elec_photo_url: elecPhotoUrl,
      recorded_by: reading.recorded_by || 'Admin',
      created_at: existingReading?.created_at || new Date().toISOString()
    };

    const writeDb = async (payload) => {
      if (existingReading?.id) {
        const { id, created_at, ...updateFields } = payload;
        return supabase.from('room_meter_readings').update(updateFields).eq('id', existingReading.id);
      }
      return supabase.from('room_meter_readings').insert([payload]);
    };

    try {
      let { error } = await writeDb(newReading);
      if (error && /column|does not exist|42703/i.test(String(error.message || ''))) {
        const { water_photo_url, elec_photo_url, ...legacyPayload } = newReading;
        const retryRes = await writeDb(legacyPayload);
        error = retryRes.error;
      }
      if (error) throw error;
    } catch (e) {
      console.warn('Error saving meter reading to Supabase:', e.message);
      throw new Error(`บันทึกเลขมิเตอร์ลงฐานข้อมูลไม่สำเร็จ: ${e.message}`);
    }

    setMeterReadings(prev => {
      const filtered = prev.filter(r => !(r.room_id === reading.room_id && r.billing_month === reading.billing_month));
      const next = [newReading, ...filtered];
      setLocal(STORAGE_KEYS.METER_READINGS, next);
      return next;
    });

    return { success: true, reading: newReading };
  };

  const updateMeterPhotos = async (readingId, { water_photo_url = null, elec_photo_url = null } = {}) => {
    if (!readingId) return { success: false };
    const packed = water_photo_url || elec_photo_url
      ? JSON.stringify({ water: water_photo_url, elec: elec_photo_url })
      : null;

    let { error } = await supabase
      .from('room_meter_readings')
      .update({ water_photo_url, elec_photo_url, meter_photo_url: packed })
      .eq('id', readingId);

    if (error && /column|does not exist|42703/i.test(String(error.message || ''))) {
      const retry = await supabase
        .from('room_meter_readings')
        .update({ meter_photo_url: packed })
        .eq('id', readingId);
      error = retry.error;
    }
    if (error) {
      throw new Error(`อัปเดตรูปมิเตอร์ไม่สำเร็จ: ${error.message}`);
    }

    setMeterReadings(prev =>
      prev.map(r =>
        r.id === readingId
          ? { ...r, water_photo_url, elec_photo_url, meter_photo_url: packed }
          : r
      )
    );
    return { success: true };
  };

  // --- Contract Expiry Alert Log Actions ---
  const logContractExpiryAlert = async ({ contract_id, room_id = null, milestone_days, channel = 'manual', notified_by = 'Admin', note = '' }) => {
    const payload = {
      contract_id,
      room_id,
      milestone_days: Number(milestone_days),
      channel,
      notified_by,
      note,
      notified_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('room_contract_alert_logs')
      .upsert([payload], { onConflict: 'contract_id,milestone_days' })
      .select()
      .single();

    if (error) {
      if (/relation|does not exist|42P01/i.test(String(error.message || ''))) {
        throw new Error('ยังไม่พบตาราง room_contract_alert_logs กรุณารันไฟล์ SQL 20261219_room_meter_photos_and_alerts.sql บน Supabase ก่อน');
      }
      throw new Error(`บันทึกสถานะการแจ้งเตือนไม่สำเร็จ: ${error.message}`);
    }

    const saved = data || { id: generateSafeId(), ...payload };
    setContractAlertLogs(prev => {
      const filtered = prev.filter(
        l => !(l.contract_id === contract_id && Number(l.milestone_days) === Number(milestone_days))
      );
      return [saved, ...filtered];
    });
    return { success: true, log: saved };
  };

  const unlogContractExpiryAlert = async (contract_id, milestone_days) => {
    const { error } = await supabase
      .from('room_contract_alert_logs')
      .delete()
      .eq('contract_id', contract_id)
      .eq('milestone_days', Number(milestone_days));

    if (error) {
      throw new Error(`ยกเลิกสถานะการแจ้งเตือนไม่สำเร็จ: ${error.message}`);
    }

    setContractAlertLogs(prev =>
      prev.filter(l => !(l.contract_id === contract_id && Number(l.milestone_days) === Number(milestone_days)))
    );
    return { success: true };
  };

  // --- Invoice Actions ---
  const generateInvoice = async (invoiceData) => {
    const safeRoomNo = String(invoiceData.room_no).replace(/[\/\\]/g, '-');
    const invNo = `INV-CR-${invoiceData.billing_month.replace('-', '')}-${safeRoomNo}`;
    const rentAmount = parseFloat(invoiceData.rent_amount) || 0;
    const waterAmount = parseFloat(invoiceData.water_amount) || 0;
    const elecAmount = parseFloat(invoiceData.elec_amount) || 0;
    const commonFee = parseFloat(invoiceData.common_fee) || 0;
    const otherFees = parseFloat(invoiceData.other_fees) || 0;
    const discount = parseFloat(invoiceData.discount) || 0;
    const totalAmount = (rentAmount + waterAmount + elecAmount + commonFee + otherFees) - discount;

    const existingInv = invoices.find(
      (i) => i.room_id === invoiceData.room_id && i.billing_month === invoiceData.billing_month
    );

    const newInvoice = {
      id: existingInv?.id || generateSafeId(),
      invoice_no: existingInv?.invoice_no || invNo,
      room_id: invoiceData.room_id,
      contract_id: invoiceData.contract_id || existingInv?.contract_id || null,
      billing_month: invoiceData.billing_month,
      issue_date: invoiceData.issue_date || existingInv?.issue_date || new Date().toISOString().split('T')[0],
      due_date: invoiceData.due_date,
      rent_amount: rentAmount,
      water_amount: waterAmount,
      elec_amount: elecAmount,
      common_fee: commonFee,
      other_fees: otherFees,
      discount: discount,
      total_amount: totalAmount,
      paid_amount: existingInv?.paid_amount || 0,
      payment_status: existingInv?.payment_status || 'unpaid',
      bank_account: `${BANK_ACCOUNTS.ROOM.bankName} ${BANK_ACCOUNTS.ROOM.accountNumber} ${BANK_ACCOUNTS.ROOM.accountName}`,
      note: invoiceData.note || existingInv?.note || '',
      created_at: existingInv?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      if (existingInv?.id) {
        const { id, created_at, ...updateFields } = newInvoice;
        const { error } = await supabase.from('room_invoices').update(updateFields).eq('id', existingInv.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('room_invoices').insert([newInvoice]);
        if (error) throw error;
      }
    } catch (e) {
      console.warn('Falling back to local storage for invoice:', e.message);
    }

    setInvoices(prev => {
      const filtered = prev.filter(i => !(i.room_id === invoiceData.room_id && i.billing_month === invoiceData.billing_month));
      const next = [newInvoice, ...filtered];
      setLocal(STORAGE_KEYS.INVOICES, next);
      return next;
    });

    return { success: true, invoice: newInvoice };
  };

  const markInvoicePaid = async (invoiceId, paymentData = {}) => {
    const existingInv = invoices.find(i => i.id === invoiceId);
    const addAmt = Number(paymentData.paid_amount || 0);
    const newPaid = Number(existingInv?.paid_amount || 0) + addAmt;
    const totalAmt = Number(existingInv?.total_amount || 0);
    const nextStatus = newPaid >= totalAmt && totalAmt > 0 ? 'paid' : 'partial';

    const updatePayload = {
      payment_status: nextStatus,
      paid_amount: newPaid,
      payment_method: paymentData.payment_method || 'transfer_scb',
      payment_date: paymentData.paid_at || paymentData.payment_date || new Date().toISOString(),
      slip_url: paymentData.slip_url || null,
      note: paymentData.note || null,
      updated_at: new Date().toISOString()
    };

    let insertedPayment = null;
    try {
      const { error } = await supabase.from('room_invoices').update(updatePayload).eq('id', invoiceId);
      if (error) throw error;
      if (addAmt > 0) {
        insertedPayment = await insertRoomPaymentRecord({
          invoice_id: invoiceId,
          contract_id: existingInv?.contract_id || null,
          room_id: existingInv?.room_id || null,
          amount: addAmt,
          payment_method: updatePayload.payment_method,
          payment_date: updatePayload.payment_date,
          payment_type: 'monthly_rent',
          slip_url: updatePayload.slip_url,
          note: updatePayload.note,
          recorded_by: paymentData.recorded_by || 'Admin'
        });
      }
    } catch (e) {
      console.warn('Error saving room payment:', e.message);
      throw new Error(`บันทึกการรับชำระลงฐานข้อมูลไม่สำเร็จ: ${e.message}`);
    }

    setInvoices(prev => {
      const next = prev.map(inv => inv.id === invoiceId ? { ...inv, ...updatePayload, paid_amount: newPaid } : inv);
      setLocal(STORAGE_KEYS.INVOICES, next);
      return next;
    });
    if (insertedPayment) {
      setRoomPayments(prev => [insertedPayment, ...prev]);
    }

    return { success: true, payment: insertedPayment };
  };

  // --- Move-in / Direct Room Payment Action ---
  const recordRoomPayment = async (paymentPayload) => {
    const saved = await insertRoomPaymentRecord(paymentPayload);
    setRoomPayments(prev => [saved, ...prev]);
    return { success: true, payment: saved };
  };

  // --- Delete Payment & Revert to Meter Entry ---
  const deleteRoomPayment = async ({ txn, invoice = null, reading = null }) => {
    const res = await deleteRoomPaymentAndRevert({ txn, invoice, reading });
    await fetchAllRoomData();
    return res;
  };

  // --- Reset Unpaid Invoice & Meter Reading Back to Pre-Meter State ---
  const resetRoomMonthBilling = async ({ roomId, billingMonth, invoiceId = null, reading = null }) => {
    const res = await resetRoomMonthBillingRecords({ roomId, billingMonth, invoiceId, reading });
    await fetchAllRoomData();
    return res;
  };

  const updateContractDeposits = async (contractId, { advance_rent, deposit_amount }) => {
    if (!contractId) return;
    const upd = {
      advance_rent: parseFloat(advance_rent) || 0,
      deposit_amount: parseFloat(deposit_amount) || 0,
      updated_at: new Date().toISOString()
    };
    try {
      await supabase.from('room_contracts').update(upd).eq('id', contractId);
    } catch (e) {
      console.warn('Could not sync contract deposits:', e?.message);
    }
    setContracts(prev => prev.map(c => (c.id === contractId ? { ...c, ...upd } : c)));
  };

  // --- Room Reservation Actions ---
  const createReservation = async (resvData) => {
    const saved = await createRoomReservationRecord(resvData);
    await updateRoom(resvData.room_id, { status: 'reserved' });

    let payment = null;
    const depositAmt = parseFloat(resvData.deposit_amount) || 0;
    if (depositAmt > 0) {
      try {
        payment = await insertRoomPaymentRecord({
          invoice_id: null,
          contract_id: null,
          room_id: resvData.room_id,
          amount: depositAmt,
          payment_method: resvData.payment_method || 'transfer_scb',
          payment_date: resvData.booking_date ? `${resvData.booking_date}T12:00:00` : new Date().toISOString(),
          payment_type: 'booking_deposit',
          slip_url: resvData.slip_url || null,
          note: `มัดจำจองห้อง ${resvData.room_no} (${resvData.customer_name})`,
          recorded_by: resvData.created_by || 'Admin'
        });
        setRoomPayments(prev => [payment, ...prev]);
      } catch (err) {
        console.warn('Reservation created, payment log skipped:', err.message);
      }
    }

    setReservations(prev => [saved, ...prev]);
    return { success: true, reservation: saved, payment };
  };

  const cancelReservation = async (reservationId, roomId) => {
    await updateRoomReservationStatus(reservationId, 'cancelled');
    setReservations(prev =>
      prev.map(r => (r.id === reservationId ? { ...r, status: 'cancelled' } : r))
    );
    const room = rooms.find(r => r.id === roomId);
    if (room && room.status === 'reserved') {
      await updateRoom(roomId, { status: 'available' });
    }
    return { success: true };
  };

  // --- Move-Out & Deposit Settlement Action ---
  const completeMoveOutSettlement = async (settlementData) => {
    const savedSettlement = await insertMoveOutSettlementRecord(settlementData);

    const netRefund = parseFloat(settlementData.net_refund_amount) || 0;
    if (netRefund !== 0) {
      try {
        const payRec = await insertRoomPaymentRecord({
          invoice_id: null,
          contract_id: settlementData.contract_id,
          room_id: settlementData.room_id,
          amount: netRefund > 0 ? -Math.abs(netRefund) : Math.abs(netRefund),
          payment_method: settlementData.refund_method || 'transfer_scb',
          payment_date: settlementData.move_out_date ? `${settlementData.move_out_date}T12:00:00` : new Date().toISOString(),
          payment_type: 'deposit_refund',
          slip_url: null,
          note: netRefund > 0
            ? `คืนเงินประกันวันย้ายออก ห้อง ${settlementData.room_no} (${settlementData.tenant_name})`
            : `เก็บส่วนต่างเพิ่มวันย้ายออก ห้อง ${settlementData.room_no} (${settlementData.tenant_name})`,
          recorded_by: settlementData.processed_by || 'Admin'
        });
        setRoomPayments(prev => [payRec, ...prev]);
      } catch (err) {
        console.warn('Move-out settlement saved, refund payment log skipped:', err.message);
      }
    }

    await terminateContract(settlementData.contract_id, settlementData.room_id);
    setMoveOutSettlements(prev => [savedSettlement, ...prev]);
    return { success: true, settlement: savedSettlement };
  };

  return (
    <RoomContext.Provider
      value={{
        rooms,
        contracts,
        meterReadings,
        invoices,
        roomPayments,
        reservations,
        moveOutSettlements,
        contractAlertLogs,
        alertsExpanded,
        setAlertsExpanded,
        loading,
        selectedMonth,
        setSelectedMonth,
        fetchAllRoomData,
        createRoom,
        updateRoom,
        updateAllRoomUtilityRates,
        deleteRoom,
        createContract,
        terminateContract,
        saveMeterReading,
        updateMeterPhotos,
        logContractExpiryAlert,
        unlogContractExpiryAlert,
        generateInvoice,
        toastInfo,
        setToastInfo,
        showToast,
        confirmInfo,
        showConfirm,
        markInvoicePaid,
        recordRoomPayment,
        deleteRoomPayment,
        resetRoomMonthBilling,
        updateContractDeposits,
        createReservation,
        cancelReservation,
        completeMoveOutSettlement
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}

export function useRoom() {
  const context = useContext(RoomContext);
  if (!context) {
    throw new Error('useRoom must be used within a RoomProvider');
  }
  return context;
}
