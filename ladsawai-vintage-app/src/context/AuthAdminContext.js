'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase, withRetryOnJwtFuture } from '@/lib/supabase';

const AuthAdminContext = createContext();
const EMPTY_ADMIN_FORM = { email: '', name: '', role: 'Admin', employee_id: '', status: 'เปิด' };

export function AuthAdminProvider({ children }) {
  const [adminUser, setAdminUser] = useState(null);
  const [adminList, setAdminList] = useState([]);
  const [adminRolesList, setAdminRolesList] = useState([]);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState('');
  const [selectedAdminEmail, setSelectedAdminEmail] = useState('');
  const [adminForm, setAdminForm] = useState(EMPTY_ADMIN_FORM);

  // 1. Listen for Supabase auth state changes and verify admin role
  useEffect(() => {
    fetchAdminRoles();

    const checkUserSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.email) {
          await verifyAndSetAdmin(session.user.email, session.user.user_metadata);
        } else if (process.env.NODE_ENV === 'development') {
          const savedSession = localStorage.getItem('lvt_admin_session');
          if (savedSession) {
            try {
              setAdminUser(JSON.parse(savedSession));
              return;
            } catch (e) {}
          }
          // Auto-login admin session on localhost or LAN in development mode only
          const isLocalOrLan = typeof window !== 'undefined' && (
            window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1' ||
            window.location.hostname.startsWith('192.168.') ||
            window.location.hostname.startsWith('10.') ||
            window.location.hostname.endsWith('.local')
          );
          if (isLocalOrLan) {
            const devAdmin = {
              email: 'test@example.com',
              name: 'ผู้ทดสอบระบบ (Local Admin)',
              role: 'Super Admin',
              status: 'เปิด'
            };
            setAdminUser(devAdmin);
            localStorage.setItem('lvt_admin_session', JSON.stringify(devAdmin));
            return;
          }
          setAdminUser(null);
        } else {
          // Production: never trust unverified localStorage without a valid Supabase session
          localStorage.removeItem('lvt_admin_session');
          setAdminUser(null);
        }
      } finally {
        setLoadingAuth(false);
      }
    };

    checkUserSession();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Defer async database calls to avoid Web Locks deadlock in Supabase auth
      setTimeout(async () => {
        try {
          if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user?.email) {
            await verifyAndSetAdmin(session.user.email, session.user.user_metadata);
          } else if (event === 'SIGNED_OUT') {
            setAdminUser(null);
            localStorage.removeItem('lvt_admin_session');
          }
        } catch (err) {
          console.error("Auth state change error:", err);
        } finally {
          setLoadingAuth(false);
        }
      }, 0);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  // Securely verify admin status via Supabase DB table
  const verifyAndSetAdmin = async (email, googleUserMetadata = null) => {
    try {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const { data: admin, error } = await withRetryOnJwtFuture(async () => {
        const res = await supabase
          .from('admin_roles')
          .select('*')
          .ilike('email', cleanEmail)
          .maybeSingle();
        if (res.error) throw res.error;
        return res;
      });

      if (error) {
        const errMsg = `ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้งานได้ (${error.message})`;
        setAuthError(errMsg);
        setAdminUser(null);
        return { success: false, error: errMsg };
      }

      if (admin && admin.status === 'เปิด') {
        const enrichedAdmin = {
          ...admin,
          picture: googleUserMetadata?.avatar_url || googleUserMetadata?.picture || admin.picture || null
        };
        setAuthError('');
        setAdminUser(enrichedAdmin);
        localStorage.setItem('lvt_admin_session', JSON.stringify(enrichedAdmin));

        // Clean access_token from URL Hash for clean UX
        if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('access_token')) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }

        return { success: true, admin: enrichedAdmin };
      } else {
        const reason = admin
          ? `บัญชี ${cleanEmail} ถูกปิดการใช้งานชั่วคราว โปรดติดต่อผู้ดูแลหลัก`
          : `อีเมล ${cleanEmail} ไม่มีสิทธิ์เข้าใช้งานระบบ (ไม่พบในตารางสิทธิ์แอดมิน) โปรดตรวจสอบการสะกดอีเมลหรือติดต่อผู้ดูแลหลัก`;
        await supabase.auth.signOut();
        setAdminUser(null);
        setAuthError(reason);
        localStorage.removeItem('lvt_admin_session');
        if (typeof window !== 'undefined' && window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        return { success: false, error: reason };
      }
    } catch (e) {
      console.error('Admin verification error:', e);
      const errMsg = `ตรวจสอบสิทธิ์ไม่สำเร็จ: ${e.message || e}`;
      setAuthError(errMsg);
      setAdminUser(null);
      return { success: false, error: errMsg };
    }
  };

  const fetchAdminRoles = async () => {
    setLoadingSettings(true);
    try {
      const { data, error } = await supabase
        .from('admin_roles')
        .select('*')
        .order('email');
      if (error) throw error;
      setAdminRolesList(data || []);
      setAdminList(data || []);
    } catch (e) {
      console.error('Error fetching admin roles:', e);
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleLogin = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw error;
      if (data?.user?.email) {
        await verifyAndSetAdmin(data.user.email);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message || 'เข้าสู่ระบบไม่สำเร็จ' };
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/` : undefined
        }
      });
      if (error) throw error;
    } catch (e) {
      console.error('Google login error:', e);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch (e) {
      console.error('Logout error:', e);
    } finally {
      setAdminUser(null);
      localStorage.removeItem('lvt_admin_session');
    }
  };

  const handleSaveAdminRole = async (emailOrEvent, roleObj, originalEmail = null) => {
    if (emailOrEvent && typeof emailOrEvent.preventDefault === 'function') {
      emailOrEvent.preventDefault();
      roleObj = adminForm;
      emailOrEvent = adminForm.email;
    }

    const cleanEmail = String(emailOrEvent || roleObj?.email || '').trim().toLowerCase();
    const cleanName = String(roleObj?.name || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'กรุณาระบุอีเมลล็อกอินให้ถูกต้อง' };
    }
    if (!cleanName) {
      return { success: false, error: 'กรุณาระบุชื่อแอดมิน/ชื่อเล่น' };
    }

    setLoadingSettings(true);
    try {
      const payload = {
        email: cleanEmail,
        name: cleanName,
        role: roleObj?.role || 'Admin',
        employee_id: String(roleObj?.employee_id || '').trim() || null,
        status: roleObj?.status || 'เปิด',
        updated_at: new Date().toISOString()
      };

      const cleanOriginal = originalEmail ? String(originalEmail).trim().toLowerCase() : null;
      let dbError = null;
      if (cleanOriginal && cleanOriginal !== cleanEmail) {
        const { error } = await supabase
          .from('admin_roles')
          .update(payload)
          .eq('email', cleanOriginal);
        dbError = error;
      } else {
        const { error } = await supabase
          .from('admin_roles')
          .upsert(payload, { onConflict: 'email' });
        dbError = error;
      }
      if (dbError) throw dbError;
      await fetchAdminRoles();
      return { success: true };
    } catch (e) {
      console.error('Save admin role error:', e);
      return { success: false, error: e.message || 'บันทึกข้อมูลไม่สำเร็จ' };
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleDeleteAdminRole = async (email) => {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return { success: false, error: 'ไม่พบอีเมลที่ต้องการลบ' };
    if (adminUser?.email?.toLowerCase() === cleanEmail) {
      return { success: false, error: 'ไม่สามารถลบบัญชีของตัวเองที่กำลังใช้งานอยู่ได้' };
    }
    setLoadingSettings(true);
    try {
      const { error } = await supabase.from('admin_roles').delete().eq('email', cleanEmail);
      if (error) throw error;
      await fetchAdminRoles();
      return { success: true };
    } catch (e) {
      console.error('Delete admin role error:', e);
      return { success: false, error: e.message || 'ลบข้อมูลไม่สำเร็จ' };
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleBypassLogin = (email) => {
    if (process.env.NODE_ENV !== 'development') {
      return { success: false, error: 'ไม่อนุญาตให้ข้ามการยืนยันตัวตนในระบบจริง' };
    }
    const targetEmail = email || selectedAdminEmail;
    const admin = adminList.find(a => a.email === targetEmail);
    if (admin) {
      if (admin.status !== 'เปิด') {
        return { success: false, error: 'บัญชีผู้ใช้นี้ถูกปิดการใช้งาน' };
      }
      setAdminUser(admin);
      localStorage.setItem('lvt_admin_session', JSON.stringify(admin));
      return { success: true, admin };
    }
    return { success: false, error: 'โปรดระบุอีเมลผู้เข้าใช้งาน' };
  };

  return (
    <AuthAdminContext.Provider value={{
      adminUser,
      setAdminUser,
      adminList,
      setAdminList,
      adminRolesList,
      setAdminRolesList,
      loadingSettings,
      setLoadingSettings,
      loadingAuth,
      authError,
      setAuthError,
      selectedAdminEmail,
      setSelectedAdminEmail,
      adminForm,
      setAdminForm,
      fetchAdminRoles,
      handleLogin,
      handleBypassLogin,
      handleGoogleLogin,
      handleLogout,
      handleSaveAdminRole,
      handleDeleteAdminRole,
      verifyAndSetAdmin
    }}>
      {children}
    </AuthAdminContext.Provider>
  );
}

export function useAuthAdmin() {
  const context = useContext(AuthAdminContext);
  if (!context) {
    throw new Error('useAuthAdmin must be used within an AuthAdminProvider');
  }
  return context;
}
