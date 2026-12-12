import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { supabase } from '@/lib/supabase';

function getClient() {
  return getSupabaseAdmin() || supabase;
}

function generateToken(prefix) {
  const rand = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return `${prefix}-${rand}`;
}

export async function POST(req) {
  try {
    const { contractId, contractSnapshot } = await req.json();
    if (!contractId) {
      return NextResponse.json({ success: false, error: 'Missing contractId' }, { status: 400 });
    }

    const client = getClient();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(contractId));

    let contract = null;
    if (isUuid) {
      const { data } = await client.from('room_contracts').select('*').eq('id', contractId).maybeSingle();
      contract = data;
    } else if (contractSnapshot?.room_id) {
      const { data } = await client
        .from('room_contracts')
        .select('*')
        .eq('room_id', contractSnapshot.room_id)
        .eq('status', 'active')
        .maybeSingle();
      contract = data;
    }

    let lessorToken = contract?.sign_token_lessor;
    let tenantToken = contract?.sign_token_tenant;
    let witness1Token = contract?.sign_token_witness1;
    let witness2Token = contract?.sign_token_witness2;

    if (!contract) {
      if (!contractSnapshot) {
        return NextResponse.json({ success: false, error: 'Contract not found' }, { status: 404 });
      }
      lessorToken = contractSnapshot.sign_token_lessor || generateToken('L');
      tenantToken = contractSnapshot.sign_token_tenant || generateToken('T');
      witness1Token = contractSnapshot.sign_token_witness1 || generateToken('W1');
      witness2Token = contractSnapshot.sign_token_witness2 || generateToken('W2');

      const insertPayload = {
        ...(isUuid ? { id: contractId } : {}),
        room_id: contractSnapshot.room_id || null,
        tenant_name: contractSnapshot.tenant_name || '',
        business_type: contractSnapshot.business_type || contractSnapshot.product_type || 'ค้าขายทั่วไป',
        phone: contractSnapshot.phone || contractSnapshot.tenant_phone || '',
        address: contractSnapshot.address || contractSnapshot.tenant_address || '',
        start_date: contractSnapshot.start_date || null,
        end_date: contractSnapshot.end_date || null,
        rent_amount: Number(contractSnapshot.rent_amount ?? contractSnapshot.monthly_rent) || 0,
        deposit_amount: Number(contractSnapshot.deposit_amount) || 0,
        advance_rent: Number(contractSnapshot.advance_rent) || 0,
        water_rate: Number(contractSnapshot.water_rate) || 18,
        elec_rate: Number(contractSnapshot.elec_rate) || 8,
        init_water_meter: Number(contractSnapshot.init_water_meter) || 0,
        init_elec_meter: Number(contractSnapshot.init_elec_meter) || 0,
        status: contractSnapshot.status || 'active',
        special_terms: contractSnapshot.special_terms || '',
        created_by: contractSnapshot.created_by || 'Admin',
        sign_token_lessor: lessorToken,
        sign_token_tenant: tenantToken,
        sign_token_witness1: witness1Token,
        sign_token_witness2: witness2Token
      };

      const { error: insertErr } = await client
        .from('room_contracts')
        .insert(insertPayload);

      if (insertErr) {
        return NextResponse.json({ success: false, error: `บันทึกสัญญาไม่สำเร็จ: ${insertErr.message}` }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        lessorToken,
        tenantToken,
        witness1Token,
        witness2Token
      });
    }

    if (!lessorToken || !tenantToken || !witness1Token || !witness2Token) {
      lessorToken = lessorToken || generateToken('L');
      tenantToken = tenantToken || generateToken('T');
      witness1Token = witness1Token || generateToken('W1');
      witness2Token = witness2Token || generateToken('W2');

      const { error: updErr } = await client
        .from('room_contracts')
        .update({
          sign_token_lessor: lessorToken,
          sign_token_tenant: tenantToken,
          sign_token_witness1: witness1Token,
          sign_token_witness2: witness2Token
        })
        .eq('id', contract.id);

      if (updErr) throw updErr;
    }

    return NextResponse.json({
      success: true,
      lessorToken,
      tenantToken,
      witness1Token,
      witness2Token
    });
  } catch (err) {
    console.error('[Room Sign POST]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function GET(req) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');
    if (!token) {
      return NextResponse.json({ success: false, error: 'Missing token' }, { status: 400 });
    }

    const client = getClient();
    const { data: contracts, error } = await client
      .from('room_contracts')
      .select('*')
      .or(`sign_token_lessor.eq.${token},sign_token_tenant.eq.${token},sign_token_witness1.eq.${token},sign_token_witness2.eq.${token}`)
      .limit(1);

    if (error) throw error;
    const contract = contracts?.[0];
    if (!contract) {
      return NextResponse.json({ success: false, error: 'ไม่พบลิงก์เซ็นสัญญา หรือลิงก์หมดอายุ' }, { status: 404 });
    }

    let role = 'tenant';
    if (contract.sign_token_lessor === token) role = 'lessor';
    else if (contract.sign_token_witness1 === token) role = 'witness1';
    else if (contract.sign_token_witness2 === token) role = 'witness2';

    return NextResponse.json({
      success: true,
      role,
      contract
    });
  } catch (err) {
    console.error('[Room Sign GET]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function PATCH(req) {
  try {
    const { token, signatureDataUrl, signerName } = await req.json();
    if (!token || !signatureDataUrl) {
      return NextResponse.json({ success: false, error: 'Missing token or signature' }, { status: 400 });
    }

    const client = getClient();
    const { data: contracts, error } = await client
      .from('room_contracts')
      .select('id, sign_token_lessor, sign_token_tenant, sign_token_witness1, sign_token_witness2')
      .or(`sign_token_lessor.eq.${token},sign_token_tenant.eq.${token},sign_token_witness1.eq.${token},sign_token_witness2.eq.${token}`)
      .limit(1);

    if (error) throw error;
    const contract = contracts?.[0];
    if (!contract) {
      return NextResponse.json({ success: false, error: 'ไม่พบสัญญา' }, { status: 404 });
    }

    let role = 'tenant';
    if (contract.sign_token_lessor === token) role = 'lessor';
    else if (contract.sign_token_witness1 === token) role = 'witness1';
    else if (contract.sign_token_witness2 === token) role = 'witness2';

    const nowIso = new Date().toISOString();
    let updatePayload = {};
    if (role === 'lessor') {
      updatePayload = { lessor_signature: signatureDataUrl, lessor_signed_at: nowIso };
    } else if (role === 'tenant') {
      updatePayload = { tenant_signature: signatureDataUrl, tenant_signed_at: nowIso };
    } else if (role === 'witness1') {
      updatePayload = {
        witness1_signature: signatureDataUrl,
        witness1_signed_at: nowIso,
        ...(signerName ? { witness1_name: signerName.trim() } : {})
      };
    } else {
      updatePayload = {
        witness2_signature: signatureDataUrl,
        witness2_signed_at: nowIso,
        ...(signerName ? { witness2_name: signerName.trim() } : {})
      };
    }

    const { data: updated, error: updErr } = await client
      .from('room_contracts')
      .update(updatePayload)
      .eq('id', contract.id)
      .select()
      .single();

    if (updErr) throw updErr;

    return NextResponse.json({
      success: true,
      role,
      contract: updated
    });
  } catch (err) {
    console.error('[Room Sign PATCH]', err);
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
