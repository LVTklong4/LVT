'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { BANK_ACCOUNTS } from '@/config/bankConfig';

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

// ข้อมูลห้องเช่าเริ่มต้น 15 ห้อง (52/34-01 ถึง 52/34-15)
export const DEFAULT_CONTAINER_ROOMS = Array.from({ length: 15 }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  const is6Meter = (i + 1) >= 9; // 01-08: 3 เมตร, 09-15: 6 เมตร
  const size = is6Meter ? '6 เมตร' : '3 เมตร';
  const price = is6Meter ? 5000 : 3500;
  
  return {
    id: `room-container-52-34-${num}`,
    room_no: `52/34-${num}`,
    floor: 1,
    building: 'ตลาดนัดลาดสวายวินเทจ',
    container_size: size,
    room_type: `ห้องเช่าขนาด ${size}`,
    rent_price: price,
    water_rate: 18,
    elec_rate: 8,
    status: 'available',
    note: `ห้องเช่าเพื่อทำการค้า ขนาด ${size}`,
    created_at: new Date('2026-11-01T00:00:00Z').toISOString(),
    updated_at: new Date().toISOString()
  };
});

export function RoomProvider({ children }) {
  const [rooms, setRooms] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [meterReadings, setMeterReadings] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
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

  // --- Fetch All Data ---
  const fetchAllRoomData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch Rooms
      let roomsData = [];
      const { data: dbRooms, error: roomsErr } = await supabase
        .from('rooms')
        .select('*')
        .order('room_no', { ascending: true });

      if (roomsErr) {
        console.warn('Supabase rooms table not ready, using local state:', roomsErr.message);
        roomsData = getLocal(STORAGE_KEYS.ROOMS);
      } else {
        roomsData = dbRooms || [];
      }

      // If no rooms yet, seed the 15 standard container units (52/34-01 ถึง 52/34-15)
      if (roomsData.length === 0) {
        roomsData = DEFAULT_CONTAINER_ROOMS;
        setLocal(STORAGE_KEYS.ROOMS, roomsData);
      } else {
        setLocal(STORAGE_KEYS.ROOMS, roomsData);
      }
      setRooms(roomsData);

      // 2. Fetch Contracts
      let contractsData = [];
      const { data: dbContracts, error: contractsErr } = await supabase
        .from('room_contracts')
        .select('*')
        .order('created_at', { ascending: false });

      if (contractsErr) {
        contractsData = getLocal(STORAGE_KEYS.CONTRACTS);
      } else {
        contractsData = dbContracts || [];
      }

      // Check if we have existing room booking in monthly_bookings (ป้าวาสนา 5,000)
      if (contractsData.length === 0) {
        // Look up monthly_bookings in Supabase for Customer Type 'Room'
        try {
          const { data: mbRooms } = await supabase
            .from('monthly_bookings')
            .select('*')
            .eq('customer_type', 'Room');

          if (mbRooms && mbRooms.length > 0) {
            const mappedContracts = mbRooms.map(r => ({
              id: r.id || generateSafeId(),
              contract_no: `RC-202611-001`,
              room_id: `room-container-52-34-09`, // Default to 6m container (5,000 THB)
              room_no: '52/34-09',
              citizen_id: '1100500123456',
              tenant_name: r.booker_name || 'ป้าวาสนา',
              business_type: r.product || 'ของชำ',
              phone: r.phone || '0111111111',
              address: '52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150',
              container_size: '6 เมตร',
              start_date: r.start_date || '2026-11-01',
              end_date: '2027-10-31',
              rent_amount: r.total_price || 5000,
              deposit_amount: r.total_price || 5000,
              advance_rent: r.total_price || 5000,
              water_rate: 18,
              elec_rate: 8,
              init_water_meter: 0,
              init_elec_meter: 0,
              status: 'active',
              special_terms: 'สัญญาเช่าห้องเช่าเพื่อทำการค้าและจำหน่ายของชำ ตลาดนัดลาดสวายวินเทจ',
              created_by: 'ระบบอัตโนมัติ',
              created_at: r.created_at || new Date().toISOString(),
              updated_at: new Date().toISOString()
            }));

            contractsData = mappedContracts;
            setLocal(STORAGE_KEYS.CONTRACTS, contractsData);

            // Mark 52/34-09 as occupied
            setRooms(prev => prev.map(rm => rm.room_no === '52/34-09' ? { ...rm, status: 'occupied' } : rm));
          }
        } catch (e) {
          console.warn('Could not auto-import existing room from monthly_bookings:', e);
        }
      } else {
        setLocal(STORAGE_KEYS.CONTRACTS, contractsData);
      }
      setContracts(contractsData);

      // 3. Fetch Meter Readings
      let meterData = [];
      const { data: dbMeters, error: meterErr } = await supabase
        .from('room_meter_readings')
        .select('*')
        .order('reading_date', { ascending: false });

      if (meterErr) {
        meterData = getLocal(STORAGE_KEYS.METER_READINGS);
      } else {
        meterData = dbMeters || [];
        setLocal(STORAGE_KEYS.METER_READINGS, meterData);
      }
      setMeterReadings(meterData);

      // 4. Fetch Invoices
      let invData = [];
      const { data: dbInvoices, error: invErr } = await supabase
        .from('room_invoices')
        .select('*')
        .order('created_at', { ascending: false });

      if (invErr) {
        invData = getLocal(STORAGE_KEYS.INVOICES);
      } else {
        invData = dbInvoices || [];
        setLocal(STORAGE_KEYS.INVOICES, invData);
      }
      setInvoices(invData);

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
      water_rate: parseFloat(roomData.water_rate) || 18,
      elec_rate: parseFloat(roomData.elec_rate) || 8,
      status: roomData.status || 'available',
      note: roomData.note || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { data, error } = await supabase.from('rooms').insert([newRoom]).select();
      if (error) throw error;
      const saved = data && data[0] ? data[0] : newRoom;
      setRooms(prev => {
        const next = [...prev, saved].sort((a, b) => a.room_no.localeCompare(b.room_no));
        setLocal(STORAGE_KEYS.ROOMS, next);
        return next;
      });
      return { success: true, room: saved };
    } catch (e) {
      console.warn('Falling back to local storage for createRoom:', e.message);
      setRooms(prev => {
        const next = [...prev, newRoom].sort((a, b) => a.room_no.localeCompare(b.room_no));
        setLocal(STORAGE_KEYS.ROOMS, next);
        return next;
      });
      return { success: true, room: newRoom };
    }
  };

  const updateRoom = async (id, roomData) => {
    const updated = {
      ...roomData,
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase.from('rooms').update(updated).eq('id', id);
      if (error) throw error;
    } catch (e) {
      console.warn('Falling back to local storage for updateRoom:', e.message);
    }

    setRooms(prev => {
      const next = prev.map(r => r.id === id ? { ...r, ...updated } : r);
      setLocal(STORAGE_KEYS.ROOMS, next);
      return next;
    });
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
      citizen_id: contractData.citizen_id.replace(/\D/g, ''),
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
      water_rate: parseFloat(contractData.water_rate) || 18,
      elec_rate: parseFloat(contractData.elec_rate) || 8,
      init_water_meter: parseFloat(contractData.init_water_meter) || 0,
      init_elec_meter: parseFloat(contractData.init_elec_meter) || 0,
      status: 'active',
      special_terms: contractData.special_terms || '',
      created_by: contractData.created_by || 'Admin',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const dbContractPayload = {
      contract_no: contractNo,
      room_id: uuidRegex.test(String(contractData.room_id || '')) ? contractData.room_id : null,
      citizen_id: contractData.citizen_id.replace(/\D/g, ''),
      tenant_name: contractData.tenant_name.trim(),
      phone: contractData.phone.trim(),
      address: contractData.address || '',
      id_card_photo_url: contractData.id_card_photo_url || null,
      start_date: contractData.start_date,
      end_date: contractData.end_date || null,
      rent_amount: parseFloat(contractData.rent_amount) || 0,
      deposit_amount: parseFloat(contractData.deposit_amount) || 0,
      status: 'active'
    };

    // Save contract to Supabase
    const { data: insertedRow, error } = await supabase
      .from('room_contracts')
      .insert([dbContractPayload])
      .select()
      .single();
    if (error) {
      throw new Error(`บันทึกสัญญาลงฐานข้อมูลไม่สำเร็จ: ${error.message}`);
    }
    if (insertedRow?.id) {
      newContract.id = insertedRow.id;
    }

    // Update room status to occupied
    await updateRoom(contractData.room_id, {
      status: 'occupied',
      current_contract_id: newContract.id
    });

    setContracts(prev => {
      const next = [newContract, ...prev];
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
    const usedWater = Math.max(0, (parseFloat(reading.curr_water) || 0) - (parseFloat(reading.prev_water) || 0));
    const waterRate = parseFloat(reading.water_rate) || 18;
    const waterAmount = usedWater * waterRate;

    const usedElec = Math.max(0, (parseFloat(reading.curr_elec) || 0) - (parseFloat(reading.prev_elec) || 0));
    const elecRate = parseFloat(reading.elec_rate) || 8;
    const elecAmount = usedElec * elecRate;

    const newReading = {
      id: generateSafeId(),
      room_id: reading.room_id,
      contract_id: reading.contract_id || null,
      billing_month: reading.billing_month,
      reading_date: reading.reading_date || new Date().toISOString().split('T')[0],
      prev_water: parseFloat(reading.prev_water) || 0,
      curr_water: parseFloat(reading.curr_water) || 0,
      used_water: usedWater,
      water_rate: waterRate,
      water_amount: waterAmount,
      prev_elec: parseFloat(reading.prev_elec) || 0,
      curr_elec: parseFloat(reading.curr_elec) || 0,
      used_elec: usedElec,
      elec_rate: elecRate,
      elec_amount: elecAmount,
      meter_photo_url: reading.meter_photo_url || null,
      recorded_by: reading.recorded_by || 'Admin',
      created_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase.from('room_meter_readings').insert([newReading]);
      if (error) throw error;
    } catch (e) {
      console.warn('Falling back to local storage for meter reading:', e.message);
    }

    setMeterReadings(prev => {
      const filtered = prev.filter(r => !(r.room_id === reading.room_id && r.billing_month === reading.billing_month));
      const next = [newReading, ...filtered];
      setLocal(STORAGE_KEYS.METER_READINGS, next);
      return next;
    });

    return { success: true, reading: newReading };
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

    const newInvoice = {
      id: generateSafeId(),
      invoice_no: invNo,
      room_id: invoiceData.room_id,
      contract_id: invoiceData.contract_id || null,
      billing_month: invoiceData.billing_month,
      issue_date: invoiceData.issue_date || new Date().toISOString().split('T')[0],
      due_date: invoiceData.due_date,
      rent_amount: rentAmount,
      water_amount: waterAmount,
      elec_amount: elecAmount,
      common_fee: commonFee,
      other_fees: otherFees,
      discount: discount,
      total_amount: totalAmount,
      payment_status: 'unpaid',
      bank_account: `${BANK_ACCOUNTS.ROOM.bankName} ${BANK_ACCOUNTS.ROOM.accountNo} ${BANK_ACCOUNTS.ROOM.accountName}`,
      note: invoiceData.note || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      const { error } = await supabase.from('room_invoices').insert([newInvoice]);
      if (error) throw error;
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
    const updatePayload = {
      payment_status: 'paid',
      payment_method: paymentData.payment_method || 'transfer_scb',
      payment_date: paymentData.payment_date || new Date().toISOString(),
      slip_url: paymentData.slip_url || null,
      updated_at: new Date().toISOString()
    };

    try {
      await supabase.from('room_invoices').update(updatePayload).eq('id', invoiceId);
    } catch (e) {
      console.warn('Falling back to local storage for invoice paid:', e.message);
    }

    setInvoices(prev => {
      const next = prev.map(inv => inv.id === invoiceId ? { ...inv, ...updatePayload } : inv);
      setLocal(STORAGE_KEYS.INVOICES, next);
      return next;
    });

    return { success: true };
  };

  return (
    <RoomContext.Provider
      value={{
        rooms,
        contracts,
        meterReadings,
        invoices,
        loading,
        selectedMonth,
        setSelectedMonth,
        fetchAllRoomData,
        createRoom,
        updateRoom,
        deleteRoom,
        createContract,
        terminateContract,
        saveMeterReading,
        generateInvoice,
        markInvoicePaid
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
