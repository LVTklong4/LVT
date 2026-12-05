-- ==============================================================================
-- MIGRATION: 20261122_create_room_pms_tables.sql
-- PURPOSE: Create dedicated schema for Property Management System (PMS) - Container Shop Rentals (ห้องเช่าตู้คอนเทนเนอร์เพื่อการพาณิชย์)
-- ตลาดนัดลาดสวายวินเทจ เลขที่ 52/34 หมู่ 5 ต.ลาดสวาย อ.ลำลูกกา จ.ปทุมธานี 12150
-- ==============================================================================

-- 1. Create table `rooms` (ห้องเช่าตู้คอนเทนเนอร์ 52/34-01 ถึง 52/34-15)
CREATE TABLE IF NOT EXISTS public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_no VARCHAR(20) NOT NULL UNIQUE,         -- เช่น "52/34-01" ถึง "52/34-15"
    floor INTEGER NOT NULL DEFAULT 1,
    building VARCHAR(100) DEFAULT 'ตลาดนัดลาดสวายวินเทจ',
    container_size VARCHAR(20) DEFAULT '3 เมตร',  -- '3 เมตร', '6 เมตร'
    room_type VARCHAR(50) DEFAULT 'ห้องเช่าขนาด 3 เมตร',
    rent_price NUMERIC(10, 2) NOT NULL DEFAULT 3500.00,
    water_rate NUMERIC(10, 2) NOT NULL DEFAULT 18.00,
    elec_rate NUMERIC(10, 2) NOT NULL DEFAULT 8.00,
    status VARCHAR(30) NOT NULL DEFAULT 'available', -- 'available' (ว่าง), 'occupied' (มีผู้เช่า), 'maintenance' (ปิดซ่อม), 'reserved' (ติดจอง)
    current_contract_id UUID NULL,
    amenities TEXT[] DEFAULT '{}',
    note TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure columns exist if table was already partially created
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='rooms' AND column_name='container_size') THEN
        ALTER TABLE public.rooms ADD COLUMN container_size VARCHAR(20) DEFAULT '3 เมตร';
    END IF;
END $$;

-- 2. Create table `room_contracts` (สัญญาเช่าห้องเช่า ตู้คอนเทนเนอร์เพื่อการพาณิชย์)
CREATE TABLE IF NOT EXISTS public.room_contracts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_no VARCHAR(50) NOT NULL UNIQUE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE RESTRICT,
    room_no VARCHAR(20) NOT NULL,
    container_size VARCHAR(20) DEFAULT '3 เมตร',
    citizen_id VARCHAR(20) NOT NULL,            -- เลขบัตรประชาชน 13 หลัก
    tenant_name VARCHAR(150) NOT NULL,          -- ชื่อ-นามสกุล ผู้เช่า
    business_type VARCHAR(100) DEFAULT 'ค้าขายทั่วไป', -- ประเภทสินค้า/ธุรกิจ
    phone VARCHAR(30) NOT NULL,                 -- เบอร์โทรศัพท์
    address TEXT NULL,                          -- ที่อยู่ตามบัตรประชาชน
    id_card_photo_url TEXT NULL,                -- รูปถ่ายบัตรประชาชน
    start_date DATE NOT NULL,                   -- วันเริ่มสัญญา
    end_date DATE NULL,                         -- วันสิ้นสุดสัญญา
    rent_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,      -- ค่าเช่ารายเดือน
    deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,   -- เงินประกันความเสียหาย
    advance_rent NUMERIC(10, 2) NOT NULL DEFAULT 0.00,     -- ค่าเช่าล่วงหน้า
    water_rate NUMERIC(10, 2) NOT NULL DEFAULT 18.00,      -- ค่าน้ำต่อหน่วย
    elec_rate NUMERIC(10, 2) NOT NULL DEFAULT 8.00,        -- ค่าไฟต่อหน่วย
    init_water_meter NUMERIC(10, 2) NOT NULL DEFAULT 0.00, -- เลขมิเตอร์น้ำเริ่มต้น
    init_elec_meter NUMERIC(10, 2) NOT NULL DEFAULT 0.00,  -- เลขมิเตอร์ไฟเริ่มต้น
    status VARCHAR(30) NOT NULL DEFAULT 'active',          -- 'active' (มีผล), 'terminated' (ยกเลิก/ย้ายออก), 'pending' (รอตรวจสอบ)
    special_terms TEXT NULL,                    -- ข้อกำหนดพิเศษ
    created_by VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Create table `room_meter_readings` (จดมิเตอร์น้ำ-ไฟรายเดือน)
CREATE TABLE IF NOT EXISTS public.room_meter_readings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    contract_id UUID NULL REFERENCES public.room_contracts(id) ON DELETE SET NULL,
    billing_month VARCHAR(20) NOT NULL,          -- เช่น "2026-11"
    reading_date DATE NOT NULL DEFAULT CURRENT_DATE,
    prev_water NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    curr_water NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    used_water NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    water_rate NUMERIC(10, 2) NOT NULL DEFAULT 18.00,
    water_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    prev_elec NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    curr_elec NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    used_elec NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    elec_rate NUMERIC(10, 2) NOT NULL DEFAULT 8.00,
    elec_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    meter_photo_url TEXT NULL,                   -- รูปถ่ายมิเตอร์
    recorded_by VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Create table `room_invoices` (ใบแจ้งหนี้ค่าเช่าห้องเช่า SCB)
CREATE TABLE IF NOT EXISTS public.room_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_no VARCHAR(50) NOT NULL UNIQUE,      -- เช่น "INV-CR-202611-52-34-01"
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    contract_id UUID NULL REFERENCES public.room_contracts(id) ON DELETE SET NULL,
    billing_month VARCHAR(20) NOT NULL,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE NOT NULL,
    rent_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    water_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    elec_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    common_fee NUMERIC(10, 2) NOT NULL DEFAULT 0.00,       -- ค่าส่วนกลาง/บริการ
    other_fees NUMERIC(10, 2) NOT NULL DEFAULT 0.00,       -- ค่าใช้จ่ายอื่น
    discount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',  -- 'unpaid', 'paid', 'overdue'
    payment_method VARCHAR(30) NULL,                       -- 'transfer_scb', 'cash'
    payment_date TIMESTAMPTZ NULL,
    slip_url TEXT NULL,
    bank_account VARCHAR(150) DEFAULT 'ธนาคารไทยพาณิชย์ 429-233518-4 นาย ทรงยศ ขอจุลช้วน',
    note TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS safely
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_meter_readings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_invoices ENABLE ROW LEVEL SECURITY;

-- Drop existing policies first to prevent 42710 "policy already exists" error
DROP POLICY IF EXISTS "Allow public read access to rooms" ON public.rooms;
DROP POLICY IF EXISTS "Allow authenticated insert/update to rooms" ON public.rooms;
CREATE POLICY "Allow public read access to rooms" ON public.rooms FOR SELECT USING (true);
CREATE POLICY "Allow authenticated insert/update to rooms" ON public.rooms FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access to room_contracts" ON public.room_contracts;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_contracts" ON public.room_contracts;
CREATE POLICY "Allow public read access to room_contracts" ON public.room_contracts FOR SELECT USING (true);
CREATE POLICY "Allow authenticated insert/update to room_contracts" ON public.room_contracts FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access to room_meter_readings" ON public.room_meter_readings;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_meter_readings" ON public.room_meter_readings;
CREATE POLICY "Allow public read access to room_meter_readings" ON public.room_meter_readings FOR SELECT USING (true);
CREATE POLICY "Allow authenticated insert/update to room_meter_readings" ON public.room_meter_readings FOR ALL USING (true);

DROP POLICY IF EXISTS "Allow public read access to room_invoices" ON public.room_invoices;
DROP POLICY IF EXISTS "Allow authenticated insert/update to room_invoices" ON public.room_invoices;
CREATE POLICY "Allow public read access to room_invoices" ON public.room_invoices FOR SELECT USING (true);
CREATE POLICY "Allow authenticated insert/update to room_invoices" ON public.room_invoices FOR ALL USING (true);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_rooms_room_no ON public.rooms(room_no);
CREATE INDEX IF NOT EXISTS idx_rooms_status ON public.rooms(status);
CREATE INDEX IF NOT EXISTS idx_room_contracts_citizen_id ON public.room_contracts(citizen_id);
CREATE INDEX IF NOT EXISTS idx_room_contracts_status ON public.room_contracts(status);
CREATE INDEX IF NOT EXISTS idx_room_meter_month ON public.room_meter_readings(billing_month);
CREATE INDEX IF NOT EXISTS idx_room_invoices_month ON public.room_invoices(billing_month);
CREATE INDEX IF NOT EXISTS idx_room_invoices_status ON public.room_invoices(payment_status);

-- Seed the 15 standard Container Rooms: 52/34-01 through 52/34-15
INSERT INTO public.rooms (room_no, floor, building, container_size, room_type, rent_price, water_rate, elec_rate, status)
VALUES
    ('52/34-01', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-02', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-03', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-04', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-05', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-06', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-07', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-08', 1, 'ตลาดนัดลาดสวายวินเทจ', '3 เมตร', 'ห้องเช่าขนาด 3 เมตร', 3500.00, 18.00, 8.00, 'available'),
    ('52/34-09', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-10', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-11', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-12', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-13', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-14', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available'),
    ('52/34-15', 1, 'ตลาดนัดลาดสวายวินเทจ', '6 เมตร', 'ห้องเช่าขนาด 6 เมตร', 5000.00, 18.00, 8.00, 'available')
ON CONFLICT (room_no) DO UPDATE SET
    container_size = EXCLUDED.container_size,
    room_type = EXCLUDED.room_type,
    rent_price = EXCLUDED.rent_price,
    water_rate = EXCLUDED.water_rate,
    elec_rate = EXCLUDED.elec_rate,
    building = EXCLUDED.building;
