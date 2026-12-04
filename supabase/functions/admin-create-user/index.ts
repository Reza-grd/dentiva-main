import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { kunciAnon } from "../_shared/kunciAnon.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.8"
import { galatAman } from "../_shared/galatAman.ts"
import { cekPassword, klinikAktif, mfaTerpenuhi } from "../_shared/aksesStaf.ts"

const ALLOWED_ORIGINS = [
  "http://localhost:3000", "http://localhost:3001", "http://localhost:5173",
  "https://dentiva-main.vercel.app", "https://dentiva.id", "https://app.dentiva.id",
  "http://tauri.localhost", "https://tauri.localhost", "tauri://localhost",
]
const asalDiizinkan = (req: Request) => {
  const o = req.headers.get("Origin") ?? ""
  return ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[3]
}
const corsHeaders = (req: Request) => ({
  'Access-Control-Allow-Origin': asalDiizinkan(req),
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
})

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !supabaseServiceKey) {
      return new Response(JSON.stringify({ error: 'Server misconfiguration' }), {
        status: 500,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Verify the caller is an admin
    const userClient = createClient(supabaseUrl, kunciAnon(), {
      global: { headers: { Authorization: authHeader } }
    })
    
    const { data: { user }, error: authError } = await userClient.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    const { data: profile } = await userClient
      .from('users')
      .select('role, clinic_id, status')
      .eq('id', user.id)
      .single()

    if (!profile || profile.role !== 'admin' || !['active', 'invited'].includes(profile.status ?? 'active')) {
      return new Response(JSON.stringify({ error: 'Forbidden: Admin access required' }), {
        status: 403,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Audit 4 Des 2026: klinik harus trial/active (bukan ditangguhkan/ditutup) dan sesi lolos MFA bila dipasang,
    // sama dengan admin-atur-password-staf.
    if (!(await mfaTerpenuhi(supabaseUrl, kunciAnon(), authHeader))) {
      return new Response(JSON.stringify({ error: 'Masuk ulang dengan verifikasi dua langkah untuk menambah staf.' }), {
        status: 403,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    if (profile.clinic_id) {
      const { data: klinik } = await supabaseAdmin.from('clinics').select('status').eq('id', profile.clinic_id).maybeSingle()
      if (!klinikAktif(klinik?.status)) {
        return new Response(JSON.stringify({ error: 'Klinik sedang tidak aktif. Hubungi tim Dentiva.' }), {
          status: 403,
          headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
        })
      }
    }

    // SaaS Quota Enforcement: Check max_users for caller's clinic
    if (profile.clinic_id) {
      const { data: sub } = await supabaseAdmin
        .from('clinic_subscriptions')
        .select('*, plan:subscription_plans(*)')
        .eq('clinic_id', profile.clinic_id)
        .in('status', ['trialing', 'active', 'past_due'])
        .order('current_period_end', { ascending: false })
        .limit(1)
        .maybeSingle()

      const maxUsers = sub?.plan?.max_users || 3 // Default Starter plan max_users is 3

      const { count: currentUsersCount } = await supabaseAdmin
        .from('users')
        .select('id', { count: 'exact', head: true })
        .eq('clinic_id', profile.clinic_id)
        .in('status', ['invited', 'active'])

      if (currentUsersCount !== null && currentUsersCount >= maxUsers) {
        return new Response(
          JSON.stringify({
            error: `Batas maksimum pengguna (${maxUsers} user) untuk paket langganan Anda telah tercapai. Silakan upgrade paket langganan klinik Anda.`,
          }),
          {
            status: 403,
            headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
          }
        )
      }
    }

    // Process request payload
    let body;
    try {
      body = await req.json()
    } catch (e) {
      return new Response(JSON.stringify({ error: 'Invalid JSON request body' }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    const { email, password, full_name, role, phone } = body

    if (!profile.clinic_id) {
      return new Response(JSON.stringify({ error: 'Akun admin tidak terhubung ke klinik' }), {
        status: 403,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Manajer klinik boleh membuat akun dokter sendiri (sejak 15 Nov 2026). Keabsahan STR/SIP
    // menjadi tanggung jawab klinik; dokter melengkapinya di Profil Dokter.
    if (!['admin', 'resepsionis', 'dokter'].includes(role)) {
      return new Response(JSON.stringify({ error: 'Role tidak valid' }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    if (!email || !password || !full_name || !role) {
      return new Response(JSON.stringify({ error: 'Missing required fields (email, password, full_name, role)' }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // K1 · MED-4: aturan password sama dengan admin-atur-password-staf.
    const salahPw = cekPassword(String(password))
    if (salahPw) {
      return new Response(JSON.stringify({ error: salahPw }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Create user via Admin API
    const adminClient = createClient(supabaseUrl, supabaseServiceKey)
    
    const { data: authData, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      // Klaim tenant di JWT; juga disinkronkan trigger users_sync_clinic_claim.
      app_metadata: { clinic_id: profile.clinic_id },
    })

    if (createError) {
      return new Response(JSON.stringify({ error: createError.message }), {
        status: 400,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Insert to users table
    const { error: profileError } = await adminClient
      .from('users')
      .insert([{
        id: authData.user.id,
        email,
        full_name,
        role,
        phone: phone || null,
        clinic_id: profile.clinic_id,
        status: 'active',
      }])

    if (profileError) {
      // Rollback auth user creation if profile insert fails
      await adminClient.auth.admin.deleteUser(authData.user.id)
      return new Response(JSON.stringify(galatAman('admin-create-user/profil', profileError, 'Profil staf gagal dibuat. Silakan coba lagi.')), {
        status: 500,
        headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    const { error: auditErr } = await adminClient.from('audit_logs').insert([{
      user_id: user.id, user_role: 'admin', clinic_id: profile.clinic_id, module: 'USER_MANAGEMENT', action: 'CREATE_USER',
      previous_value: null, new_value: { staf_id: authData.user.id, staf: full_name, role }, risk_level: 'HIGH',
    }])
    if (auditErr) console.error('[admin-create-user] audit:', auditErr.message)

    return new Response(JSON.stringify({ success: true, user: { id: authData.user.id, email: authData.user.email } }), {
      status: 200,
      headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
    })
  } catch (error) {
    return new Response(JSON.stringify(galatAman('admin-create-user', error)), {
      status: 500,
      headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
    })
  }
})
