'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { formatThaiAddress } from '@/utils/thaiValidation';

let cachedProvinces = null;

export default function ThaiAddressPicker({ value = '', onChange, disabled = false }) {
  const [provinces, setProvinces] = useState(cachedProvinces || []);
  const [addressDetail, setAddressDetail] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [subdistrict, setSubdistrict] = useState('');
  const [zipCode, setZipCode] = useState('');

  useEffect(() => {
    if (cachedProvinces) return;
    fetch('/data/thai_addresses.json')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          const sorted = [...data].sort((a, b) => (a.name?.th || '').localeCompare(b.name?.th || '', 'th'));
          cachedProvinces = sorted;
          setProvinces(sorted);
        }
      })
      .catch(err => console.warn('Failed to load thai_addresses.json:', err));
  }, []);

  useEffect(() => {
    if (!provinces.length || !value) return;
    const currentFormatted = formatThaiAddress({ addressDetail, province, district, subdistrict, zipCode });
    if (value === currentFormatted) return;

    const cleanVal = String(value).trim();
    const matchedProv = provinces.find(p => cleanVal.includes(p.name?.th))
      || (cleanVal.includes('กรุงเทพ') ? provinces.find(p => p.name?.th === 'กรุงเทพมหานคร') : null);
    if (!matchedProv) {
      setAddressDetail(cleanVal);
      return;
    }

    const matchedDist = (matchedProv.districts || []).find(d => cleanVal.includes(d.name?.th));
    const matchedSub = matchedDist
      ? (matchedDist.sub_districts || []).find(s => cleanVal.includes(s.name?.th))
      : null;

    const zipMatch = cleanVal.match(/\b(\d{5})\b/);
    const matchedZip = zipMatch ? zipMatch[1] : (matchedSub?.zip_code ? String(matchedSub.zip_code) : '');

    const detailPart = cleanVal
      .split(/\s*(?:แขวง|ตำบล|ต\.|เขต|อำเภอ|อ\.|จังหวัด|จ\.|กรุงเทพมหานคร)/)[0]
      .trim();

    setAddressDetail(detailPart);
    setProvince(matchedProv.name?.th || '');
    setDistrict(matchedDist?.name?.th || '');
    setSubdistrict(matchedSub?.name?.th || '');
    setZipCode(matchedZip);
  }, [value, provinces]);

  const selectedProvinceObj = useMemo(
    () => provinces.find(p => p.name?.th === province) || null,
    [provinces, province]
  );

  const districts = useMemo(
    () => [...(selectedProvinceObj?.districts || [])].sort((a, b) => (a.name?.th || '').localeCompare(b.name?.th || '', 'th')),
    [selectedProvinceObj]
  );

  const selectedDistrictObj = useMemo(
    () => districts.find(d => d.name?.th === district) || null,
    [districts, district]
  );

  const subdistricts = useMemo(
    () => [...(selectedDistrictObj?.sub_districts || [])].sort((a, b) => (a.name?.th || '').localeCompare(b.name?.th || '', 'th')),
    [selectedDistrictObj]
  );

  const emitChange = (next) => {
    const formatted = formatThaiAddress(next);
    if (formatted) onChange(formatted);
  };

  const handleDetailChange = (val) => {
    setAddressDetail(val);
    emitChange({ addressDetail: val, province, district, subdistrict, zipCode });
  };

  const handleProvinceChange = (val) => {
    setProvince(val);
    setDistrict('');
    setSubdistrict('');
    setZipCode('');
    emitChange({ addressDetail, province: val, district: '', subdistrict: '', zipCode: '' });
  };

  const handleDistrictChange = (val) => {
    setDistrict(val);
    setSubdistrict('');
    setZipCode('');
    emitChange({ addressDetail, province, district: val, subdistrict: '', zipCode: '' });
  };

  const handleSubdistrictChange = (val) => {
    setSubdistrict(val);
    const found = subdistricts.find(s => s.name?.th === val);
    const zip = found?.zip_code ? String(found.zip_code) : '';
    setZipCode(zip);
    emitChange({ addressDetail, province, district, subdistrict: val, zipCode: zip });
  };

  const isBkk = province === 'กรุงเทพมหานคร';

  return (
    <div className="space-y-2.5">
      <div>
        <input
          type="text"
          disabled={disabled}
          value={addressDetail}
          onChange={(e) => handleDetailChange(e.target.value)}
          placeholder="บ้านเลขที่ / หมู่ / ซอย / ถนน (เช่น 52/34 หมู่ 5)"
          className="w-full px-3 py-2 text-base sm:text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
        />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <label className="block text-[11px] font-bold text-gray-600 mb-1">จังหวัด</label>
          <select
            disabled={disabled}
            value={province}
            onChange={(e) => handleProvinceChange(e.target.value)}
            className="w-full px-2.5 py-2 text-base sm:text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
          >
            <option value="">-- เลือกจังหวัด --</option>
            {provinces.map(p => (
              <option key={p.id} value={p.name?.th}>{p.name?.th}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-gray-600 mb-1">{isBkk ? 'เขต' : 'อำเภอ'}</label>
          <select
            disabled={disabled || !province}
            value={district}
            onChange={(e) => handleDistrictChange(e.target.value)}
            className="w-full px-2.5 py-2 text-base sm:text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
          >
            <option value="">-- เลือก{isBkk ? 'เขต' : 'อำเภอ'} --</option>
            {districts.map(d => (
              <option key={d.id} value={d.name?.th}>{d.name?.th}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-gray-600 mb-1">{isBkk ? 'แขวง' : 'ตำบล'}</label>
          <select
            disabled={disabled || !district}
            value={subdistrict}
            onChange={(e) => handleSubdistrictChange(e.target.value)}
            className="w-full px-2.5 py-2 text-base sm:text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
          >
            <option value="">-- เลือก{isBkk ? 'แขวง' : 'ตำบล'} --</option>
            {subdistricts.map(s => (
              <option key={s.id} value={s.name?.th}>{s.name?.th}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-gray-600 mb-1">รหัสไปรษณีย์</label>
          <input
            type="text"
            disabled={disabled}
            value={zipCode}
            maxLength={5}
            onChange={(e) => {
              const z = e.target.value.replace(/\D/g, '').slice(0, 5);
              setZipCode(z);
              emitChange({ addressDetail, province, district, subdistrict, zipCode: z });
            }}
            placeholder="รหัสไปรษณีย์"
            className="w-full px-2.5 py-2 text-base sm:text-xs bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none disabled:bg-gray-100"
          />
        </div>
      </div>
      {value && (
        <div className="text-[11px] text-purple-800 bg-purple-50 border border-purple-200 rounded-lg px-2.5 py-1.5">
          <span className="font-bold">ที่อยู่ที่จะแสดงในสัญญา:</span> {value}
        </div>
      )}
    </div>
  );
}
