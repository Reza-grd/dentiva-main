import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { encryptionService } from '../services/encryptionService';
import logger from '../utils/logger';
import { useToast } from '../components/common/ToastNotification';
import { PUBLIC_APP_URL } from '../utils/platform';
import { bersihkanDataSesi } from '../utils/bersihkanDataSesi';

const AuthContext = createContext({});

/** Akun hasil pendaftaran mandiri yang belum menyelesaikan pendaftaran klinik. */
export const isPendingSignup = (user) => Boolean(user?.user_metadata?.signup_clinic);

/** Level jaminan sesi (aal1 = password saja, aal2 = + verifikasi dua langkah) dari token akses. */
export function aalSesi(session) {
  try {
    const b64 = (session?.access_token || '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64)).aal || 'aal1';
  } catch {
    return 'aal1';
  }
}
/** Sesi butuh kode MFA: pengguna punya faktor TOTP terverifikasi tetapi sesi masih aal1. */
export const sesiPerluMfa = (session) =>
  Boolean(session?.user?.factors?.some((f) => f.status === 'verified')) && aalSesi(session) !== 'aal2';

/**
 * Waktu aktivitas terakhir dibagi antar-tab (localStorage). Tanpa ini, tab yang
 * menganggur 15 menit mengeluarkan pengguna yang sedang aktif bekerja di tab lain
 * (uji SATUSEHAT 22 Des 2026: simpan RM gagal karena sesi diakhiri tab lain).
 */
export const KUNCI_AKTIVITAS_TERAKHIR = 'dentiva-aktivitas-terakhir';
export function bacaAktivitasTerakhir(store = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    const n = Number(store?.getItem(KUNCI_AKTIVITAS_TERAKHIR));
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}
export function catatAktivitas(waktu = Date.now(), store = typeof window !== 'undefined' ? window.localStorage : null) {
  try {
    store?.setItem(KUNCI_AKTIVITAS_TERAKHIR, String(waktu));
  } catch { /* storage penuh / diblokir: abaikan */ }
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  // Status akun & klinik dari RPC get_my_account_status() (lihat migration clinic_user_status).
  // Tetap terbaca walau klinik ditangguhkan, sehingga aplikasi bisa menampilkan alasannya.
  const [accountStatus, setAccountStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // true = sudah lolos password, menunggu kode verifikasi dua langkah (database menolak data sebelum ini).
  const [mfaDiperlukan, setMfaDiperlukan] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let mounted = true;
    // BUG FIX: Gunakan object sebagai "ref" agar nilai terbaru selalu terbaca
    // di dalam closure onAuthStateChange tanpa stale closure problem.
    const state = { isInitialLoad: true };

    const initializeAuth = async () => {
      try {
        logger.debug('🔍 Checking user session...');
        
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.error('Session error:', error);
          throw error;
        }
        
        if (session?.user && mounted) {
          logger.debug('✅ User found');
          setUser(session.user);
          state.currentUserId = session.user.id;
          if (sesiPerluMfa(session)) setMfaDiperlukan(true);
          else await fetchUserProfile(session.user.id);
        } else {
          logger.debug('ℹ️ No active session');
          bersihkanDataSesi();
        }
      } catch (err) {
        console.error('❌ Initialization error:', err);
        if (mounted) setError(err.message);
      } finally {
        if (mounted) {
          logger.debug('✅ Initial load complete, setting loading to false');
          setLoading(false);
          state.isInitialLoad = false; // Tandai initial load sudah selesai
        }
      }
    };

    initializeAuth();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        logger.debug('Auth state changed:', event);
        
        // Skip jika masih initial load untuk menghindari race condition
        if (state.isInitialLoad) {
          logger.debug('⏭️ Skipping auth change during initial load');
          return;
        }

        // BUG FIX: Skip INITIAL_SESSION event — sudah ditangani oleh getSession()
        // di initializeAuth(). Tanpa ini, INITIAL_SESSION bisa memicu double-fetch.
        if (event === 'INITIAL_SESSION') {
          logger.debug('⏭️ Skipping INITIAL_SESSION event (handled by getSession)');
          return;
        }

        const sessionUserId = session?.user?.id || null;
        const prevUserId = state.currentUserId || null;

        // Akun berganti di tab lain (keluar lalu masuk sebagai pengguna lain). Form yang
        // terbuka di tab ini milik akun lama: jangan biarkan tersimpan atas nama akun baru.
        if (prevUserId && sessionUserId && sessionUserId !== prevUserId) {
          logger.info('🔁 Akun berganti di tab lain — memuat ulang halaman');
          bersihkanDataSesi();
          state.currentUserId = sessionUserId;
          try {
            window.location.reload();
          } catch { /* lingkungan tanpa navigasi (tes) */ }
          return;
        }

        if (sessionUserId === prevUserId && sessionUserId !== null) {
          logger.debug('⏭️ User ID is unchanged. Skipping loading screen and profile refetch.');
          if (mounted && session?.user) {
            setUser(session.user);
          }
          return;
        }

        try {
          if (mounted) setLoading(true); // Set loading saat ada perubahan auth
          
          if (session?.user) {
            if (mounted) {
              setUser(session.user);
              state.currentUserId = session.user.id;
              if (sesiPerluMfa(session)) setMfaDiperlukan(true);
              else await fetchUserProfile(session.user.id);
            }
          } else {
            bersihkanDataSesi();
            if (mounted) {
              setUser(null);
              setUserProfile(null);
              setAccountStatus(null);
              setMfaDiperlukan(false);
              state.currentUserId = null;
            }
          }
        } catch (error) {
          console.error('Auth change processing error:', error);
          if (mounted) setError(error.message);
        } finally {
          if (mounted) {
            logger.debug('✅ Auth state change processed, setting loading to false');
            setLoading(false);
          }
        }
      }
    );

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  // Monitor aktivitas untuk automatic session inactivity timeout (15 menit)
  useEffect(() => {
    if (!user) return;

    const INACTIVITY_TIMEOUT = 15 * 60 * 1000; // 15 menit
    let timeoutId;

    let terakhirDicatat = 0;

    const logoutUser = async () => {
      // Tab lain masih dipakai? Jadwalkan ulang alih-alih mengakhiri sesi bersama.
      const sisa = INACTIVITY_TIMEOUT - (Date.now() - bacaAktivitasTerakhir());
      if (sisa > 1000) {
        timeoutId = setTimeout(logoutUser, sisa);
        return;
      }
      logger.info('🔄 Session timeout due to inactivity');
      await signOut();
      toast.warning('Sesi Anda telah berakhir karena tidak ada aktivitas.');
    };

    const resetTimeout = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(logoutUser, INACTIVITY_TIMEOUT);
      const kini = Date.now();
      if (kini - terakhirDicatat > 5000) {
        terakhirDicatat = kini;
        catatAktivitas(kini);
      }
    };

    // Event listeners untuk mendeteksi aktivitas pengguna
    const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    const setupListeners = () => {
      events.forEach(event => {
        window.addEventListener(event, resetTimeout);
      });
    };

    const removeListeners = () => {
      events.forEach(event => {
        window.removeEventListener(event, resetTimeout);
      });
    };

    setupListeners();
    resetTimeout(); // Mulai timeout awal

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      removeListeners();
    };
  }, [user]);

  const fetchAccountStatus = async () => {
    const { data, error } = await supabase.rpc('get_my_account_status').maybeSingle();
    if (error) {
      // Fungsi belum ada (migration Console belum dijalankan) → perilaku lama.
      logger.debug('get_my_account_status unavailable:', error.message);
      return null;
    }
    return data;
  };

  const fetchUserProfile = async (userId) => {
    try {
      logger.debug('Fetching user profile for:', userId);

      const status = await fetchAccountStatus();
      setAccountStatus(status);

      if (status && ['suspended', 'deactivated'].includes(status.user_status)) {
        await supabase.auth.signOut();
        bersihkanDataSesi();
        setAccountStatus(null);
        toast.error(
          status.user_status === 'suspended'
            ? 'Akun Anda sedang ditangguhkan. Silakan hubungi admin klinik.'
            : 'Akun Anda telah dinonaktifkan. Silakan hubungi admin klinik.'
        );
        throw new Error('Akun tidak aktif');
      }

      if (status && !status.has_access) {
        // Klinik tidak aktif (ditangguhkan / ditutup / menunggu aktivasi).
        // Profil tidak bisa dibaca karena RLS; App menampilkan halaman klinik tidak aktif.
        setUserProfile(null);
        return null;
      }

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        console.error('Profile fetch error:', error);
        throw error; // Lempar error agar bisa di-catch di pemanggil
      }

      if (!data) {
        // Belum terhubung ke klinik mana pun — mis. pendaftar mandiri yang baru
        // memverifikasi email. App menampilkan formulir penyelesaian pendaftaran.
        setUserProfile(null);
        return null;
      }

      if (data.status ? !['invited', 'active'].includes(data.status) : data.is_active === false) {
        await supabase.auth.signOut();
        bersihkanDataSesi();
        toast.error('Akun Anda telah dinonaktifkan. Silakan hubungi administrator.');
        throw new Error('Akun dinonaktifkan');
      }

      if (data.nik) {
        try {
          const decrypted = await encryptionService.decryptBatch([data.nik]);
          data.nik = decrypted[0];
        } catch (encErr) {
          console.error('Failed to decrypt user NIK:', encErr);
        }
      }
      
      logger.debug('✅ Profile loaded');
      setUserProfile(data);
      return data;
    } catch (error) {
      console.error('Error fetching user profile:', error);
      throw error; // Penting untuk melempar error
    }
  };

  const signIn = async (email, password, captchaToken) => {
    try {
      setLoading(true);
      setError(null);

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });

      if (error) throw error;

      // Akun dengan verifikasi dua langkah: profil baru dimuat setelah kode benar (verifikasiMfa).
      if (sesiPerluMfa(data.session)) {
        setUser(data.user);
        setMfaDiperlukan(true);
        return { success: true, mfa: true, data };
      }

      // BUG FIX: fetchUserProfile bisa throw jika profil belum ada di tabel users.
      // Tangkap error agar loading tidak stuck di true, dan kembalikan error ke caller.
      try {
        const profile = await fetchUserProfile(data.user.id);
        if (!profile && !isPendingSignup(data.user)) {
          const status = await fetchAccountStatus();
          if (!status) throw new Error('Profil tidak ditemukan');
        }
        // Catat waktu login & ubah status 'invited' → 'active' pada login pertama.
        supabase.rpc('record_login').then(({ error: rlErr }) => {
          if (rlErr) logger.debug('record_login failed:', rlErr.message);
        });
      } catch (profileError) {
        console.error('Profile fetch failed after login:', profileError);
        // Logout dari Supabase Auth karena profil tidak tersedia
        await supabase.auth.signOut();
        bersihkanDataSesi();
        throw new Error(
          profileError?.message === 'Akun tidak aktif'
            ? 'Akun Anda tidak aktif. Hubungi admin klinik.'
            : 'Akun ditemukan tapi data profil belum ada. Hubungi administrator.'
        );
      }

      return { success: true, data };
    } catch (error) {
      const status = error?.status;
      const code = error?.code || '';
      let rawMessage = error?.message || 'Terjadi kesalahan saat login';
      if (status === 429 || code.includes('rate_limit')) {
        rawMessage = `429: ${rawMessage}`;
      } else if (error?.name === 'AuthRetryableFetchError' || status === 0) {
        rawMessage = `Failed to fetch: ${rawMessage}`;
      }
      setError(rawMessage);
      return { success: false, error: rawMessage, status, code };
    } finally {
      setLoading(false);
    }
  };

  /**
   * Pendaftaran klinik mandiri (halaman /daftar). Hanya membuat akun Auth; data
   * klinik disimpan di user_metadata.signup_clinic lalu diproses oleh RPC
   * register_clinic() SETELAH email terverifikasi (klinik berstatus 'pending'
   * sampai disetujui tim Dentiva). Staf klinik tidak mendaftar di sini —
   * mereka diundang admin klinik.
   */
  const signUpClinic = async ({ email, password, ownerName, ownerPhone, clinicName, clinicPhone, city, province, captchaToken }) => {
    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${PUBLIC_APP_URL}/daftar/lanjut`,
        ...(captchaToken ? { captchaToken } : {}),
        data: {
          full_name: ownerName,
          signup_clinic: { clinic_name: clinicName, clinic_phone: clinicPhone, city, province, owner_phone: ownerPhone },
        },
      },
    });
    if (authError) return { success: false, error: authError.message };
    // Jika konfirmasi email dinonaktifkan di Supabase, sesi langsung tersedia.
    return { success: true, needsEmailConfirmation: !data.session };
  };

  const completeClinicRegistration = async (form) => {
    const { error: rpcError } = await supabase.rpc('register_clinic', {
      p_clinic_name: form.clinicName,
      p_clinic_phone: form.clinicPhone,
      p_city: form.city || null,
      p_province: form.province || null,
      p_owner_name: form.ownerName,
      p_owner_phone: form.ownerPhone,
    });
    if (rpcError) return { success: false, error: rpcError.message };
    // Klaim clinic_id baru ada di JWT setelah refresh.
    await supabase.auth.refreshSession();
    if (user) await fetchUserProfile(user.id);
    return { success: true };
  };

  const requestPasswordReset = async (email, captchaToken) => {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${PUBLIC_APP_URL}/atur-password`,
      ...(captchaToken ? { captchaToken } : {}),
    });
    return resetError ? { success: false, error: resetError.message } : { success: true };
  };

  const signOut = async () => {
    try {
      setLoading(true);
      // Cakupan lokal: hanya sesi perangkat/tab ini yang diakhiri. Cakupan global (bawaan)
      // mencabut SEMUA sesi pengguna, sehingga tab/perangkat lain gagal diam-diam di tengah
      // penyimpanan RM (403 dari /auth/v1/user) — uji SATUSEHAT 22 Des 2026.
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;

      // Bersihkan draf RM, riwayat chat Eira/AI, dan cache pengaturan klinik agar tidak terbawa ke pengguna berikutnya.
      bersihkanDataSesi();

      setUser(null);
      setUserProfile(null);
      setAccountStatus(null);

      return { success: true };
    } catch (error) {
      setError(error.message);
      return { success: false, error: error.message };
    } finally {
      setLoading(false);
    }
  };

  // Tidak menyalakan `loading` global: App menggantinya dengan layar muat penuh sehingga
  // halaman pemanggil (Profil Dokter) ter-unmount dan isian yang belum tersimpan hilang
  // bila simpan gagal. Halaman pemanggil memakai indikator muatnya sendiri.
  const updateProfile = async (updates) => {
    try {
      const updatesCopy = { ...updates };
      if (updatesCopy.nik !== undefined && updatesCopy.nik !== null) {
        const encrypted = await encryptionService.encryptBatch([updatesCopy.nik]);
        updatesCopy.nik = encrypted[0];
      }
      const { error } = await supabase
        .from('users')
        .update(updatesCopy)
        .eq('id', user.id);

      if (error) throw error;

      await fetchUserProfile(user.id);
      return { success: true };
    } catch (error) {
      setError(error.message);
      return { success: false, error: error.message };
    }
  };

  /** Langkah kedua login: kode 6 digit dari aplikasi authenticator. */
  const verifikasiMfa = async (kode) => {
    const { data: faktor, error: fErr } = await supabase.auth.mfa.listFactors();
    const totp = faktor?.totp?.find((f) => f.status === 'verified');
    if (fErr || !totp) return { success: false, error: 'Faktor verifikasi tidak ditemukan. Masuk ulang.' };
    const { error: vErr } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: String(kode).trim() });
    if (vErr) {
      // Terlalu banyak kode salah → server mengunci & mengakhiri sesi; kembali ke layar login dengan pesannya.
      if (/coba lagi dalam \d+ (menit|jam)/i.test(vErr.message || '')) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        bersihkanDataSesi();
        setUser(null);
        setUserProfile(null);
        setMfaDiperlukan(false);
        setError(vErr.message);
        return { success: false, error: vErr.message, terkunci: true };
      }
      return { success: false, error: 'Kode salah atau sudah kedaluwarsa. Coba kode terbaru.' };
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) setUser(session.user);
      await fetchUserProfile(session.user.id);
      setMfaDiperlukan(false);
      supabase.rpc('record_login').then(() => {});
      return { success: true };
    } catch (e) {
      return { success: false, error: e?.message || 'Profil gagal dimuat.' };
    }
  };

  const refreshAccountStatus = async () => {
    if (!user) return null;
    return fetchUserProfile(user.id);
  };

  const value = {
    user,
    userProfile,
    accountStatus,
    refreshAccountStatus,
    loading,
    error,
    signIn,
    signUpClinic,
    completeClinicRegistration,
    requestPasswordReset,
    signOut,
    updateProfile,
    mfaDiperlukan,
    verifikasiMfa,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;