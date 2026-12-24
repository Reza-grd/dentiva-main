export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  platform: {
    Tables: {
      announcements: {
        Row: {
          audience: string
          body: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          severity: string
          starts_at: string
          title: string
          updated_at: string
        }
        Insert: {
          audience?: string
          body: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          severity?: string
          starts_at?: string
          title: string
          updated_at?: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          severity?: string
          starts_at?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          after: Json | null
          before: Json | null
          clinic_id: string | null
          created_at: string
          id: string
          ip: unknown
          operator_id: string | null
          reason: string | null
          request_id: string | null
          target_id: string | null
          target_type: string
          user_agent: string | null
        }
        Insert: {
          action: string
          after?: Json | null
          before?: Json | null
          clinic_id?: string | null
          created_at?: string
          id?: string
          ip?: unknown
          operator_id?: string | null
          reason?: string | null
          request_id?: string | null
          target_id?: string | null
          target_type: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          after?: Json | null
          before?: Json | null
          clinic_id?: string | null
          created_at?: string
          id?: string
          ip?: unknown
          operator_id?: string | null
          reason?: string | null
          request_id?: string | null
          target_id?: string | null
          target_type?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_operator_id_fkey"
            columns: ["operator_id"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
        ]
      }
      clinic_notes: {
        Row: {
          body: string
          clinic_id: string
          created_at: string
          id: string
          operator_id: string | null
        }
        Insert: {
          body: string
          clinic_id: string
          created_at?: string
          id?: string
          operator_id?: string | null
        }
        Update: {
          body?: string
          clinic_id?: string
          created_at?: string
          id?: string
          operator_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_notes_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinic_notes_operator_id_fkey"
            columns: ["operator_id"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          last: number
          year: number
        }
        Insert: {
          last?: number
          year: number
        }
        Update: {
          last?: number
          year?: number
        }
        Relationships: []
      }
      invoices: {
        Row: {
          amount_idr: number
          billing_cycle: string | null
          clinic_id: string
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          notes: string | null
          number: string
          paid_at: string | null
          period_end: string
          period_start: string
          plan_id: string | null
          source: string
          status: string
          tax_idr: number
          total_idr: number | null
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        Insert: {
          amount_idr: number
          billing_cycle?: string | null
          clinic_id: string
          created_at?: string
          created_by?: string | null
          due_date: string
          id?: string
          notes?: string | null
          number: string
          paid_at?: string | null
          period_end: string
          period_start: string
          plan_id?: string | null
          source?: string
          status?: string
          tax_idr?: number
          total_idr?: number | null
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Update: {
          amount_idr?: number
          billing_cycle?: string | null
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          due_date?: string
          id?: string
          notes?: string | null
          number?: string
          paid_at?: string | null
          period_end?: string
          period_start?: string
          plan_id?: string | null
          source?: string
          status?: string
          tax_idr?: number
          total_idr?: number | null
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "invoices_plan_id_fkey"
            columns: ["plan_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["plan_id"]
          },
        ]
      }
      migrasi_koreksi_kolom: {
        Row: {
          dibuat_pada: string
          dikoreksi: boolean | null
          final: string
          fitur: number[]
          id: number
          judul: string | null
          kolom: number
          migrasi_id: string
          tebakan: string
          versi_model: string | null
        }
        Insert: {
          dibuat_pada?: string
          dikoreksi?: boolean | null
          final: string
          fitur: number[]
          id?: never
          judul?: string | null
          kolom: number
          migrasi_id: string
          tebakan: string
          versi_model?: string | null
        }
        Update: {
          dibuat_pada?: string
          dikoreksi?: boolean | null
          final?: string
          fitur?: number[]
          id?: never
          judul?: string | null
          kolom?: number
          migrasi_id?: string
          tebakan?: string
          versi_model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "migrasi_koreksi_kolom_migrasi_id_fkey"
            columns: ["migrasi_id"]
            referencedRelation: "migrasi_pasien"
            referencedColumns: ["id"]
          },
        ]
      }
      migrasi_pasien: {
        Row: {
          alasan_batal: string | null
          clinic_id: string
          dasar_persetujuan: string
          dibatalkan_oleh: string | null
          dibatalkan_pada: string | null
          dibuat_pada: string
          id: string
          jumlah_dibatalkan: number
          jumlah_dipertahankan: number
          jumlah_lewati: number
          jumlah_masuk: number
          nama_berkas: string
          operator_id: string | null
          selesai_pada: string | null
          status: string
          total_baris: number
        }
        Insert: {
          alasan_batal?: string | null
          clinic_id: string
          dasar_persetujuan: string
          dibatalkan_oleh?: string | null
          dibatalkan_pada?: string | null
          dibuat_pada?: string
          id?: string
          jumlah_dibatalkan?: number
          jumlah_dipertahankan?: number
          jumlah_lewati?: number
          jumlah_masuk?: number
          nama_berkas: string
          operator_id?: string | null
          selesai_pada?: string | null
          status?: string
          total_baris?: number
        }
        Update: {
          alasan_batal?: string | null
          clinic_id?: string
          dasar_persetujuan?: string
          dibatalkan_oleh?: string | null
          dibatalkan_pada?: string | null
          dibuat_pada?: string
          id?: string
          jumlah_dibatalkan?: number
          jumlah_dipertahankan?: number
          jumlah_lewati?: number
          jumlah_masuk?: number
          nama_berkas?: string
          operator_id?: string | null
          selesai_pada?: string | null
          status?: string
          total_baris?: number
        }
        Relationships: [
          {
            foreignKeyName: "migrasi_pasien_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "migrasi_pasien_dibatalkan_oleh_fkey"
            columns: ["dibatalkan_oleh"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "migrasi_pasien_operator_id_fkey"
            columns: ["operator_id"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
        ]
      }
      operators: {
        Row: {
          created_at: string
          full_name: string
          invited_by: string | null
          is_active: boolean
          last_login_at: string | null
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          full_name: string
          invited_by?: string | null
          is_active?: boolean
          last_login_at?: string | null
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          invited_by?: string | null
          is_active?: boolean
          last_login_at?: string | null
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operators_invited_by_fkey"
            columns: ["invited_by"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_idr: number
          clinic_id: string
          confirmed_by: string | null
          created_at: string
          id: string
          invoice_id: string | null
          metadata: Json
          notes: string | null
          paid_at: string | null
          provider: string
          provider_ref: string | null
          raw: Json | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_idr: number
          clinic_id: string
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          metadata?: Json
          notes?: string | null
          paid_at?: string | null
          provider: string
          provider_ref?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_idr?: number
          clinic_id?: string
          confirmed_by?: string | null
          created_at?: string
          id?: string
          invoice_id?: string | null
          metadata?: Json
          notes?: string | null
          paid_at?: string | null
          provider?: string
          provider_ref?: string | null
          raw?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_confirmed_by_fkey"
            columns: ["confirmed_by"]
            referencedRelation: "operators"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_daily: {
        Row: {
          active_users: number
          clinic_id: string
          collected_at: string
          date: string
          patients_total: number
          satusehat_errors: number
          storage_bytes: number
          visits_count: number
          wa_sent: number
        }
        Insert: {
          active_users?: number
          clinic_id: string
          collected_at?: string
          date: string
          patients_total?: number
          satusehat_errors?: number
          storage_bytes?: number
          visits_count?: number
          wa_sent?: number
        }
        Update: {
          active_users?: number
          clinic_id?: string
          collected_at?: string
          date?: string
          patients_total?: number
          satusehat_errors?: number
          storage_bytes?: number
          visits_count?: number
          wa_sent?: number
        }
        Relationships: [
          {
            foreignKeyName: "usage_daily_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinic_overview"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      clinic_overview: {
        Row: {
          activated_at: string | null
          active_users: number | null
          billing_cycle: string | null
          city: string | null
          created_at: string | null
          current_period_end: string | null
          email: string | null
          id: string | null
          last_activity_at: string | null
          max_patients: number | null
          max_users: number | null
          name: string | null
          patients_total: number | null
          phone: string | null
          plan_id: string | null
          plan_name: string | null
          price_monthly: number | null
          price_yearly: number | null
          province: string | null
          satusehat_errors: number | null
          slug: string | null
          status: string | null
          storage_bytes: number | null
          subscription_id: string | null
          subscription_status: string | null
          suspended_at: string | null
          trial_ends_at: string | null
          usage_date: string | null
          users_count: number | null
          visits_count: number | null
          wa_sent: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      clinic_health: { Args: { p_limit?: number }; Returns: Json }
      collect_usage_daily: { Args: { p_date?: string }; Returns: number }
      confirm_manual_payment: {
        Args: {
          p_amount_idr: number
          p_invoice_id: string
          p_notes: string
          p_operator_id: string
          p_paid_at: string
          p_reference: string
        }
        Returns: {
          invoice_status: string
          payment_id: string
        }[]
      }
      create_invoice: {
        Args: {
          p_amount_idr: number
          p_clinic_id: string
          p_due_date: string
          p_notes: string
          p_operator_id: string
          p_period_end: string
          p_period_start: string
          p_source?: string
          p_tax_idr: number
        }
        Returns: {
          amount_idr: number
          billing_cycle: string | null
          clinic_id: string
          created_at: string
          created_by: string | null
          due_date: string
          id: string
          notes: string | null
          number: string
          paid_at: string | null
          period_end: string
          period_start: string
          plan_id: string | null
          source: string
          status: string
          tax_idr: number
          total_idr: number | null
          updated_at: string
          void_reason: string | null
          voided_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      dashboard_summary: { Args: { p_churn_days?: number }; Returns: Json }
      invoice_json: {
        Args: { p_inv: Database["platform"]["Tables"]["invoices"]["Row"] }
        Returns: Json
      }
      klinik_manajer_saat_ini: { Args: never; Returns: string }
      klinik_tagihan_json: { Args: { p_clinic_id: string }; Returns: Json }
      kuota_pasien: {
        Args: { p_clinic: string }
        Returns: {
          maks: number
          terpakai: number
        }[]
      }
      legacy_clinic_id: { Args: never; Returns: string }
      make_unique_per_clinic: {
        Args: { p_column: string; p_table: string }
        Returns: undefined
      }
      mark_overdue_invoices: { Args: never; Returns: number }
      migrasi_batalkan: {
        Args: { p_alasan: string; p_migrasi: string; p_operator: string }
        Returns: {
          alasan_batal: string | null
          clinic_id: string
          dasar_persetujuan: string
          dibatalkan_oleh: string | null
          dibatalkan_pada: string | null
          dibuat_pada: string
          id: string
          jumlah_dibatalkan: number
          jumlah_dipertahankan: number
          jumlah_lewati: number
          jumlah_masuk: number
          nama_berkas: string
          operator_id: string | null
          selesai_pada: string | null
          status: string
          total_baris: number
        }
        SetofOptions: {
          from: "*"
          to: "migrasi_pasien"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      migrasi_cek_duplikat: {
        Args: { p_baris: Json; p_clinic: string }
        Returns: {
          alasan: string
          baris: number
          no_rm: string
          pasti: boolean
        }[]
      }
      migrasi_kirim: {
        Args: { p_baris: Json; p_migrasi: string }
        Returns: Json
      }
      migrasi_mulai: {
        Args: {
          p_clinic: string
          p_dasar: string
          p_nama_berkas: string
          p_operator: string
          p_total: number
        }
        Returns: {
          alasan_batal: string | null
          clinic_id: string
          dasar_persetujuan: string
          dibatalkan_oleh: string | null
          dibatalkan_pada: string | null
          dibuat_pada: string
          id: string
          jumlah_dibatalkan: number
          jumlah_dipertahankan: number
          jumlah_lewati: number
          jumlah_masuk: number
          nama_berkas: string
          operator_id: string | null
          selesai_pada: string | null
          status: string
          total_baris: number
        }
        SetofOptions: {
          from: "*"
          to: "migrasi_pasien"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      migrasi_norm_nama: { Args: { t: string }; Returns: string }
      migrasi_selesai: {
        Args: { p_migrasi: string }
        Returns: {
          alasan_batal: string | null
          clinic_id: string
          dasar_persetujuan: string
          dibatalkan_oleh: string | null
          dibatalkan_pada: string | null
          dibuat_pada: string
          id: string
          jumlah_dibatalkan: number
          jumlah_dipertahankan: number
          jumlah_lewati: number
          jumlah_masuk: number
          nama_berkas: string
          operator_id: string | null
          selesai_pada: string | null
          status: string
          total_baris: number
        }
        SetofOptions: {
          from: "*"
          to: "migrasi_pasien"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      next_invoice_number: { Args: { p_at?: string }; Returns: string }
      provision_clinic: {
        Args: {
          p_address: string
          p_city: string
          p_email: string
          p_name: string
          p_operator_id: string
          p_owner_email: string
          p_owner_name: string
          p_owner_phone: string
          p_owner_user_id: string
          p_phone: string
          p_plan_id: string
          p_province: string
          p_slug: string
          p_trial_days: number
        }
        Returns: string
      }
      register_midtrans_order: {
        Args: {
          p_billing_cycle: string
          p_clinic_id: string
          p_order_id: string
          p_plan_id: string
        }
        Returns: {
          amount_idr: number
          invoice_id: string
          payment_id: string
          plan_name: string
        }[]
      }
      revoke_user_sessions: { Args: { p_user_id: string }; Returns: number }
      rls_consolidate: { Args: never; Returns: number }
      settle_midtrans_order: {
        Args: {
          p_gross_amount: number
          p_order_id: string
          p_outcome: string
          p_raw: Json
        }
        Returns: string
      }
      wrap_policy_expr: { Args: { expr: string }; Returns: string }
      write_audit: {
        Args: {
          p_action: string
          p_after: Json
          p_before: Json
          p_clinic_id: string
          p_ip: string
          p_operator_id: string
          p_reason: string
          p_request_id: string
          p_target_id: string
          p_target_type: string
          p_user_agent: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      ai_actions: {
        Row: {
          args: Json
          before: Json | null
          clinic_id: string
          created_at: string
          decided_at: string | null
          error: string | null
          expires_at: string
          group_id: string | null
          id: string
          kind: string
          preview: Json
          result: Json | null
          status: string
          undoable: boolean
          user_id: string
        }
        Insert: {
          args: Json
          before?: Json | null
          clinic_id: string
          created_at?: string
          decided_at?: string | null
          error?: string | null
          expires_at?: string
          group_id?: string | null
          id?: string
          kind: string
          preview: Json
          result?: Json | null
          status?: string
          undoable?: boolean
          user_id: string
        }
        Update: {
          args?: Json
          before?: Json | null
          clinic_id?: string
          created_at?: string
          decided_at?: string | null
          error?: string | null
          expires_at?: string
          group_id?: string | null
          id?: string
          kind?: string
          preview?: Json
          result?: Json | null
          status?: string
          undoable?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_actions_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_feedback: {
        Row: {
          clinic_id: string
          correct: boolean
          created_at: string
          id: string
          note: string | null
          usage_id: string | null
          user_id: string | null
        }
        Insert: {
          clinic_id: string
          correct: boolean
          created_at?: string
          id?: string
          note?: string | null
          usage_id?: string | null
          user_id?: string | null
        }
        Update: {
          clinic_id?: string
          correct?: boolean
          created_at?: string
          id?: string
          note?: string | null
          usage_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_feedback_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_feedback_usage_id_fkey"
            columns: ["usage_id"]
            referencedRelation: "ai_usage"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_feedback_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_insights: {
        Row: {
          clinic_id: string
          content: Json
          generated_at: string
          generated_by: string | null
          id: string
          kind: string
          model: string | null
        }
        Insert: {
          clinic_id: string
          content: Json
          generated_at?: string
          generated_by?: string | null
          id?: string
          kind?: string
          model?: string | null
        }
        Update: {
          clinic_id?: string
          content?: Json
          generated_at?: string
          generated_by?: string | null
          id?: string
          kind?: string
          model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_insights_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_insights_generated_by_fkey"
            columns: ["generated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_knowledge: {
        Row: {
          answer: string
          clinic_id: string
          created_at: string
          data_fingerprint: string | null
          hit_count: number
          id: string
          kind: string
          last_used_at: string | null
          question: string
          question_norm: string
          source_usage_id: string | null
          tools_used: string[]
          updated_at: string
          verified_by: string | null
        }
        Insert: {
          answer: string
          clinic_id: string
          created_at?: string
          data_fingerprint?: string | null
          hit_count?: number
          id?: string
          kind?: string
          last_used_at?: string | null
          question: string
          question_norm: string
          source_usage_id?: string | null
          tools_used?: string[]
          updated_at?: string
          verified_by?: string | null
        }
        Update: {
          answer?: string
          clinic_id?: string
          created_at?: string
          data_fingerprint?: string | null
          hit_count?: number
          id?: string
          kind?: string
          last_used_at?: string | null
          question?: string
          question_norm?: string
          source_usage_id?: string | null
          tools_used?: string[]
          updated_at?: string
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_knowledge_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_knowledge_source_usage_id_fkey"
            columns: ["source_usage_id"]
            referencedRelation: "ai_usage"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_knowledge_verified_by_fkey"
            columns: ["verified_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage: {
        Row: {
          answer: string | null
          cache_read_tokens: number
          cache_write_tokens: number
          clinic_id: string
          cost_usd: number
          created_at: string
          data_fingerprint: string | null
          feature: string
          id: string
          input_tokens: number
          model: string
          output_tokens: number
          question: string | null
          question_norm: string | null
          status: string
          tools_used: string[]
          user_id: string | null
        }
        Insert: {
          answer?: string | null
          cache_read_tokens?: number
          cache_write_tokens?: number
          clinic_id: string
          cost_usd?: number
          created_at?: string
          data_fingerprint?: string | null
          feature?: string
          id?: string
          input_tokens?: number
          model: string
          output_tokens?: number
          question?: string | null
          question_norm?: string | null
          status?: string
          tools_used?: string[]
          user_id?: string | null
        }
        Update: {
          answer?: string | null
          cache_read_tokens?: number
          cache_write_tokens?: number
          clinic_id?: string
          cost_usd?: number
          created_at?: string
          data_fingerprint?: string | null
          feature?: string
          id?: string
          input_tokens?: number
          model?: string
          output_tokens?: number
          question?: string | null
          question_norm?: string | null
          status?: string
          tools_used?: string[]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_usage_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          clinic_id: string
          id: string
          ip_address: string | null
          module: string
          new_value: Json | null
          patient_id: string | null
          prev_hash: string | null
          previous_value: Json | null
          risk_level: string | null
          row_hash: string | null
          seq: number | null
          session_id: string | null
          timestamp: string
          user_agent: string | null
          user_id: string | null
          user_role: string | null
          visit_id: string | null
        }
        Insert: {
          action: string
          clinic_id: string
          id?: string
          ip_address?: string | null
          module: string
          new_value?: Json | null
          patient_id?: string | null
          prev_hash?: string | null
          previous_value?: Json | null
          risk_level?: string | null
          row_hash?: string | null
          seq?: number | null
          session_id?: string | null
          timestamp?: string
          user_agent?: string | null
          user_id?: string | null
          user_role?: string | null
          visit_id?: string | null
        }
        Update: {
          action?: string
          clinic_id?: string
          id?: string
          ip_address?: string | null
          module?: string
          new_value?: Json | null
          patient_id?: string | null
          prev_hash?: string | null
          previous_value?: Json | null
          risk_level?: string | null
          row_hash?: string | null
          seq?: number | null
          session_id?: string | null
          timestamp?: string
          user_agent?: string | null
          user_id?: string | null
          user_role?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_requests: {
        Row: {
          clinic_id: string
          complaint: string | null
          created_at: string
          dokter_id: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          note: string | null
          patient_name: string
          patient_phone: string
          phone_hash: string
          reference_code: string
          requested_date: string
          requested_time: string
          status: string
        }
        Insert: {
          clinic_id: string
          complaint?: string | null
          created_at?: string
          dokter_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          note?: string | null
          patient_name: string
          patient_phone: string
          phone_hash: string
          reference_code: string
          requested_date: string
          requested_time: string
          status?: string
        }
        Update: {
          clinic_id?: string
          complaint?: string | null
          created_at?: string
          dokter_id?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          note?: string | null
          patient_name?: string
          patient_phone?: string
          phone_hash?: string
          reference_code?: string
          requested_date?: string
          requested_time?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_dokter_id_fkey"
            columns: ["dokter_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_handled_by_fkey"
            columns: ["handled_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      cashier_shifts: {
        Row: {
          actual_cash_idr: number | null
          clinic_id: string
          closed_at: string | null
          closed_by: string | null
          created_at: string
          expected_cash_idr: number
          expected_non_tunai_per_metode: Json
          id: string
          notes: string | null
          opened_at: string
          opened_by: string | null
          opening_cash_idr: number
          shift_date: string
          status: string
          updated_at: string
          variance_idr: number | null
          window_end: string | null
          window_start: string | null
        }
        Insert: {
          actual_cash_idr?: number | null
          clinic_id: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          expected_cash_idr?: number
          expected_non_tunai_per_metode?: Json
          id?: string
          notes?: string | null
          opened_at?: string
          opened_by?: string | null
          opening_cash_idr?: number
          shift_date: string
          status?: string
          updated_at?: string
          variance_idr?: number | null
          window_end?: string | null
          window_start?: string | null
        }
        Update: {
          actual_cash_idr?: number | null
          clinic_id?: string
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          expected_cash_idr?: number
          expected_non_tunai_per_metode?: Json
          id?: string
          notes?: string | null
          opened_at?: string
          opened_by?: string | null
          opening_cash_idr?: number
          shift_date?: string
          status?: string
          updated_at?: string
          variance_idr?: number | null
          window_end?: string | null
          window_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cashier_shifts_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashier_shifts_closed_by_fkey"
            columns: ["closed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cashier_shifts_opened_by_fkey"
            columns: ["opened_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_bonus_rules: {
        Row: {
          bonus_value: number
          clinic_id: string
          created_at: string
          eligible_categories: string[] | null
          id: string
          is_active: boolean
          notes: string | null
          require_payment: boolean
          rule_type: string
          split_method: string
          staff_profile_id: string | null
          target_idr: number
          updated_at: string
        }
        Insert: {
          bonus_value?: number
          clinic_id?: string
          created_at?: string
          eligible_categories?: string[] | null
          id?: string
          is_active?: boolean
          notes?: string | null
          require_payment?: boolean
          rule_type: string
          split_method?: string
          staff_profile_id?: string | null
          target_idr?: number
          updated_at?: string
        }
        Update: {
          bonus_value?: number
          clinic_id?: string
          created_at?: string
          eligible_categories?: string[] | null
          id?: string
          is_active?: boolean
          notes?: string | null
          require_payment?: boolean
          rule_type?: string
          split_method?: string
          staff_profile_id?: string | null
          target_idr?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_bonus_rules_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinic_bonus_rules_staff_profile_id_fkey"
            columns: ["staff_profile_id"]
            referencedRelation: "staff_compensation_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_kpi_thresholds: {
        Row: {
          aging_lancar_min_pct: number
          bahan_ratio_max_pct: number
          case_acceptance_min_pct: number
          clinic_id: string
          collection_ratio_min_pct: number
          lab_ratio_max_pct: number
          overhead_ratio_max_pct: number
          sdm_ratio_max_pct: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          aging_lancar_min_pct?: number
          bahan_ratio_max_pct?: number
          case_acceptance_min_pct?: number
          clinic_id: string
          collection_ratio_min_pct?: number
          lab_ratio_max_pct?: number
          overhead_ratio_max_pct?: number
          sdm_ratio_max_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          aging_lancar_min_pct?: number
          bahan_ratio_max_pct?: number
          case_acceptance_min_pct?: number
          clinic_id?: string
          collection_ratio_min_pct?: number
          lab_ratio_max_pct?: number
          overhead_ratio_max_pct?: number
          sdm_ratio_max_pct?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_kpi_thresholds_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinic_kpi_thresholds_updated_by_fkey"
            columns: ["updated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_rm_counters: {
        Row: {
          clinic_id: string
          last_value: number
        }
        Insert: {
          clinic_id: string
          last_value?: number
        }
        Update: {
          clinic_id?: string
          last_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "clinic_rm_counters_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_settings: {
        Row: {
          clinic_id: string
          id: string
          key: string
          updated_at: string | null
          value: string | null
        }
        Insert: {
          clinic_id: string
          id?: string
          key: string
          updated_at?: string | null
          value?: string | null
        }
        Update: {
          clinic_id?: string
          id?: string
          key?: string
          updated_at?: string | null
          value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_settings_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_subscriptions: {
        Row: {
          billing_cycle: string
          cancel_at_period_end: boolean | null
          clinic_id: string
          created_at: string | null
          current_period_end: string
          current_period_start: string
          id: string
          plan_id: string
          status: string | null
          updated_at: string | null
        }
        Insert: {
          billing_cycle?: string
          cancel_at_period_end?: boolean | null
          clinic_id: string
          created_at?: string | null
          current_period_end: string
          current_period_start?: string
          id?: string
          plan_id: string
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          billing_cycle?: string
          cancel_at_period_end?: boolean | null
          clinic_id?: string
          created_at?: string | null
          current_period_end?: string
          current_period_start?: string
          id?: string
          plan_id?: string
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinic_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_clinic_subscriptions_clinic"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinical_audits: {
        Row: {
          auditor_id: string
          catatan: string | null
          checklist: Json
          clinic_id: string
          completed_at: string | null
          created_at: string
          id: string
          period_month: string
          skor: number | null
          status: string
          updated_at: string
          visit_id: string
        }
        Insert: {
          auditor_id: string
          catatan?: string | null
          checklist?: Json
          clinic_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          period_month: string
          skor?: number | null
          status?: string
          updated_at?: string
          visit_id: string
        }
        Update: {
          auditor_id?: string
          catatan?: string | null
          checklist?: Json
          clinic_id?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          period_month?: string
          skor?: number | null
          status?: string
          updated_at?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinical_audits_auditor_id_fkey"
            columns: ["auditor_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinical_audits_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinical_audits_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      clinical_data: {
        Row: {
          clinic_id: string
          created_at: string | null
          diagnosis_additional_notes: string | null
          diagnosis_list: Json | null
          diastema: string | null
          gigi_anomali: string | null
          id: string
          lain_lain: string | null
          oklusi: string | null
          palatum: string | null
          patient_id: string | null
          supernumery_teeth: string | null
          tanggal_pencatatan: string | null
          torus_mandibularis: string | null
          torus_palatinus: string | null
          total_treatment_cost: number | null
          treatment_list: Json | null
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          diagnosis_additional_notes?: string | null
          diagnosis_list?: Json | null
          diastema?: string | null
          gigi_anomali?: string | null
          id?: string
          lain_lain?: string | null
          oklusi?: string | null
          palatum?: string | null
          patient_id?: string | null
          supernumery_teeth?: string | null
          tanggal_pencatatan?: string | null
          torus_mandibularis?: string | null
          torus_palatinus?: string | null
          total_treatment_cost?: number | null
          treatment_list?: Json | null
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          diagnosis_additional_notes?: string | null
          diagnosis_list?: Json | null
          diastema?: string | null
          gigi_anomali?: string | null
          id?: string
          lain_lain?: string | null
          oklusi?: string | null
          palatum?: string | null
          patient_id?: string | null
          supernumery_teeth?: string | null
          tanggal_pencatatan?: string | null
          torus_mandibularis?: string | null
          torus_palatinus?: string | null
          total_treatment_cost?: number | null
          treatment_list?: Json | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clinical_data_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinical_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clinical_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      clinics: {
        Row: {
          activated_at: string | null
          address: string | null
          city: string | null
          closed_at: string | null
          created_at: string
          email: string | null
          id: string
          kode_wa: string | null
          name: string
          owner_user_id: string | null
          phone: string | null
          province: string | null
          slug: string
          status: string
          suspended_at: string | null
          suspended_reason: string | null
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          activated_at?: string | null
          address?: string | null
          city?: string | null
          closed_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kode_wa?: string | null
          name: string
          owner_user_id?: string | null
          phone?: string | null
          province?: string | null
          slug: string
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          activated_at?: string | null
          address?: string | null
          city?: string | null
          closed_at?: string | null
          created_at?: string
          email?: string | null
          id?: string
          kode_wa?: string | null
          name?: string
          owner_user_id?: string | null
          phone?: string | null
          province?: string | null
          slug?: string
          status?: string
          suspended_at?: string | null
          suspended_reason?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      consent_templates: {
        Row: {
          alternatives: Json
          body_markdown: string
          clinic_id: string | null
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          risks: Json
          title: string
          treatment_category: string
          updated_at: string
        }
        Insert: {
          alternatives?: Json
          body_markdown?: string
          clinic_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          risks?: Json
          title: string
          treatment_category?: string
          updated_at?: string
        }
        Update: {
          alternatives?: Json
          body_markdown?: string
          clinic_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          risks?: Json
          title?: string
          treatment_category?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_templates_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consent_templates_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      data_subject_requests: {
        Row: {
          clinic_id: string
          created_at: string | null
          handled_by: string | null
          id: string
          notes: string | null
          patient_id: string
          request_type: string
          requested_at: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          handled_by?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          request_type: string
          requested_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          handled_by?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          request_type?: string
          requested_at?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_subject_requests_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_subject_requests_handled_by_fkey"
            columns: ["handled_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_subject_requests_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "data_subject_requests_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      dental_lab_order_logs: {
        Row: {
          changed_by: string | null
          clinic_id: string
          created_at: string
          from_status: string | null
          id: string
          notes: string | null
          order_id: string
          to_status: string
        }
        Insert: {
          changed_by?: string | null
          clinic_id: string
          created_at?: string
          from_status?: string | null
          id?: string
          notes?: string | null
          order_id: string
          to_status: string
        }
        Update: {
          changed_by?: string | null
          clinic_id?: string
          created_at?: string
          from_status?: string | null
          id?: string
          notes?: string | null
          order_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "dental_lab_order_logs_changed_by_fkey"
            columns: ["changed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_order_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_order_logs_order_id_fkey"
            columns: ["order_id"]
            referencedRelation: "dental_lab_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      dental_lab_orders: {
        Row: {
          attachment_media_ids: string[]
          clinic_id: string
          created_at: string
          created_by: string | null
          doctor_id: string | null
          estimated_ready_date: string | null
          expense_id: string | null
          id: string
          installed_at: string | null
          instructions: string | null
          is_paid_to_lab: boolean
          lab_cost_idr: number
          lab_id: string | null
          material: string | null
          next_visit_id: string | null
          order_number: string
          patient_id: string
          prosthesis_type: string
          received_at: string | null
          sent_at: string | null
          shade_guide: string | null
          status: string
          tooth_numbers: string[]
          treatment_plan_stage_id: string | null
          updated_at: string
          visit_id: string | null
        }
        Insert: {
          attachment_media_ids?: string[]
          clinic_id: string
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          estimated_ready_date?: string | null
          expense_id?: string | null
          id?: string
          installed_at?: string | null
          instructions?: string | null
          is_paid_to_lab?: boolean
          lab_cost_idr?: number
          lab_id?: string | null
          material?: string | null
          next_visit_id?: string | null
          order_number: string
          patient_id: string
          prosthesis_type?: string
          received_at?: string | null
          sent_at?: string | null
          shade_guide?: string | null
          status?: string
          tooth_numbers?: string[]
          treatment_plan_stage_id?: string | null
          updated_at?: string
          visit_id?: string | null
        }
        Update: {
          attachment_media_ids?: string[]
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          doctor_id?: string | null
          estimated_ready_date?: string | null
          expense_id?: string | null
          id?: string
          installed_at?: string | null
          instructions?: string | null
          is_paid_to_lab?: boolean
          lab_cost_idr?: number
          lab_id?: string | null
          material?: string | null
          next_visit_id?: string | null
          order_number?: string
          patient_id?: string
          prosthesis_type?: string
          received_at?: string | null
          sent_at?: string | null
          shade_guide?: string | null
          status?: string
          tooth_numbers?: string[]
          treatment_plan_stage_id?: string | null
          updated_at?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dental_lab_orders_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_doctor_id_fkey"
            columns: ["doctor_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_expense_id_fkey"
            columns: ["expense_id"]
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_lab_id_fkey"
            columns: ["lab_id"]
            referencedRelation: "dental_labs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_next_visit_id_fkey"
            columns: ["next_visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_treatment_plan_stage_id_fkey"
            columns: ["treatment_plan_stage_id"]
            referencedRelation: "treatment_plan_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dental_lab_orders_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      dental_labs: {
        Row: {
          address: string | null
          clinic_id: string
          contact_person: string | null
          created_at: string
          default_turnaround_days: number
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          clinic_id: string
          contact_person?: string | null
          created_at?: string
          default_turnaround_days?: number
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          clinic_id?: string
          contact_person?: string | null
          created_at?: string
          default_turnaround_days?: number
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dental_labs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      doctor_schedules: {
        Row: {
          clinic_id: string
          created_at: string
          dokter_id: string
          hari: number
          id: string
          is_active: boolean
          jam_mulai: string
          jam_selesai: string
          kapasitas_pasien_per_hari: number | null
          keterangan: string | null
          updated_at: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          dokter_id: string
          hari: number
          id?: string
          is_active?: boolean
          jam_mulai: string
          jam_selesai: string
          kapasitas_pasien_per_hari?: number | null
          keterangan?: string | null
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          dokter_id?: string
          hari?: number
          id?: string
          is_active?: boolean
          jam_mulai?: string
          jam_selesai?: string
          kapasitas_pasien_per_hari?: number | null
          keterangan?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "doctor_schedules_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "doctor_schedules_dokter_id_fkey"
            columns: ["dokter_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          bukti_url: string | null
          clinic_id: string
          created_at: string | null
          deskripsi: string
          id: string
          jumlah: number
          kategori: string
          nomor_nota: string | null
          pemasok: string | null
          recorded_by: string | null
          sumber: string
          tanggal_expense: string
          updated_at: string | null
        }
        Insert: {
          bukti_url?: string | null
          clinic_id: string
          created_at?: string | null
          deskripsi: string
          id?: string
          jumlah: number
          kategori: string
          nomor_nota?: string | null
          pemasok?: string | null
          recorded_by?: string | null
          sumber?: string
          tanggal_expense?: string
          updated_at?: string | null
        }
        Update: {
          bukti_url?: string | null
          clinic_id?: string
          created_at?: string | null
          deskripsi?: string
          id?: string
          jumlah?: number
          kategori?: string
          nomor_nota?: string | null
          pemasok?: string | null
          recorded_by?: string | null
          sumber?: string
          tanggal_expense?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_recorded_by_fkey"
            columns: ["recorded_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      extra_oral_data: {
        Row: {
          bibir: string | null
          bibir_keterangan: string | null
          clinic_id: string
          created_at: string | null
          id: string
          kebiasaan_buruk: string | null
          kelenjar_getah_bening: string | null
          kelenjar_lainnya: string | null
          keterangan: string | null
          kgb_kanan: string | null
          kgb_kanan_sakit: string | null
          kgb_kiri: string | null
          kgb_kiri_sakit: string | null
          otot_pengunyahan: string | null
          patient_id: string | null
          pipi: string | null
          riwayat_perawatan: string | null
          riwayat_perawatan_keterangan: string | null
          riwayat_sosial: string | null
          temporomandibular: string | null
          updated_at: string | null
          wajah: string | null
        }
        Insert: {
          bibir?: string | null
          bibir_keterangan?: string | null
          clinic_id: string
          created_at?: string | null
          id?: string
          kebiasaan_buruk?: string | null
          kelenjar_getah_bening?: string | null
          kelenjar_lainnya?: string | null
          keterangan?: string | null
          kgb_kanan?: string | null
          kgb_kanan_sakit?: string | null
          kgb_kiri?: string | null
          kgb_kiri_sakit?: string | null
          otot_pengunyahan?: string | null
          patient_id?: string | null
          pipi?: string | null
          riwayat_perawatan?: string | null
          riwayat_perawatan_keterangan?: string | null
          riwayat_sosial?: string | null
          temporomandibular?: string | null
          updated_at?: string | null
          wajah?: string | null
        }
        Update: {
          bibir?: string | null
          bibir_keterangan?: string | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          kebiasaan_buruk?: string | null
          kelenjar_getah_bening?: string | null
          kelenjar_lainnya?: string | null
          keterangan?: string | null
          kgb_kanan?: string | null
          kgb_kanan_sakit?: string | null
          kgb_kiri?: string | null
          kgb_kiri_sakit?: string | null
          otot_pengunyahan?: string | null
          patient_id?: string | null
          pipi?: string | null
          riwayat_perawatan?: string | null
          riwayat_perawatan_keterangan?: string | null
          riwayat_sosial?: string | null
          temporomandibular?: string | null
          updated_at?: string | null
          wajah?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "extra_oral_data_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extra_oral_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extra_oral_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_reports: {
        Row: {
          clinic_id: string
          generated_at: string | null
          generated_by: string | null
          id: string
          net_income: number | null
          report_date: string
          report_type: string | null
          total_expenses: number | null
          total_patients: number | null
          total_revenue: number | null
          total_visits: number | null
        }
        Insert: {
          clinic_id: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          net_income?: number | null
          report_date: string
          report_type?: string | null
          total_expenses?: number | null
          total_patients?: number | null
          total_revenue?: number | null
          total_visits?: number | null
        }
        Update: {
          clinic_id?: string
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          net_income?: number | null
          report_date?: string
          report_type?: string | null
          total_expenses?: number | null
          total_patients?: number | null
          total_revenue?: number | null
          total_visits?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_reports_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_reports_generated_by_fkey"
            columns: ["generated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      general_consents: {
        Row: {
          butir: Json
          clinic_id: string
          created_at: string
          created_by: string | null
          dicabut_pada: string | null
          disetujui_pada: string
          id: string
          isi_sha256: string | null
          keluarga_boleh_diberi_info: Json
          patient_id: string
          penanggung_jawab_hubungan: string
          penanggung_jawab_nama: string
          petugas_nama: string
          ttd_penanggung_jawab: string
          ttd_petugas: string
        }
        Insert: {
          butir: Json
          clinic_id: string
          created_at?: string
          created_by?: string | null
          dicabut_pada?: string | null
          disetujui_pada?: string
          id?: string
          isi_sha256?: string | null
          keluarga_boleh_diberi_info?: Json
          patient_id: string
          penanggung_jawab_hubungan: string
          penanggung_jawab_nama: string
          petugas_nama: string
          ttd_penanggung_jawab: string
          ttd_petugas: string
        }
        Update: {
          butir?: Json
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          dicabut_pada?: string | null
          disetujui_pada?: string
          id?: string
          isi_sha256?: string | null
          keluarga_boleh_diberi_info?: Json
          patient_id?: string
          penanggung_jawab_hubungan?: string
          penanggung_jawab_nama?: string
          petugas_nama?: string
          ttd_penanggung_jawab?: string
          ttd_petugas?: string
        }
        Relationships: [
          {
            foreignKeyName: "general_consents_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "general_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "general_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "general_consents_petugas_id_fkey"
            columns: ["petugas_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      informed_consents: {
        Row: {
          clinic_id: string
          consent_content: Json | null
          content_sha256: string | null
          created_at: string
          dijelaskan_pada: string | null
          doctor_name: string
          doctor_signature_data: string | null
          id: string
          keputusan: string
          konsekuensi: string | null
          patient_id: string
          patient_name: string
          petugas_pendamping: string | null
          photo_publication_consent: boolean
          signature_data: string
          signed_at: string | null
          signed_by: string | null
          signer_name: string | null
          signer_relation: string | null
          signer_role: string | null
          template_id: string | null
          title: string
          treatment_type: string
          versi: number
          visit_id: string | null
          witness_name: string | null
          witness_signature_data: string | null
          witness2_name: string | null
          witness2_signature_data: string | null
        }
        Insert: {
          clinic_id: string
          consent_content?: Json | null
          content_sha256?: string | null
          created_at?: string
          dijelaskan_pada?: string | null
          doctor_name: string
          doctor_signature_data?: string | null
          id?: string
          keputusan?: string
          konsekuensi?: string | null
          patient_id: string
          patient_name: string
          petugas_pendamping?: string | null
          photo_publication_consent?: boolean
          signature_data: string
          signed_at?: string | null
          signed_by?: string | null
          signer_name?: string | null
          signer_relation?: string | null
          signer_role?: string | null
          template_id?: string | null
          title: string
          treatment_type: string
          versi?: number
          visit_id?: string | null
          witness_name?: string | null
          witness_signature_data?: string | null
          witness2_name?: string | null
          witness2_signature_data?: string | null
        }
        Update: {
          clinic_id?: string
          consent_content?: Json | null
          content_sha256?: string | null
          created_at?: string
          dijelaskan_pada?: string | null
          doctor_name?: string
          doctor_signature_data?: string | null
          id?: string
          keputusan?: string
          konsekuensi?: string | null
          patient_id?: string
          patient_name?: string
          petugas_pendamping?: string | null
          photo_publication_consent?: boolean
          signature_data?: string
          signed_at?: string | null
          signed_by?: string | null
          signer_name?: string | null
          signer_relation?: string | null
          signer_role?: string | null
          template_id?: string | null
          title?: string
          treatment_type?: string
          versi?: number
          visit_id?: string | null
          witness_name?: string | null
          witness_signature_data?: string | null
          witness2_name?: string | null
          witness2_signature_data?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "informed_consents_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "informed_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "informed_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "informed_consents_signed_by_fkey"
            columns: ["signed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "informed_consents_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      intra_oral_data: {
        Row: {
          clinic_id: string
          created_at: string | null
          dasar_mulut: string | null
          dasar_mulut_keterangan: string | null
          debri: string | null
          debri_regio: string | null
          gingiva: string | null
          gingiva_keterangan: string | null
          hubungan_rahang: string | null
          id: string
          kalkulus: string | null
          kalkulus_regio: string | null
          kelainan_gigi_geligi: string | null
          kelainan_gigi_geligi_keterangan: string | null
          lain_lain: string | null
          lidah: string | null
          lidah_keterangan: string | null
          mukosa: string | null
          mukosa_keterangan: string | null
          palatum: string | null
          palatum_keterangan: string | null
          patient_id: string | null
          perdarahan_papila: string | null
          perdarahan_papila_regio: string | null
          ph_plak: string | null
          ph_plak_tinggi: boolean | null
          ph_saliva: string | null
          ph_saliva_tinggi: boolean | null
          plak: string | null
          plak_regio: string | null
          risiko_karies: string | null
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          dasar_mulut?: string | null
          dasar_mulut_keterangan?: string | null
          debri?: string | null
          debri_regio?: string | null
          gingiva?: string | null
          gingiva_keterangan?: string | null
          hubungan_rahang?: string | null
          id?: string
          kalkulus?: string | null
          kalkulus_regio?: string | null
          kelainan_gigi_geligi?: string | null
          kelainan_gigi_geligi_keterangan?: string | null
          lain_lain?: string | null
          lidah?: string | null
          lidah_keterangan?: string | null
          mukosa?: string | null
          mukosa_keterangan?: string | null
          palatum?: string | null
          palatum_keterangan?: string | null
          patient_id?: string | null
          perdarahan_papila?: string | null
          perdarahan_papila_regio?: string | null
          ph_plak?: string | null
          ph_plak_tinggi?: boolean | null
          ph_saliva?: string | null
          ph_saliva_tinggi?: boolean | null
          plak?: string | null
          plak_regio?: string | null
          risiko_karies?: string | null
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          dasar_mulut?: string | null
          dasar_mulut_keterangan?: string | null
          debri?: string | null
          debri_regio?: string | null
          gingiva?: string | null
          gingiva_keterangan?: string | null
          hubungan_rahang?: string | null
          id?: string
          kalkulus?: string | null
          kalkulus_regio?: string | null
          kelainan_gigi_geligi?: string | null
          kelainan_gigi_geligi_keterangan?: string | null
          lain_lain?: string | null
          lidah?: string | null
          lidah_keterangan?: string | null
          mukosa?: string | null
          mukosa_keterangan?: string | null
          palatum?: string | null
          palatum_keterangan?: string | null
          patient_id?: string | null
          perdarahan_papila?: string | null
          perdarahan_papila_regio?: string | null
          ph_plak?: string | null
          ph_plak_tinggi?: boolean | null
          ph_saliva?: string | null
          ph_saliva_tinggi?: boolean | null
          plak?: string | null
          plak_regio?: string | null
          risiko_karies?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intra_oral_data_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intra_oral_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intra_oral_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          clinic_id: string
          last_number: number | null
          month_key: string
        }
        Insert: {
          clinic_id: string
          last_number?: number | null
          month_key: string
        }
        Update: {
          clinic_id?: string
          last_number?: number | null
          month_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_counters_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      master_bahan: {
        Row: {
          clinic_id: string
          created_at: string | null
          dosis_default: string | null
          education_text: string | null
          faktor_konversi: number | null
          frekuensi_default: string | null
          harga_rata2: number
          id: string
          is_active: boolean | null
          kategori: string | null
          kfa_bentuk_sediaan_nama: string | null
          kfa_nama: string | null
          kfa_verified_at: string | null
          kode_bahan: string
          kode_bentuk_sediaan: string | null
          kode_kfa: string | null
          nama_bahan: string
          satuan_beli: string | null
          satuan_dasar: string
          stok_belum_dihitung: boolean
          stok_minimum: number | null
          stok_saat_ini: number
          supplier: string | null
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          dosis_default?: string | null
          education_text?: string | null
          faktor_konversi?: number | null
          frekuensi_default?: string | null
          harga_rata2?: number
          id?: string
          is_active?: boolean | null
          kategori?: string | null
          kfa_bentuk_sediaan_nama?: string | null
          kfa_nama?: string | null
          kfa_verified_at?: string | null
          kode_bahan: string
          kode_bentuk_sediaan?: string | null
          kode_kfa?: string | null
          nama_bahan: string
          satuan_beli?: string | null
          satuan_dasar: string
          stok_belum_dihitung?: boolean
          stok_minimum?: number | null
          stok_saat_ini?: number
          supplier?: string | null
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          dosis_default?: string | null
          education_text?: string | null
          faktor_konversi?: number | null
          frekuensi_default?: string | null
          harga_rata2?: number
          id?: string
          is_active?: boolean | null
          kategori?: string | null
          kfa_bentuk_sediaan_nama?: string | null
          kfa_nama?: string | null
          kfa_verified_at?: string | null
          kode_bahan?: string
          kode_bentuk_sediaan?: string | null
          kode_kfa?: string | null
          nama_bahan?: string
          satuan_beli?: string | null
          satuan_dasar?: string
          stok_belum_dihitung?: boolean
          stok_minimum?: number | null
          stok_saat_ini?: number
          supplier?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "master_bahan_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      master_obat: {
        Row: {
          clinic_id: string
          created_at: string | null
          dosis_default: string | null
          education_text: string | null
          frekuensi_default: string | null
          harga_satuan: number
          id: string
          is_active: boolean | null
          kode_kfa: string | null
          nama_obat: string
          satuan: string
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          dosis_default?: string | null
          education_text?: string | null
          frekuensi_default?: string | null
          harga_satuan?: number
          id?: string
          is_active?: boolean | null
          kode_kfa?: string | null
          nama_obat: string
          satuan?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          dosis_default?: string | null
          education_text?: string | null
          frekuensi_default?: string | null
          harga_satuan?: number
          id?: string
          is_active?: boolean | null
          kode_kfa?: string | null
          nama_obat?: string
          satuan?: string
        }
        Relationships: [
          {
            foreignKeyName: "master_obat_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      material_batches: {
        Row: {
          clinic_id: string
          created_at: string | null
          harga_satuan: number
          id: string
          material_id: string
          no_batch: string | null
          qty_awal: number
          qty_sisa: number
          tanggal_kadaluarsa: string | null
          tanggal_masuk: string
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          harga_satuan: number
          id?: string
          material_id: string
          no_batch?: string | null
          qty_awal: number
          qty_sisa: number
          tanggal_kadaluarsa?: string | null
          tanggal_masuk?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          harga_satuan?: number
          id?: string
          material_id?: string
          no_batch?: string | null
          qty_awal?: number
          qty_sisa?: number
          tanggal_kadaluarsa?: string | null
          tanggal_masuk?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_batches_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_batches_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
        ]
      }
      material_purchases: {
        Row: {
          clinic_id: string
          created_at: string | null
          harga_satuan_beli: number
          id: string
          jumlah_beli: number
          jumlah_dasar: number
          material_id: string
          no_faktur: string | null
          recorded_by: string | null
          supplier: string | null
          tanggal: string
          tanggal_kadaluarsa: string | null
          total_harga: number | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          harga_satuan_beli: number
          id?: string
          jumlah_beli: number
          jumlah_dasar: number
          material_id: string
          no_faktur?: string | null
          recorded_by?: string | null
          supplier?: string | null
          tanggal?: string
          tanggal_kadaluarsa?: string | null
          total_harga?: number | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          harga_satuan_beli?: number
          id?: string
          jumlah_beli?: number
          jumlah_dasar?: number
          material_id?: string
          no_faktur?: string | null
          recorded_by?: string | null
          supplier?: string | null
          tanggal?: string
          tanggal_kadaluarsa?: string | null
          total_harga?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "material_purchases_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_purchases_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "material_purchases_recorded_by_fkey"
            columns: ["recorded_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_history: {
        Row: {
          alergi: boolean | null
          alergi_detail: string | null
          asam_urat: boolean | null
          asma: boolean | null
          clinic_id: string
          covid19: boolean | null
          created_at: string | null
          diabetes: boolean | null
          epilepsi: boolean | null
          ginjal: boolean | null
          glaukoma: boolean | null
          hemofilia: boolean | null
          hepatitis: boolean | null
          hipertensi: boolean | null
          hiv: boolean | null
          id: string
          jantung: boolean | null
          kanker: boolean | null
          konsumsi_obat: string | null
          osteoporosis: boolean | null
          patient_id: string | null
          reumatik: boolean | null
          riwayat_lain: string | null
          stroke: boolean | null
          thalassemia: boolean | null
          tiroid: boolean | null
          tuberkulosis: boolean | null
          updated_at: string | null
        }
        Insert: {
          alergi?: boolean | null
          alergi_detail?: string | null
          asam_urat?: boolean | null
          asma?: boolean | null
          clinic_id: string
          covid19?: boolean | null
          created_at?: string | null
          diabetes?: boolean | null
          epilepsi?: boolean | null
          ginjal?: boolean | null
          glaukoma?: boolean | null
          hemofilia?: boolean | null
          hepatitis?: boolean | null
          hipertensi?: boolean | null
          hiv?: boolean | null
          id?: string
          jantung?: boolean | null
          kanker?: boolean | null
          konsumsi_obat?: string | null
          osteoporosis?: boolean | null
          patient_id?: string | null
          reumatik?: boolean | null
          riwayat_lain?: string | null
          stroke?: boolean | null
          thalassemia?: boolean | null
          tiroid?: boolean | null
          tuberkulosis?: boolean | null
          updated_at?: string | null
        }
        Update: {
          alergi?: boolean | null
          alergi_detail?: string | null
          asam_urat?: boolean | null
          asma?: boolean | null
          clinic_id?: string
          covid19?: boolean | null
          created_at?: string | null
          diabetes?: boolean | null
          epilepsi?: boolean | null
          ginjal?: boolean | null
          glaukoma?: boolean | null
          hemofilia?: boolean | null
          hepatitis?: boolean | null
          hipertensi?: boolean | null
          hiv?: boolean | null
          id?: string
          jantung?: boolean | null
          kanker?: boolean | null
          konsumsi_obat?: string | null
          osteoporosis?: boolean | null
          patient_id?: string | null
          reumatik?: boolean | null
          riwayat_lain?: string | null
          stroke?: boolean | null
          thalassemia?: boolean | null
          tiroid?: boolean | null
          tuberkulosis?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "medical_history_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_history_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_history_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      medical_record_versions: {
        Row: {
          catatan_dokter: string | null
          change_summary: string | null
          changed_at: string
          changed_by: string
          clinic_id: string
          diagnosa: string | null
          id: string
          keluhan: string | null
          kode_icd10: string | null
          metadata: Json | null
          new_data: Json | null
          patient_id: string
          pemeriksaan_fisik: string | null
          previous_data: Json | null
          reason: string | null
          restored_from: number | null
          terapi: string | null
          version: number
          visit_id: string
        }
        Insert: {
          catatan_dokter?: string | null
          change_summary?: string | null
          changed_at?: string
          changed_by: string
          clinic_id: string
          diagnosa?: string | null
          id?: string
          keluhan?: string | null
          kode_icd10?: string | null
          metadata?: Json | null
          new_data?: Json | null
          patient_id: string
          pemeriksaan_fisik?: string | null
          previous_data?: Json | null
          reason?: string | null
          restored_from?: number | null
          terapi?: string | null
          version: number
          visit_id: string
        }
        Update: {
          catatan_dokter?: string | null
          change_summary?: string | null
          changed_at?: string
          changed_by?: string
          clinic_id?: string
          diagnosa?: string | null
          id?: string
          keluhan?: string | null
          kode_icd10?: string | null
          metadata?: Json | null
          new_data?: Json | null
          patient_id?: string
          pemeriksaan_fisik?: string | null
          previous_data?: Json | null
          reason?: string | null
          restored_from?: number | null
          terapi?: string | null
          version?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "medical_record_versions_changed_by_fkey"
            columns: ["changed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_record_versions_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_record_versions_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_record_versions_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medical_record_versions_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_logs: {
        Row: {
          clinic_id: string
          delivery_error: string | null
          delivery_status: string | null
          delivery_updated_at: string | null
          gateway_response: string | null
          id: string
          message_type: string
          patient_id: string | null
          provider: string | null
          provider_message_id: string | null
          recipient_hash: string | null
          status: string
          timestamp: string
          triggered_by: string | null
          visit_id: string | null
        }
        Insert: {
          clinic_id: string
          delivery_error?: string | null
          delivery_status?: string | null
          delivery_updated_at?: string | null
          gateway_response?: string | null
          id?: string
          message_type: string
          patient_id?: string | null
          provider?: string | null
          provider_message_id?: string | null
          recipient_hash?: string | null
          status: string
          timestamp?: string
          triggered_by?: string | null
          visit_id?: string | null
        }
        Update: {
          clinic_id?: string
          delivery_error?: string | null
          delivery_status?: string | null
          delivery_updated_at?: string | null
          gateway_response?: string | null
          id?: string
          message_type?: string
          patient_id?: string | null
          provider?: string | null
          provider_message_id?: string | null
          recipient_hash?: string | null
          status?: string
          timestamp?: string
          triggered_by?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_triggered_by_fkey"
            columns: ["triggered_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_logs_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      notifikasi: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          isi: string | null
          jenis: string
          judul: string
          kunci: string | null
          penerima_id: string | null
          penerima_role: string | null
          pengirim_id: string | null
          tautan: string | null
        }
        Insert: {
          clinic_id?: string
          created_at?: string
          id?: string
          isi?: string | null
          jenis?: string
          judul: string
          kunci?: string | null
          penerima_id?: string | null
          penerima_role?: string | null
          pengirim_id?: string | null
          tautan?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          isi?: string | null
          jenis?: string
          judul?: string
          kunci?: string | null
          penerima_id?: string | null
          penerima_role?: string | null
          pengirim_id?: string | null
          tautan?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifikasi_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifikasi_penerima_id_fkey"
            columns: ["penerima_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifikasi_pengirim_id_fkey"
            columns: ["pengirim_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifikasi_dibaca: {
        Row: {
          dibaca_at: string
          notifikasi_id: string
          user_id: string
        }
        Insert: {
          dibaca_at?: string
          notifikasi_id: string
          user_id?: string
        }
        Update: {
          dibaca_at?: string
          notifikasi_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifikasi_dibaca_notifikasi_id_fkey"
            columns: ["notifikasi_id"]
            referencedRelation: "notifikasi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifikasi_dibaca_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      odontogram_meta: {
        Row: {
          catatan_odontogram: string | null
          clinic_id: string
          created_at: string | null
          id: string
          patient_id: string | null
          relasi_molar_kanan: string | null
          relasi_molar_kiri: string | null
          updated_at: string | null
        }
        Insert: {
          catatan_odontogram?: string | null
          clinic_id: string
          created_at?: string | null
          id?: string
          patient_id?: string | null
          relasi_molar_kanan?: string | null
          relasi_molar_kiri?: string | null
          updated_at?: string | null
        }
        Update: {
          catatan_odontogram?: string | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          patient_id?: string | null
          relasi_molar_kanan?: string | null
          relasi_molar_kiri?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "odontogram_meta_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "odontogram_meta_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "odontogram_meta_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      overhead_costs: {
        Row: {
          aktif: boolean | null
          catatan: string | null
          clinic_id: string
          created_at: string | null
          id: string
          jumlah_bulanan: number
          kategori: string | null
          nama_biaya: string
          updated_at: string | null
        }
        Insert: {
          aktif?: boolean | null
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          id?: string
          jumlah_bulanan?: number
          kategori?: string | null
          nama_biaya: string
          updated_at?: string | null
        }
        Update: {
          aktif?: boolean | null
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          jumlah_bulanan?: number
          kategori?: string | null
          nama_biaya?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "overhead_costs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      overhead_monthly_target: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string | null
          created_by: string | null
          id: string
          overhead_per_unit_bobot: number | null
          periode: string
          total_bobot_estimasi: number
          total_overhead_bulanan: number
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          overhead_per_unit_bobot?: number | null
          periode: string
          total_bobot_estimasi: number
          total_overhead_bulanan: number
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          overhead_per_unit_bobot?: number | null
          periode?: string
          total_bobot_estimasi?: number
          total_overhead_bulanan?: number
        }
        Relationships: [
          {
            foreignKeyName: "overhead_monthly_target_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overhead_monthly_target_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_media: {
        Row: {
          caption: string | null
          case_label: string | null
          category: string
          clinic_id: string
          clinical_angle: string | null
          clinical_phase: string | null
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          display_order: number | null
          file_type: string | null
          file_url: string
          filename: string
          id: string
          notes: string | null
          patient_id: string
          taken_at: string | null
          treatment_plan_case_id: string | null
          visit_id: string | null
        }
        Insert: {
          caption?: string | null
          case_label?: string | null
          category: string
          clinic_id: string
          clinical_angle?: string | null
          clinical_phase?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_order?: number | null
          file_type?: string | null
          file_url: string
          filename: string
          id?: string
          notes?: string | null
          patient_id: string
          taken_at?: string | null
          treatment_plan_case_id?: string | null
          visit_id?: string | null
        }
        Update: {
          caption?: string | null
          case_label?: string | null
          category?: string
          clinic_id?: string
          clinical_angle?: string | null
          clinical_phase?: string | null
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          display_order?: number | null
          file_type?: string | null
          file_url?: string
          filename?: string
          id?: string
          notes?: string | null
          patient_id?: string
          taken_at?: string | null
          treatment_plan_case_id?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_media_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_media_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_media_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_media_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_media_treatment_plan_case_id_fkey"
            columns: ["treatment_plan_case_id"]
            referencedRelation: "treatment_plan_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_media_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_referrals: {
        Row: {
          anamnesis: string | null
          clinic_id: string
          created_at: string | null
          date: string | null
          deleted_at: string | null
          deleted_by: string | null
          diagnosis: string | null
          doctor_name: string
          id: string
          patient_id: string
          physical_exam: string | null
          place: string | null
          referral_number: string | null
          therapy: string | null
          to_doctor: string
          to_hospital: string
          to_specialist: string
          visit_id: string | null
        }
        Insert: {
          anamnesis?: string | null
          clinic_id: string
          created_at?: string | null
          date?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          diagnosis?: string | null
          doctor_name: string
          id?: string
          patient_id: string
          physical_exam?: string | null
          place?: string | null
          referral_number?: string | null
          therapy?: string | null
          to_doctor: string
          to_hospital: string
          to_specialist: string
          visit_id?: string | null
        }
        Update: {
          anamnesis?: string | null
          clinic_id?: string
          created_at?: string | null
          date?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          diagnosis?: string | null
          doctor_name?: string
          id?: string
          patient_id?: string
          physical_exam?: string | null
          place?: string | null
          referral_number?: string | null
          therapy?: string | null
          to_doctor?: string
          to_hospital?: string
          to_specialist?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_referrals_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_referrals_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_referrals_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_referrals_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_referrals_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_visits: {
        Row: {
          chief_complaint: string | null
          clinic_id: string
          created_at: string | null
          id: string
          patient_id: string
          treatment_notes: string | null
          visit_date: string | null
        }
        Insert: {
          chief_complaint?: string | null
          clinic_id: string
          created_at?: string | null
          id?: string
          patient_id: string
          treatment_notes?: string | null
          visit_date?: string | null
        }
        Update: {
          chief_complaint?: string | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          patient_id?: string
          treatment_notes?: string | null
          visit_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "patient_visits_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_visits_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_visits_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          agama: string | null
          alamat: string | null
          alamat_detail: string | null
          berat_badan: number | null
          clinic_id: string
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          desa: string | null
          dokter_gigi_keluarga: string | null
          dokter_keluarga: string | null
          foto_profile: string | null
          golongan_darah: string | null
          id: string
          identitas_alternatif_jenis: string | null
          jaminan_kesehatan: string | null
          jenis_kelamin: string | null
          kabupaten: string | null
          kecamatan: string | null
          keluhan_awal: string | null
          kode_desa: string | null
          kode_kabupaten: string | null
          kode_kecamatan: string | null
          kode_pos: string | null
          kode_provinsi: string | null
          migrasi_id: string | null
          nama_ibu_kandung: string | null
          nama_kk: string | null
          nama_lengkap: string
          negara: string | null
          nik: string | null
          nik_ibu: string | null
          no_rm: string
          no_rm_lama: string | null
          no_telepon: string | null
          no_wa: string | null
          pekerjaan: string | null
          pendidikan_terakhir: string | null
          provinsi: string | null
          registered_by: string | null
          rt: string | null
          rujukan_dari: string | null
          rw: string | null
          satusehat_last_synced_at: string | null
          satusehat_patient_id: string | null
          status: string | null
          status_pernikahan: string | null
          tanggal_lahir: string | null
          tempat_lahir: string | null
          tinggi_badan: number | null
          umur: number | null
          updated_at: string | null
          wa_consent: boolean
        }
        Insert: {
          agama?: string | null
          alamat?: string | null
          alamat_detail?: string | null
          berat_badan?: number | null
          clinic_id: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          desa?: string | null
          dokter_gigi_keluarga?: string | null
          dokter_keluarga?: string | null
          foto_profile?: string | null
          golongan_darah?: string | null
          id?: string
          identitas_alternatif_jenis?: string | null
          jaminan_kesehatan?: string | null
          jenis_kelamin?: string | null
          kabupaten?: string | null
          kecamatan?: string | null
          keluhan_awal?: string | null
          kode_desa?: string | null
          kode_kabupaten?: string | null
          kode_kecamatan?: string | null
          kode_pos?: string | null
          kode_provinsi?: string | null
          migrasi_id?: string | null
          nama_ibu_kandung?: string | null
          nama_kk?: string | null
          nama_lengkap: string
          negara?: string | null
          nik?: string | null
          nik_ibu?: string | null
          no_rm: string
          no_rm_lama?: string | null
          no_telepon?: string | null
          no_wa?: string | null
          pekerjaan?: string | null
          pendidikan_terakhir?: string | null
          provinsi?: string | null
          registered_by?: string | null
          rt?: string | null
          rujukan_dari?: string | null
          rw?: string | null
          satusehat_last_synced_at?: string | null
          satusehat_patient_id?: string | null
          status?: string | null
          status_pernikahan?: string | null
          tanggal_lahir?: string | null
          tempat_lahir?: string | null
          tinggi_badan?: number | null
          umur?: number | null
          updated_at?: string | null
          wa_consent?: boolean
        }
        Update: {
          agama?: string | null
          alamat?: string | null
          alamat_detail?: string | null
          berat_badan?: number | null
          clinic_id?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          desa?: string | null
          dokter_gigi_keluarga?: string | null
          dokter_keluarga?: string | null
          foto_profile?: string | null
          golongan_darah?: string | null
          id?: string
          identitas_alternatif_jenis?: string | null
          jaminan_kesehatan?: string | null
          jenis_kelamin?: string | null
          kabupaten?: string | null
          kecamatan?: string | null
          keluhan_awal?: string | null
          kode_desa?: string | null
          kode_kabupaten?: string | null
          kode_kecamatan?: string | null
          kode_pos?: string | null
          kode_provinsi?: string | null
          migrasi_id?: string | null
          nama_ibu_kandung?: string | null
          nama_kk?: string | null
          nama_lengkap?: string
          negara?: string | null
          nik?: string | null
          nik_ibu?: string | null
          no_rm?: string
          no_rm_lama?: string | null
          no_telepon?: string | null
          no_wa?: string | null
          pekerjaan?: string | null
          pendidikan_terakhir?: string | null
          provinsi?: string | null
          registered_by?: string | null
          rt?: string | null
          rujukan_dari?: string | null
          rw?: string | null
          satusehat_last_synced_at?: string | null
          satusehat_patient_id?: string | null
          status?: string | null
          status_pernikahan?: string | null
          tanggal_lahir?: string | null
          tempat_lahir?: string | null
          tinggi_badan?: number | null
          umur?: number | null
          updated_at?: string | null
          wa_consent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "patients_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patients_registered_by_fkey"
            columns: ["registered_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_installment_claims: {
        Row: {
          amount_idr: number
          clinic_id: string
          created_at: string
          created_by: string | null
          id: string
          installment_id: string
          payment_id: string
          updated_at: string
        }
        Insert: {
          amount_idr: number
          clinic_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id: string
          payment_id: string
          updated_at?: string
        }
        Update: {
          amount_idr?: number
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          installment_id?: string
          payment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_installment_claims_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_installment_claims_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_installment_claims_installment_id_fkey"
            columns: ["installment_id"]
            referencedRelation: "treatment_plan_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_installment_claims_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_receipts: {
        Row: {
          amount_idr: number
          clinic_id: string
          created_at: string
          id: string
          metode_pembayaran: string
          notes: string | null
          payment_id: string
          received_at: string
          received_by: string | null
          source: string
        }
        Insert: {
          amount_idr: number
          clinic_id: string
          created_at?: string
          id?: string
          metode_pembayaran?: string
          notes?: string | null
          payment_id: string
          received_at?: string
          received_by?: string | null
          source?: string
        }
        Update: {
          amount_idr?: number
          clinic_id?: string
          created_at?: string
          id?: string
          metode_pembayaran?: string
          notes?: string | null
          payment_id?: string
          received_at?: string
          received_by?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_receipts_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_receipts_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_receipts_received_by_fkey"
            columns: ["received_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          biaya_tambahan: number | null
          clinic_id: string
          created_at: string | null
          diskon: number | null
          id: string
          invoice_number: string
          jumlah_bayar: number | null
          kembalian: number | null
          keterangan_tambahan: string | null
          metode_pembayaran: string | null
          patient_id: string | null
          processed_by: string | null
          status_pembayaran: string | null
          tanggal_pembayaran: string | null
          total_bayar: number
          total_treatment: number
          updated_at: string | null
          visit_id: string | null
          wa_sent: boolean | null
        }
        Insert: {
          biaya_tambahan?: number | null
          clinic_id: string
          created_at?: string | null
          diskon?: number | null
          id?: string
          invoice_number: string
          jumlah_bayar?: number | null
          kembalian?: number | null
          keterangan_tambahan?: string | null
          metode_pembayaran?: string | null
          patient_id?: string | null
          processed_by?: string | null
          status_pembayaran?: string | null
          tanggal_pembayaran?: string | null
          total_bayar: number
          total_treatment?: number
          updated_at?: string | null
          visit_id?: string | null
          wa_sent?: boolean | null
        }
        Update: {
          biaya_tambahan?: number | null
          clinic_id?: string
          created_at?: string | null
          diskon?: number | null
          id?: string
          invoice_number?: string
          jumlah_bayar?: number | null
          kembalian?: number | null
          keterangan_tambahan?: string | null
          metode_pembayaran?: string | null
          patient_id?: string | null
          processed_by?: string | null
          status_pembayaran?: string | null
          tanggal_pembayaran?: string | null
          total_bayar?: number
          total_treatment?: number
          updated_at?: string | null
          visit_id?: string | null
          wa_sent?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_processed_by_fkey"
            columns: ["processed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_fee_details: {
        Row: {
          basis_fee_idr: number
          biaya_bahan_idr: number
          biaya_lab_idr: number
          biaya_overhead_idr: number
          clinic_id: string
          detail_kind: string
          fee_amount_idr: number
          fee_rate_applied: number | null
          fee_type_applied: string | null
          harga_jual_net_idr: number
          id: string
          modal_mode_applied: string | null
          payment_receipt_id: string | null
          payroll_item_id: string
          quantity: number
          treatment_name: string
          visit_date: string
          visit_id: string | null
          visit_treatment_id: string | null
        }
        Insert: {
          basis_fee_idr?: number
          biaya_bahan_idr?: number
          biaya_lab_idr?: number
          biaya_overhead_idr?: number
          clinic_id: string
          detail_kind?: string
          fee_amount_idr?: number
          fee_rate_applied?: number | null
          fee_type_applied?: string | null
          harga_jual_net_idr?: number
          id?: string
          modal_mode_applied?: string | null
          payment_receipt_id?: string | null
          payroll_item_id: string
          quantity?: number
          treatment_name: string
          visit_date: string
          visit_id?: string | null
          visit_treatment_id?: string | null
        }
        Update: {
          basis_fee_idr?: number
          biaya_bahan_idr?: number
          biaya_lab_idr?: number
          biaya_overhead_idr?: number
          clinic_id?: string
          detail_kind?: string
          fee_amount_idr?: number
          fee_rate_applied?: number | null
          fee_type_applied?: string | null
          harga_jual_net_idr?: number
          id?: string
          modal_mode_applied?: string | null
          payment_receipt_id?: string | null
          payroll_item_id?: string
          quantity?: number
          treatment_name?: string
          visit_date?: string
          visit_id?: string | null
          visit_treatment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payroll_fee_details_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_fee_details_payment_receipt_id_fkey"
            columns: ["payment_receipt_id"]
            referencedRelation: "payment_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_fee_details_payroll_item_id_fkey"
            columns: ["payroll_item_id"]
            referencedRelation: "payroll_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_fee_details_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_fee_details_visit_treatment_id_fkey"
            columns: ["visit_treatment_id"]
            referencedRelation: "visit_treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_items: {
        Row: {
          auto_bonus_idr: number
          base_salary_idr: number
          clinic_id: string
          compensation_scheme_snapshot: string
          fixed_allowance_idr: number
          gross_revenue_idr: number
          id: string
          manual_bonus_idr: number
          manual_deduction_idr: number
          net_fee_basis_idr: number
          net_payout_idr: number
          notes: string | null
          patient_count: number
          payroll_run_id: string
          staff_category_snapshot: string
          staff_name_snapshot: string
          staff_profile_id: string
          threshold_reached: boolean
          total_fee_idr: number
          total_modal_deducted_idr: number
          treatment_count: number
        }
        Insert: {
          auto_bonus_idr?: number
          base_salary_idr?: number
          clinic_id: string
          compensation_scheme_snapshot: string
          fixed_allowance_idr?: number
          gross_revenue_idr?: number
          id?: string
          manual_bonus_idr?: number
          manual_deduction_idr?: number
          net_fee_basis_idr?: number
          net_payout_idr?: number
          notes?: string | null
          patient_count?: number
          payroll_run_id: string
          staff_category_snapshot: string
          staff_name_snapshot: string
          staff_profile_id: string
          threshold_reached?: boolean
          total_fee_idr?: number
          total_modal_deducted_idr?: number
          treatment_count?: number
        }
        Update: {
          auto_bonus_idr?: number
          base_salary_idr?: number
          clinic_id?: string
          compensation_scheme_snapshot?: string
          fixed_allowance_idr?: number
          gross_revenue_idr?: number
          id?: string
          manual_bonus_idr?: number
          manual_deduction_idr?: number
          net_fee_basis_idr?: number
          net_payout_idr?: number
          notes?: string | null
          patient_count?: number
          payroll_run_id?: string
          staff_category_snapshot?: string
          staff_name_snapshot?: string
          staff_profile_id?: string
          threshold_reached?: boolean
          total_fee_idr?: number
          total_modal_deducted_idr?: number
          treatment_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_items_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_payroll_run_id_fkey"
            columns: ["payroll_run_id"]
            referencedRelation: "payroll_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_items_staff_profile_id_fkey"
            columns: ["staff_profile_id"]
            referencedRelation: "staff_compensation_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_runs: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          calculated_at: string | null
          calculated_by: string | null
          clinic_id: string
          created_at: string
          expense_id: string | null
          grand_total_idr: number
          id: string
          notes: string | null
          paid_at: string | null
          period_month: string
          status: string
          total_base_salary_idr: number
          total_bonus_idr: number
          total_deduction_idr: number
          total_fee_idr: number
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          calculated_at?: string | null
          calculated_by?: string | null
          clinic_id: string
          created_at?: string
          expense_id?: string | null
          grand_total_idr?: number
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_month: string
          status?: string
          total_base_salary_idr?: number
          total_bonus_idr?: number
          total_deduction_idr?: number
          total_fee_idr?: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          calculated_at?: string | null
          calculated_by?: string | null
          clinic_id?: string
          created_at?: string
          expense_id?: string | null
          grand_total_idr?: number
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_month?: string
          status?: string
          total_base_salary_idr?: number
          total_bonus_idr?: number
          total_deduction_idr?: number
          total_fee_idr?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_runs_approved_by_fkey"
            columns: ["approved_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_calculated_by_fkey"
            columns: ["calculated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_runs_expense_id_fkey"
            columns: ["expense_id"]
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      periodontal_data: {
        Row: {
          bop: string | null
          calculus: string | null
          clinic_id: string
          created_at: string | null
          furkasi: string | null
          id: string
          kondisi_gingiva: string | null
          kondisi_mukosa: string | null
          mobility: string | null
          ohi_s: string | null
          patient_id: string | null
          plak_indeks: string | null
          pocket_depth: string | null
          resesi_gingiva: string | null
          updated_at: string | null
        }
        Insert: {
          bop?: string | null
          calculus?: string | null
          clinic_id: string
          created_at?: string | null
          furkasi?: string | null
          id?: string
          kondisi_gingiva?: string | null
          kondisi_mukosa?: string | null
          mobility?: string | null
          ohi_s?: string | null
          patient_id?: string | null
          plak_indeks?: string | null
          pocket_depth?: string | null
          resesi_gingiva?: string | null
          updated_at?: string | null
        }
        Update: {
          bop?: string | null
          calculus?: string | null
          clinic_id?: string
          created_at?: string | null
          furkasi?: string | null
          id?: string
          kondisi_gingiva?: string | null
          kondisi_mukosa?: string | null
          mobility?: string | null
          ohi_s?: string | null
          patient_id?: string | null
          plak_indeks?: string | null
          pocket_depth?: string | null
          resesi_gingiva?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "periodontal_data_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periodontal_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "periodontal_data_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      permissions: {
        Row: {
          action: string
          created_at: string | null
          description: string | null
          id: string
          module: string
          name: string
        }
        Insert: {
          action: string
          created_at?: string | null
          description?: string | null
          id?: string
          module: string
          name: string
        }
        Update: {
          action?: string
          created_at?: string | null
          description?: string | null
          id?: string
          module?: string
          name?: string
        }
        Relationships: []
      }
      queue_display_links: {
        Row: {
          clinic_id: string
          created_at: string
          created_by: string | null
          id: string
          label: string
          last_seen_at: string | null
          revoked_at: string | null
          token_hash: string
          token_hint: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          last_seen_at?: string | null
          revoked_at?: string | null
          token_hash: string
          token_hint: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          last_seen_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          token_hint?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_display_links_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      recall_contacts: {
        Row: {
          channel: string
          clinic_id: string
          contacted_by: string | null
          created_at: string
          id: string
          patient_id: string
        }
        Insert: {
          channel?: string
          clinic_id: string
          contacted_by?: string | null
          created_at?: string
          id?: string
          patient_id: string
        }
        Update: {
          channel?: string
          clinic_id?: string
          contacted_by?: string | null
          created_at?: string
          id?: string
          patient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recall_contacts_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_contacts_contacted_by_fkey"
            columns: ["contacted_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_contacts_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_contacts_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      recall_jadwal: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string
          diputuskan_at: string | null
          diputuskan_oleh: string | null
          ditangani_at: string | null
          ditangani_oleh: string | null
          ditutup_oleh_visit_id: string | null
          dokter_id: string | null
          id: string
          interval_hari: number | null
          keputusan: string
          patient_id: string
          status: string | null
          status_diubah_at: string | null
          status_diubah_oleh: string | null
          sumber: string
          tanggal_target: string | null
          tujuan: string | null
          updated_at: string
          visit_id: string
          wa_awal_at: string | null
          wa_dijawab_at: string | null
          wa_jawaban: string | null
          wa_petunjuk_at: string | null
          wa_ulang_at: string | null
          wajib: boolean
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string
          diputuskan_at?: string | null
          diputuskan_oleh?: string | null
          ditangani_at?: string | null
          ditangani_oleh?: string | null
          ditutup_oleh_visit_id?: string | null
          dokter_id?: string | null
          id?: string
          interval_hari?: number | null
          keputusan: string
          patient_id: string
          status?: string | null
          status_diubah_at?: string | null
          status_diubah_oleh?: string | null
          sumber?: string
          tanggal_target?: string | null
          tujuan?: string | null
          updated_at?: string
          visit_id: string
          wa_awal_at?: string | null
          wa_dijawab_at?: string | null
          wa_jawaban?: string | null
          wa_petunjuk_at?: string | null
          wa_ulang_at?: string | null
          wajib?: boolean
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string
          diputuskan_at?: string | null
          diputuskan_oleh?: string | null
          ditangani_at?: string | null
          ditangani_oleh?: string | null
          ditutup_oleh_visit_id?: string | null
          dokter_id?: string | null
          id?: string
          interval_hari?: number | null
          keputusan?: string
          patient_id?: string
          status?: string | null
          status_diubah_at?: string | null
          status_diubah_oleh?: string | null
          sumber?: string
          tanggal_target?: string | null
          tujuan?: string | null
          updated_at?: string
          visit_id?: string
          wa_awal_at?: string | null
          wa_dijawab_at?: string | null
          wa_jawaban?: string | null
          wa_petunjuk_at?: string | null
          wa_ulang_at?: string | null
          wajib?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "recall_jadwal_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_diputuskan_oleh_fkey"
            columns: ["diputuskan_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_ditangani_oleh_fkey"
            columns: ["ditangani_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_ditutup_oleh_visit_id_fkey"
            columns: ["ditutup_oleh_visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_dokter_id_fkey"
            columns: ["dokter_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_status_diubah_oleh_fkey"
            columns: ["status_diubah_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_jadwal_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      recall_sop: {
        Row: {
          clinic_id: string
          diubah_oleh: string | null
          id: string
          interval_hari: number | null
          perlu: boolean
          treatment_id: string
          tujuan: string | null
          updated_at: string
          wajib: boolean
        }
        Insert: {
          clinic_id?: string
          diubah_oleh?: string | null
          id?: string
          interval_hari?: number | null
          perlu?: boolean
          treatment_id: string
          tujuan?: string | null
          updated_at?: string
          wajib?: boolean
        }
        Update: {
          clinic_id?: string
          diubah_oleh?: string | null
          id?: string
          interval_hari?: number | null
          perlu?: boolean
          treatment_id?: string
          tujuan?: string | null
          updated_at?: string
          wajib?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "recall_sop_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_sop_diubah_oleh_fkey"
            columns: ["diubah_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_sop_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recall_sop_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
        ]
      }
      reminder_logs: {
        Row: {
          clinic_id: string
          error_message: string | null
          id: string
          reminder_type: string
          sent_at: string | null
          status: string
          visit_id: string | null
        }
        Insert: {
          clinic_id: string
          error_message?: string | null
          id?: string
          reminder_type: string
          sent_at?: string | null
          status: string
          visit_id?: string | null
        }
        Update: {
          clinic_id?: string
          error_message?: string | null
          id?: string
          reminder_type?: string
          sent_at?: string | null
          status?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reminder_logs_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_id: string
          role_id: string
        }
        Insert: {
          permission_id: string
          role_id: string
        }
        Update: {
          permission_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_id_fkey"
            columns: ["permission_id"]
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string | null
          description: string | null
          id: string
          is_system: boolean | null
          name: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_system?: boolean | null
          name: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          id?: string
          is_system?: boolean | null
          name?: string
        }
        Relationships: []
      }
      satusehat_consents: {
        Row: {
          clinic_id: string
          consent_date: string | null
          consent_given: boolean
          created_at: string | null
          id: string
          notes: string | null
          patient_id: string
          recorded_by: string | null
        }
        Insert: {
          clinic_id: string
          consent_date?: string | null
          consent_given?: boolean
          created_at?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          recorded_by?: string | null
        }
        Update: {
          clinic_id?: string
          consent_date?: string | null
          consent_given?: boolean
          created_at?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "satusehat_consents_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_consents_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_consents_recorded_by_fkey"
            columns: ["recorded_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      satusehat_locations: {
        Row: {
          clinic_id: string
          created_at: string | null
          id: string
          is_default: boolean | null
          nama_unit: string
          satusehat_location_id: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          nama_unit: string
          satusehat_location_id?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          id?: string
          is_default?: boolean | null
          nama_unit?: string
          satusehat_location_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "satusehat_locations_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      satusehat_log_api: {
        Row: {
          client_id: string | null
          durasi_ms: number
          endpoint: string
          id: number
          kode_galat: string | null
          lingkungan: string
          metode: string
          organization_id: string | null
          parameter: string[]
          percobaan: number
          status: number
          waktu: string
        }
        Insert: {
          client_id?: string | null
          durasi_ms: number
          endpoint: string
          id?: never
          kode_galat?: string | null
          lingkungan: string
          metode: string
          organization_id?: string | null
          parameter?: string[]
          percobaan?: number
          status: number
          waktu?: string
        }
        Update: {
          client_id?: string | null
          durasi_ms?: number
          endpoint?: string
          id?: never
          kode_galat?: string | null
          lingkungan?: string
          metode?: string
          organization_id?: string | null
          parameter?: string[]
          percobaan?: number
          status?: number
          waktu?: string
        }
        Relationships: []
      }
      satusehat_organizations: {
        Row: {
          client_id: string | null
          clinic_id: string
          environment: string
          registered_at: string | null
          satusehat_organization_id: string | null
          updated_at: string | null
        }
        Insert: {
          client_id?: string | null
          clinic_id: string
          environment?: string
          registered_at?: string | null
          satusehat_organization_id?: string | null
          updated_at?: string | null
        }
        Update: {
          client_id?: string | null
          clinic_id?: string
          environment?: string
          registered_at?: string | null
          satusehat_organization_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "satusehat_organizations_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      satusehat_outbox: {
        Row: {
          attempt_count: number
          clinic_id: string
          created_at: string | null
          id: string
          last_attempt_at: string | null
          last_error: string | null
          next_retry_at: string | null
          payload: Json
          related_patient_id: string | null
          related_visit_id: string | null
          resource_type: string
          satusehat_resource_id: string | null
          status: string
          trigger_source: string | null
          triggered_by: string | null
          updated_at: string | null
        }
        Insert: {
          attempt_count?: number
          clinic_id: string
          created_at?: string | null
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          next_retry_at?: string | null
          payload: Json
          related_patient_id?: string | null
          related_visit_id?: string | null
          resource_type: string
          satusehat_resource_id?: string | null
          status?: string
          trigger_source?: string | null
          triggered_by?: string | null
          updated_at?: string | null
        }
        Update: {
          attempt_count?: number
          clinic_id?: string
          created_at?: string | null
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          next_retry_at?: string | null
          payload?: Json
          related_patient_id?: string | null
          related_visit_id?: string | null
          resource_type?: string
          satusehat_resource_id?: string | null
          status?: string
          trigger_source?: string | null
          triggered_by?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "satusehat_outbox_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_outbox_related_patient_id_fkey"
            columns: ["related_patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_outbox_related_patient_id_fkey"
            columns: ["related_patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_outbox_related_visit_id_fkey"
            columns: ["related_visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "satusehat_outbox_triggered_by_fkey"
            columns: ["triggered_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      satusehat_token_cache: {
        Row: {
          access_token: string
          environment: string
          expires_at: string
          id: number
          updated_at: string | null
        }
        Insert: {
          access_token: string
          environment: string
          expires_at: string
          id?: number
          updated_at?: string | null
        }
        Update: {
          access_token?: string
          environment?: string
          expires_at?: string
          id?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      satusehat_verification_runs: {
        Row: {
          created_at: string
          environment: string
          id: string
          passed: boolean
          report: Json
          visit_id: string | null
        }
        Insert: {
          created_at?: string
          environment?: string
          id?: string
          passed: boolean
          report: Json
          visit_id?: string | null
        }
        Update: {
          created_at?: string
          environment?: string
          id?: string
          passed?: boolean
          report?: Json
          visit_id?: string | null
        }
        Relationships: []
      }
      soap_templates: {
        Row: {
          bawaan_perlu_ditinjau: boolean
          clinic_id: string
          created_at: string
          diagnosa: string | null
          id: string
          keluhan: string | null
          pemeriksaan_fisik: string | null
          terapi: string | null
          treatment_type: string
          updated_at: string
        }
        Insert: {
          bawaan_perlu_ditinjau?: boolean
          clinic_id: string
          created_at?: string
          diagnosa?: string | null
          id?: string
          keluhan?: string | null
          pemeriksaan_fisik?: string | null
          terapi?: string | null
          treatment_type: string
          updated_at?: string
        }
        Update: {
          bawaan_perlu_ditinjau?: boolean
          clinic_id?: string
          created_at?: string
          diagnosa?: string | null
          id?: string
          keluhan?: string | null
          pemeriksaan_fisik?: string | null
          terapi?: string | null
          treatment_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "soap_templates_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_compensation_profiles: {
        Row: {
          base_salary_idr: number
          clinic_id: string
          compensation_scheme: string
          created_at: string
          default_fee_type: string
          default_fee_value: number
          discount_policy: string
          fee_basis: string
          fixed_allowance_idr: number
          full_name: string
          id: string
          is_active: boolean
          min_revenue_threshold_idr: number
          modal_deduction_mode: string
          nominal_per_recall_idr: number
          staff_category: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          base_salary_idr?: number
          clinic_id: string
          compensation_scheme?: string
          created_at?: string
          default_fee_type?: string
          default_fee_value?: number
          discount_policy?: string
          fee_basis?: string
          fixed_allowance_idr?: number
          full_name: string
          id?: string
          is_active?: boolean
          min_revenue_threshold_idr?: number
          modal_deduction_mode?: string
          nominal_per_recall_idr?: number
          staff_category: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          base_salary_idr?: number
          clinic_id?: string
          compensation_scheme?: string
          created_at?: string
          default_fee_type?: string
          default_fee_value?: number
          discount_policy?: string
          fee_basis?: string
          fixed_allowance_idr?: number
          full_name?: string
          id?: string
          is_active?: boolean
          min_revenue_threshold_idr?: number
          modal_deduction_mode?: string
          nominal_per_recall_idr?: number
          staff_category?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_compensation_profiles_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_compensation_profiles_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_fee_tiers: {
        Row: {
          clinic_id: string
          created_at: string
          fee_percent: number
          id: string
          max_basis_idr: number | null
          min_basis_idr: number
          staff_profile_id: string
          tier_order: number
        }
        Insert: {
          clinic_id?: string
          created_at?: string
          fee_percent: number
          id?: string
          max_basis_idr?: number | null
          min_basis_idr?: number
          staff_profile_id: string
          tier_order: number
        }
        Update: {
          clinic_id?: string
          created_at?: string
          fee_percent?: number
          id?: string
          max_basis_idr?: number | null
          min_basis_idr?: number
          staff_profile_id?: string
          tier_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "staff_fee_tiers_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_fee_tiers_staff_profile_id_fkey"
            columns: ["staff_profile_id"]
            referencedRelation: "staff_compensation_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_treatment_fee_rules: {
        Row: {
          clinic_id: string
          created_at: string
          fee_type: string
          fee_value: number
          id: string
          modal_deduction_mode: string | null
          staff_profile_id: string
          treatment_category: string | null
          treatment_id: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          fee_type: string
          fee_value: number
          id?: string
          modal_deduction_mode?: string | null
          staff_profile_id: string
          treatment_category?: string | null
          treatment_id?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          fee_type?: string
          fee_value?: number
          id?: string
          modal_deduction_mode?: string | null
          staff_profile_id?: string
          treatment_category?: string | null
          treatment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "staff_treatment_fee_rules_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_treatment_fee_rules_staff_profile_id_fkey"
            columns: ["staff_profile_id"]
            referencedRelation: "staff_compensation_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_treatment_fee_rules_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_treatment_fee_rules_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
        ]
      }
      stok_movements: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string | null
          created_by: string | null
          harga_saat_itu: number | null
          id: string
          jumlah: number
          material_id: string
          referensi_id: string | null
          referensi_tipe: string | null
          stok_sebelum: number
          stok_sesudah: number
          tipe: string
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          harga_saat_itu?: number | null
          id?: string
          jumlah: number
          material_id: string
          referensi_id?: string | null
          referensi_tipe?: string | null
          stok_sebelum: number
          stok_sesudah: number
          tipe: string
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          harga_saat_itu?: number | null
          id?: string
          jumlah?: number
          material_id?: string
          referensi_id?: string | null
          referensi_tipe?: string | null
          stok_sebelum?: number
          stok_sesudah?: number
          tipe?: string
        }
        Relationships: [
          {
            foreignKeyName: "stok_movements_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stok_movements_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stok_movements_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
        ]
      }
      stok_opname: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string | null
          dilakukan_oleh: string | null
          id: string
          material_id: string
          selisih: number | null
          stok_fisik: number
          stok_sistem: number
          tanggal: string
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          dilakukan_oleh?: string | null
          id?: string
          material_id: string
          selisih?: number | null
          stok_fisik: number
          stok_sistem: number
          tanggal?: string
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          dilakukan_oleh?: string | null
          id?: string
          material_id?: string
          selisih?: number | null
          stok_fisik?: number
          stok_sistem?: number
          tanggal?: string
        }
        Relationships: [
          {
            foreignKeyName: "stok_opname_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stok_opname_dilakukan_oleh_fkey"
            columns: ["dilakukan_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stok_opname_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          created_at: string | null
          features: Json | null
          id: string
          is_active: boolean | null
          max_patients: number
          max_users: number
          name: string
          price_monthly: number
          price_yearly: number
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          max_patients?: number
          max_users?: number
          name: string
          price_monthly: number
          price_yearly: number
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          max_patients?: number
          max_users?: number
          name?: string
          price_monthly?: number
          price_yearly?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      tanda_vital: {
        Row: {
          clinic_id: string
          created_at: string
          diastol: number | null
          diukur_oleh: string | null
          diukur_pada: string
          id: string
          kesadaran: string | null
          nadi: number | null
          patient_id: string
          pernapasan: number | null
          sistol: number | null
          suhu: number | null
          visit_id: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string
          diastol?: number | null
          diukur_oleh?: string | null
          diukur_pada?: string
          id?: string
          kesadaran?: string | null
          nadi?: number | null
          patient_id: string
          pernapasan?: number | null
          sistol?: number | null
          suhu?: number | null
          visit_id?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string
          diastol?: number | null
          diukur_oleh?: string | null
          diukur_pada?: string
          id?: string
          kesadaran?: string | null
          nadi?: number | null
          patient_id?: string
          pernapasan?: number | null
          sistol?: number | null
          suhu?: number | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tanda_vital_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanda_vital_diukur_oleh_fkey"
            columns: ["diukur_oleh"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanda_vital_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tanda_vital_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      tier_weights: {
        Row: {
          bobot: number
          clinic_id: string
          label: string
          tier: string
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          bobot: number
          clinic_id: string
          label: string
          tier: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          bobot?: number
          clinic_id?: string
          label?: string
          tier?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tier_weights_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tier_weights_updated_by_fkey"
            columns: ["updated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      tooth_conditions: {
        Row: {
          clinic_id: string
          condition_code: string
          condition_type: string
          created_at: string | null
          has_rct: boolean | null
          id: string
          notes: string | null
          patient_id: string | null
          recorded_by: string | null
          surface: string | null
          tooth_number: number
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          condition_code: string
          condition_type: string
          created_at?: string | null
          has_rct?: boolean | null
          id?: string
          notes?: string | null
          patient_id?: string | null
          recorded_by?: string | null
          surface?: string | null
          tooth_number: number
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          condition_code?: string
          condition_type?: string
          created_at?: string | null
          has_rct?: boolean | null
          id?: string
          notes?: string | null
          patient_id?: string | null
          recorded_by?: string | null
          surface?: string | null
          tooth_number?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tooth_conditions_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tooth_conditions_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tooth_conditions_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tooth_conditions_recorded_by_fkey"
            columns: ["recorded_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_cost_snapshot: {
        Row: {
          bobot_saat_itu: number
          clinic_id: string
          created_at: string | null
          detail_bahan: Json | null
          harga_jual_saat_itu: number
          id: string
          margin: number | null
          margin_percent: number | null
          overhead_allocated: number
          overhead_per_unit_bobot: number
          tier_saat_itu: string
          total_biaya_bahan: number
          total_modal: number | null
          visit_treatment_id: string
        }
        Insert: {
          bobot_saat_itu: number
          clinic_id: string
          created_at?: string | null
          detail_bahan?: Json | null
          harga_jual_saat_itu: number
          id?: string
          margin?: number | null
          margin_percent?: number | null
          overhead_allocated: number
          overhead_per_unit_bobot: number
          tier_saat_itu: string
          total_biaya_bahan?: number
          total_modal?: number | null
          visit_treatment_id: string
        }
        Update: {
          bobot_saat_itu?: number
          clinic_id?: string
          created_at?: string | null
          detail_bahan?: Json | null
          harga_jual_saat_itu?: number
          id?: string
          margin?: number | null
          margin_percent?: number | null
          overhead_allocated?: number
          overhead_per_unit_bobot?: number
          tier_saat_itu?: string
          total_biaya_bahan?: number
          total_modal?: number | null
          visit_treatment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_cost_snapshot_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_cost_snapshot_visit_treatment_id_fkey"
            columns: ["visit_treatment_id"]
            referencedRelation: "visit_treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_education: {
        Row: {
          clinic_id: string
          created_at: string
          edukasi_obat: string | null
          id: string
          is_active: boolean
          isi_edukasi: string
          judul: string
          treatment_id: string
          updated_at: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          edukasi_obat?: string | null
          id?: string
          is_active?: boolean
          isi_edukasi: string
          judul: string
          treatment_id: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          edukasi_obat?: string | null
          id?: string
          is_active?: boolean
          isi_edukasi?: string
          judul?: string
          treatment_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_education_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_education_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_education_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
        ]
      }
      treatment_education_templates: {
        Row: {
          bawaan_perlu_ditinjau: boolean
          clinic_id: string
          education_text: string | null
          id: string
          keywords: string[] | null
          last_updated_at: string
          last_updated_by: string | null
          medication_instructions: string | null
          treatment_type: string
        }
        Insert: {
          bawaan_perlu_ditinjau?: boolean
          clinic_id: string
          education_text?: string | null
          id?: string
          keywords?: string[] | null
          last_updated_at?: string
          last_updated_by?: string | null
          medication_instructions?: string | null
          treatment_type: string
        }
        Update: {
          bawaan_perlu_ditinjau?: boolean
          clinic_id?: string
          education_text?: string | null
          id?: string
          keywords?: string[] | null
          last_updated_at?: string
          last_updated_by?: string | null
          medication_instructions?: string | null
          treatment_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_education_templates_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_education_templates_last_updated_by_fkey"
            columns: ["last_updated_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_materials: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string | null
          id: string
          material_id: string
          qty_rata2: number
          treatment_id: string
          updated_at: string | null
          wajib: boolean | null
          wastage_percent: number | null
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          id?: string
          material_id: string
          qty_rata2: number
          treatment_id: string
          updated_at?: string | null
          wajib?: boolean | null
          wastage_percent?: number | null
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          id?: string
          material_id?: string
          qty_rata2?: number
          treatment_id?: string
          updated_at?: string | null
          wajib?: boolean | null
          wastage_percent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_materials_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_materials_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_materials_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_materials_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
        ]
      }
      treatment_plan_cases: {
        Row: {
          category: string
          clinic_id: string
          consent_id: string | null
          created_at: string
          created_by: string | null
          discount_idr: number
          doctor_id: string | null
          id: string
          notes: string | null
          patient_id: string
          payment_scheme: string
          status: string
          title: string
          total_agreed_idr: number | null
          total_estimated_idr: number
          updated_at: string
        }
        Insert: {
          category?: string
          clinic_id: string
          consent_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_idr?: number
          doctor_id?: string | null
          id?: string
          notes?: string | null
          patient_id: string
          payment_scheme?: string
          status?: string
          title: string
          total_agreed_idr?: number | null
          total_estimated_idr?: number
          updated_at?: string
        }
        Update: {
          category?: string
          clinic_id?: string
          consent_id?: string | null
          created_at?: string
          created_by?: string | null
          discount_idr?: number
          doctor_id?: string | null
          id?: string
          notes?: string | null
          patient_id?: string
          payment_scheme?: string
          status?: string
          title?: string
          total_agreed_idr?: number | null
          total_estimated_idr?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_plan_cases_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_cases_consent_id_fkey"
            columns: ["consent_id"]
            referencedRelation: "informed_consents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_cases_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_cases_doctor_id_fkey"
            columns: ["doctor_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_cases_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_cases_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_plan_installment_payments: {
        Row: {
          amount_idr: number
          clinic_id: string
          created_at: string
          id: string
          installment_id: string
          payment_id: string
          processed_by: string | null
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          amount_idr: number
          clinic_id: string
          created_at?: string
          id?: string
          installment_id: string
          payment_id: string
          processed_by?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_idr?: number
          clinic_id?: string
          created_at?: string
          id?: string
          installment_id?: string
          payment_id?: string
          processed_by?: string | null
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_plan_installment_payments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installment_payments_installment_id_fkey"
            columns: ["installment_id"]
            referencedRelation: "treatment_plan_installments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installment_payments_payment_id_fkey"
            columns: ["payment_id"]
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installment_payments_processed_by_fkey"
            columns: ["processed_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installment_payments_voided_by_fkey"
            columns: ["voided_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_plan_installments: {
        Row: {
          amount_due_idr: number
          amount_paid_idr: number
          case_id: string
          clinic_id: string
          created_at: string
          dibatalkan: boolean
          due_date: string | null
          id: string
          installment_no: number
          label: string
          paid_at: string | null
          stage_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_due_idr: number
          amount_paid_idr?: number
          case_id: string
          clinic_id: string
          created_at?: string
          dibatalkan?: boolean
          due_date?: string | null
          id?: string
          installment_no: number
          label: string
          paid_at?: string | null
          stage_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_due_idr?: number
          amount_paid_idr?: number
          case_id?: string
          clinic_id?: string
          created_at?: string
          dibatalkan?: boolean
          due_date?: string | null
          id?: string
          installment_no?: number
          label?: string
          paid_at?: string | null
          stage_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treatment_plan_installments_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "treatment_plan_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_installments_stage_id_fkey"
            columns: ["stage_id"]
            referencedRelation: "treatment_plan_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_plan_stages: {
        Row: {
          case_id: string
          clinic_id: string
          completed_at: string | null
          created_at: string
          estimated_cost_idr: number
          id: string
          notes: string | null
          stage_order: number
          status: string
          target_date: string | null
          title: string
          tooth_numbers: string[]
          treatment_id: string | null
          updated_at: string
          visit_id: string | null
        }
        Insert: {
          case_id: string
          clinic_id: string
          completed_at?: string | null
          created_at?: string
          estimated_cost_idr?: number
          id?: string
          notes?: string | null
          stage_order: number
          status?: string
          target_date?: string | null
          title: string
          tooth_numbers?: string[]
          treatment_id?: string | null
          updated_at?: string
          visit_id?: string | null
        }
        Update: {
          case_id?: string
          clinic_id?: string
          completed_at?: string | null
          created_at?: string
          estimated_cost_idr?: number
          id?: string
          notes?: string | null
          stage_order?: number
          status?: string
          target_date?: string | null
          title?: string
          tooth_numbers?: string[]
          treatment_id?: string | null
          updated_at?: string
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_plan_stages_case_id_fkey"
            columns: ["case_id"]
            referencedRelation: "treatment_plan_cases"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_stages_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_stages_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plan_stages_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
          {
            foreignKeyName: "treatment_plan_stages_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      treatment_plans: {
        Row: {
          clinic_id: string
          created_at: string | null
          created_by: string | null
          gigi: string | null
          id: string
          keterangan: string | null
          patient_id: string | null
          prioritas: number
          status: string | null
          tindakan: string
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          gigi?: string | null
          id?: string
          keterangan?: string | null
          patient_id?: string | null
          prioritas?: number
          status?: string | null
          tindakan: string
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          gigi?: string | null
          id?: string
          keterangan?: string | null
          patient_id?: string | null
          prioritas?: number
          status?: string | null
          tindakan?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treatment_plans_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plans_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plans_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treatment_plans_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
      treatments: {
        Row: {
          clinic_id: string
          created_at: string | null
          deskripsi: string | null
          durasi_menit: number | null
          harga_dasar: number
          id: string
          is_active: boolean | null
          kategori: string | null
          kode_icd9cm: string | null
          kode_snomed_ct: string | null
          kode_treatment: string
          nama_treatment: string
          tier: string | null
          updated_at: string | null
        }
        Insert: {
          clinic_id: string
          created_at?: string | null
          deskripsi?: string | null
          durasi_menit?: number | null
          harga_dasar: number
          id?: string
          is_active?: boolean | null
          kategori?: string | null
          kode_icd9cm?: string | null
          kode_snomed_ct?: string | null
          kode_treatment: string
          nama_treatment: string
          tier?: string | null
          updated_at?: string | null
        }
        Update: {
          clinic_id?: string
          created_at?: string | null
          deskripsi?: string | null
          durasi_menit?: number | null
          harga_dasar?: number
          id?: string
          is_active?: boolean | null
          kategori?: string | null
          kode_icd9cm?: string | null
          kode_snomed_ct?: string | null
          kode_treatment?: string
          nama_treatment?: string
          tier?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "treatments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          is_revoked: boolean | null
          permission_id: string
          user_id: string
        }
        Insert: {
          is_revoked?: boolean | null
          permission_id: string
          user_id: string
        }
        Update: {
          is_revoked?: boolean | null
          permission_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_permissions_permission_id_fkey"
            columns: ["permission_id"]
            referencedRelation: "permissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_permissions_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          bio: string | null
          clinic_id: string
          created_at: string | null
          email: string
          foto_profil: string | null
          full_name: string
          gelar_belakang: string | null
          gelar_depan: string | null
          id: string
          invited_by: string | null
          is_active: boolean | null
          is_medical_director: boolean
          jenis_dokter: string | null
          last_login_at: string | null
          nik: string | null
          no_sip: string | null
          no_str: string | null
          no_telepon: string | null
          phone: string | null
          practitioner_type: string | null
          qualification_code: string | null
          role: string
          role_id: string | null
          satusehat_practitioner_id: string | null
          spesialisasi: string | null
          status: string
          str_berlaku_hingga: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          clinic_id: string
          created_at?: string | null
          email: string
          foto_profil?: string | null
          full_name: string
          gelar_belakang?: string | null
          gelar_depan?: string | null
          id: string
          invited_by?: string | null
          is_active?: boolean | null
          is_medical_director?: boolean
          jenis_dokter?: string | null
          last_login_at?: string | null
          nik?: string | null
          no_sip?: string | null
          no_str?: string | null
          no_telepon?: string | null
          phone?: string | null
          practitioner_type?: string | null
          qualification_code?: string | null
          role: string
          role_id?: string | null
          satusehat_practitioner_id?: string | null
          spesialisasi?: string | null
          status?: string
          str_berlaku_hingga?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          clinic_id?: string
          created_at?: string | null
          email?: string
          foto_profil?: string | null
          full_name?: string
          gelar_belakang?: string | null
          gelar_depan?: string | null
          id?: string
          invited_by?: string | null
          is_active?: boolean | null
          is_medical_director?: boolean
          jenis_dokter?: string | null
          last_login_at?: string | null
          nik?: string | null
          no_sip?: string | null
          no_str?: string | null
          no_telepon?: string | null
          phone?: string | null
          practitioner_type?: string | null
          qualification_code?: string | null
          role?: string
          role_id?: string | null
          satusehat_practitioner_id?: string | null
          spesialisasi?: string | null
          status?: string
          str_berlaku_hingga?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_role_id_fkey"
            columns: ["role_id"]
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_diagnosa: {
        Row: {
          clinic_id: string
          created_at: string
          id: string
          jenis: string
          keterangan: string | null
          kode_icd10: string
          urutan: number
          visit_id: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          id?: string
          jenis: string
          keterangan?: string | null
          kode_icd10: string
          urutan?: number
          visit_id: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          id?: string
          jenis?: string
          keterangan?: string | null
          kode_icd10?: string
          urutan?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_diagnosa_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_diagnosa_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_obat: {
        Row: {
          aturan_tambahan: string | null
          clinic_id: string
          created_at: string | null
          diresepkan_pada: string | null
          dosis: string | null
          frekuensi: string | null
          harga_satuan: number
          id: string
          master_bahan_id: string | null
          nama_obat: string
          nomor_resep: string | null
          obat_id: string | null
          qty: number
          rute: string | null
          sediaan: string | null
          status: string | null
          subtotal: number | null
          unit_dosis: string | null
          visit_id: string
        }
        Insert: {
          aturan_tambahan?: string | null
          clinic_id: string
          created_at?: string | null
          diresepkan_pada?: string | null
          dosis?: string | null
          frekuensi?: string | null
          harga_satuan: number
          id?: string
          master_bahan_id?: string | null
          nama_obat: string
          nomor_resep?: string | null
          obat_id?: string | null
          qty?: number
          rute?: string | null
          sediaan?: string | null
          status?: string | null
          subtotal?: number | null
          unit_dosis?: string | null
          visit_id: string
        }
        Update: {
          aturan_tambahan?: string | null
          clinic_id?: string
          created_at?: string | null
          diresepkan_pada?: string | null
          dosis?: string | null
          frekuensi?: string | null
          harga_satuan?: number
          id?: string
          master_bahan_id?: string | null
          nama_obat?: string
          nomor_resep?: string | null
          obat_id?: string | null
          qty?: number
          rute?: string | null
          sediaan?: string | null
          status?: string | null
          subtotal?: number | null
          unit_dosis?: string | null
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_obat_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_obat_master_bahan_id_fkey"
            columns: ["master_bahan_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_obat_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_treatment_material_overrides: {
        Row: {
          catatan: string | null
          clinic_id: string
          created_at: string | null
          created_by: string | null
          id: string
          material_id: string
          qty_aktual: number
          visit_treatment_id: string
        }
        Insert: {
          catatan?: string | null
          clinic_id: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          material_id: string
          qty_aktual: number
          visit_treatment_id: string
        }
        Update: {
          catatan?: string | null
          clinic_id?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          material_id?: string
          qty_aktual?: number
          visit_treatment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visit_treatment_material_overrides_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_treatment_material_overrides_created_by_fkey"
            columns: ["created_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_treatment_material_overrides_material_id_fkey"
            columns: ["material_id"]
            referencedRelation: "master_bahan"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_treatment_material_overrides_visit_treatment_id_fkey"
            columns: ["visit_treatment_id"]
            referencedRelation: "visit_treatments"
            referencedColumns: ["id"]
          },
        ]
      }
      visit_treatments: {
        Row: {
          alat_medis: string | null
          clinic_id: string
          created_at: string | null
          harga_satuan: number
          id: string
          mulai_pada: string | null
          notes: string | null
          petugas_id: string | null
          quantity: number | null
          selesai_pada: string | null
          subtotal: number
          tooth_number: number | null
          treatment_id: string | null
          visit_id: string | null
        }
        Insert: {
          alat_medis?: string | null
          clinic_id: string
          created_at?: string | null
          harga_satuan: number
          id?: string
          mulai_pada?: string | null
          notes?: string | null
          petugas_id?: string | null
          quantity?: number | null
          selesai_pada?: string | null
          subtotal: number
          tooth_number?: number | null
          treatment_id?: string | null
          visit_id?: string | null
        }
        Update: {
          alat_medis?: string | null
          clinic_id?: string
          created_at?: string | null
          harga_satuan?: number
          id?: string
          mulai_pada?: string | null
          notes?: string | null
          petugas_id?: string | null
          quantity?: number | null
          selesai_pada?: string | null
          subtotal?: number
          tooth_number?: number | null
          treatment_id?: string | null
          visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visit_treatments_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_treatments_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "treatments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visit_treatments_treatment_id_fkey"
            columns: ["treatment_id"]
            referencedRelation: "v_popular_treatments"
            referencedColumns: ["treatment_id"]
          },
          {
            foreignKeyName: "visit_treatments_visit_id_fkey"
            columns: ["visit_id"]
            referencedRelation: "visits"
            referencedColumns: ["id"]
          },
        ]
      }
      visits: {
        Row: {
          asisten_staff_id: string | null
          catatan_dokter: string | null
          clinic_id: string
          created_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          diagnosa: string | null
          dokter_id: string | null
          id: string
          is_locked: boolean
          jam_kunjungan: string | null
          keluhan: string | null
          kode_icd10: string | null
          lock_change_reason: string | null
          locked_at: string | null
          locked_by: string | null
          patient_id: string | null
          pemeriksaan_fisik: string | null
          recall_contact_id: string | null
          recall_handled_by: string | null
          recall_jadwal_id: string | null
          satusehat_composition_id: string | null
          satusehat_encounter_id: string | null
          satusehat_resource_ids: Json | null
          status: string | null
          tanggal_kunjungan: string
          terapi: string | null
          updated_at: string | null
          visit_number: number
        }
        Insert: {
          asisten_staff_id?: string | null
          catatan_dokter?: string | null
          clinic_id: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          diagnosa?: string | null
          dokter_id?: string | null
          id?: string
          is_locked?: boolean
          jam_kunjungan?: string | null
          keluhan?: string | null
          kode_icd10?: string | null
          lock_change_reason?: string | null
          locked_at?: string | null
          locked_by?: string | null
          patient_id?: string | null
          pemeriksaan_fisik?: string | null
          recall_contact_id?: string | null
          recall_handled_by?: string | null
          recall_jadwal_id?: string | null
          satusehat_composition_id?: string | null
          satusehat_encounter_id?: string | null
          satusehat_resource_ids?: Json | null
          status?: string | null
          tanggal_kunjungan?: string
          terapi?: string | null
          updated_at?: string | null
          visit_number: number
        }
        Update: {
          asisten_staff_id?: string | null
          catatan_dokter?: string | null
          clinic_id?: string
          created_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          diagnosa?: string | null
          dokter_id?: string | null
          id?: string
          is_locked?: boolean
          jam_kunjungan?: string | null
          keluhan?: string | null
          kode_icd10?: string | null
          lock_change_reason?: string | null
          locked_at?: string | null
          locked_by?: string | null
          patient_id?: string | null
          pemeriksaan_fisik?: string | null
          recall_contact_id?: string | null
          recall_handled_by?: string | null
          recall_jadwal_id?: string | null
          satusehat_composition_id?: string | null
          satusehat_encounter_id?: string | null
          satusehat_resource_ids?: Json | null
          status?: string | null
          tanggal_kunjungan?: string
          terapi?: string | null
          updated_at?: string | null
          visit_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "visits_asisten_staff_id_fkey"
            columns: ["asisten_staff_id"]
            referencedRelation: "staff_compensation_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_deleted_by_fkey"
            columns: ["deleted_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_dokter_id_fkey"
            columns: ["dokter_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_recall_contact_id_fkey"
            columns: ["recall_contact_id"]
            referencedRelation: "recall_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_recall_handled_by_fkey"
            columns: ["recall_handled_by"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "visits_recall_jadwal_id_fkey"
            columns: ["recall_jadwal_id"]
            referencedRelation: "recall_jadwal"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_kode_tautan: {
        Row: {
          dibuat_pada: string
          kedaluwarsa: string
          kode_hash: string
          user_id: string
        }
        Insert: {
          dibuat_pada?: string
          kedaluwarsa: string
          kode_hash: string
          user_id: string
        }
        Update: {
          dibuat_pada?: string
          kedaluwarsa?: string
          kode_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_kode_tautan_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_percobaan_tautan: {
        Row: {
          pada: string
          sender_hash: string
        }
        Insert: {
          pada?: string
          sender_hash: string
        }
        Update: {
          pada?: string
          sender_hash?: string
        }
        Relationships: []
      }
      wa_sesi_eira: {
        Row: {
          diperbarui: string
          riwayat: Json
          sender_hash: string
          user_id: string | null
          usulan_menunggu: Json
        }
        Insert: {
          diperbarui?: string
          riwayat?: Json
          sender_hash: string
          user_id?: string | null
          usulan_menunggu?: Json
        }
        Update: {
          diperbarui?: string
          riwayat?: Json
          sender_hash?: string
          user_id?: string | null
          usulan_menunggu?: Json
        }
        Relationships: [
          {
            foreignKeyName: "wa_sesi_eira_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_tautan_akun: {
        Row: {
          clinic_id: string
          dibuat_pada: string
          id: string
          nomor_tersamar: string
          sender_hash: string
          terakhir_dipakai: string | null
          user_id: string
        }
        Insert: {
          clinic_id: string
          dibuat_pada?: string
          id?: string
          nomor_tersamar: string
          sender_hash: string
          terakhir_dipakai?: string | null
          user_id: string
        }
        Update: {
          clinic_id?: string
          dibuat_pada?: string
          id?: string
          nomor_tersamar?: string
          sender_hash?: string
          terakhir_dipakai?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_tautan_akun_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_tautan_akun_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_inbound: {
        Row: {
          action: string
          clinic_id: string | null
          id: string
          message_type: string
          patient_id: string | null
          received_at: string
          sender_hash: string
          wamid: string
        }
        Insert: {
          action?: string
          clinic_id?: string | null
          id?: string
          message_type: string
          patient_id?: string | null
          received_at?: string
          sender_hash: string
          wamid: string
        }
        Update: {
          action?: string
          clinic_id?: string | null
          id?: string
          message_type?: string
          patient_id?: string | null
          received_at?: string
          sender_hash?: string
          wamid?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_inbound_clinic_id_fkey"
            columns: ["clinic_id"]
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_inbound_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_inbound_patient_id_fkey"
            columns: ["patient_id"]
            referencedRelation: "v_patient_summary"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_daily_revenue: {
        Row: {
          avg_transaction: number | null
          tanggal: string | null
          total_revenue: number | null
          total_transactions: number | null
        }
        Relationships: []
      }
      v_monthly_revenue: {
        Row: {
          avg_transaction: number | null
          bulan: string | null
          label_bulan: string | null
          total_revenue: number | null
          total_transactions: number | null
        }
        Relationships: []
      }
      v_patient_summary: {
        Row: {
          agama: string | null
          alamat: string | null
          alamat_detail: string | null
          berat_badan: number | null
          created_at: string | null
          desa: string | null
          foto_profile: string | null
          golongan_darah: string | null
          id: string | null
          jenis_kelamin: string | null
          kabupaten: string | null
          kecamatan: string | null
          keluhan_awal: string | null
          last_visit: string | null
          nama_lengkap: string | null
          no_rm: string | null
          no_rm_lama: string | null
          no_wa: string | null
          pekerjaan: string | null
          pendidikan_terakhir: string | null
          provinsi: string | null
          status: string | null
          status_pernikahan: string | null
          tanggal_lahir: string | null
          tempat_lahir: string | null
          tinggi_badan: number | null
          total_spent: number | null
          total_visits: number | null
          umur: number | null
        }
        Relationships: []
      }
      v_popular_treatments: {
        Row: {
          kategori: string | null
          nama_treatment: string | null
          total_revenue: number | null
          treatment_id: string | null
          usage_count: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      ai_agent_apply: { Args: { p_ids: string[] }; Returns: Json }
      ai_agent_bahan: {
        Args: { p_clinic: string; p_ref: string }
        Returns: {
          clinic_id: string
          created_at: string | null
          dosis_default: string | null
          education_text: string | null
          faktor_konversi: number | null
          frekuensi_default: string | null
          harga_rata2: number
          id: string
          is_active: boolean | null
          kategori: string | null
          kfa_bentuk_sediaan_nama: string | null
          kfa_nama: string | null
          kfa_verified_at: string | null
          kode_bahan: string
          kode_bentuk_sediaan: string | null
          kode_kfa: string | null
          nama_bahan: string
          satuan_beli: string | null
          satuan_dasar: string
          stok_minimum: number | null
          stok_saat_ini: number
          supplier: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "master_bahan"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ai_agent_bool: {
        Args: { def?: boolean; k: string; p: Json }
        Returns: boolean
      }
      ai_agent_date: {
        Args: { def: string; hi: string; k: string; lo: string; p: Json }
        Returns: string
      }
      ai_agent_fail: {
        Args: { p_detail?: Json; p_msg: string }
        Returns: undefined
      }
      ai_agent_kinds: { Args: never; Returns: string[] }
      ai_agent_norm: { Args: { t: string }; Returns: string }
      ai_agent_num: {
        Args: {
          def?: number
          hi: number
          k: string
          lo: number
          p: Json
          req?: boolean
        }
        Returns: number
      }
      ai_agent_p_bahan_tambah: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_bahan_tambah_banyak: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_bahan_ubah: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_batch_buang: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_overhead_atur: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_overhead_target: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_pengeluaran_catat: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_pengeluaran_hapus: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_pengeluaran_ubah: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_resep_atur: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_resep_hapus: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_stok_masuk: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_stok_masuk_banyak: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_stok_opname: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_tindakan_harga: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_tindakan_harga_massal: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_tindakan_tambah: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_p_tindakan_ubah: {
        Args: { a: Json; v_clinic: string }
        Returns: Json
      }
      ai_agent_propose: {
        Args: { p_args: Json; p_group?: string; p_kind: string }
        Returns: Json
      }
      ai_agent_q: { Args: { n: number }; Returns: string }
      ai_agent_reject: { Args: { p_ids: string[] }; Returns: number }
      ai_agent_rp: { Args: { n: number }; Returns: string }
      ai_agent_tindakan: {
        Args: { p_clinic: string; p_ref: string }
        Returns: {
          clinic_id: string
          created_at: string | null
          deskripsi: string | null
          durasi_menit: number | null
          harga_dasar: number
          id: string
          is_active: boolean | null
          kategori: string | null
          kode_icd9cm: string | null
          kode_snomed_ct: string | null
          kode_treatment: string
          nama_treatment: string
          tier: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "treatments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ai_agent_today: { Args: never; Returns: string }
      ai_agent_txt: {
        Args: { k: string; maxlen: number; p: Json; req?: boolean }
        Returns: string
      }
      ai_agent_u_bahan_tambah: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_bahan_tambah_banyak: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_bahan_ubah: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_batch_buang: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_overhead_atur: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_overhead_target: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_pengeluaran_catat: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_pengeluaran_hapus: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_pengeluaran_ubah: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_resep_atur: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_resep_hapus: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_stok_opname: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_tindakan_harga: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_tindakan_harga_massal: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_tindakan_tambah: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_u_tindakan_ubah: {
        Args: {
          r: Database["public"]["Tables"]["ai_actions"]["Row"]
          v_clinic: string
          v_user: string
        }
        Returns: undefined
      }
      ai_agent_undo: { Args: { p_id: string }; Returns: Json }
      ai_agent_uuid: {
        Args: { k: string; p: Json; req?: boolean }
        Returns: string
      }
      ai_agent_x_bahan_tambah: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_bahan_tambah_banyak: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_bahan_ubah: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_batch_buang: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_overhead_atur: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_overhead_target: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_pengeluaran_catat: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_pengeluaran_hapus: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_pengeluaran_ubah: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_resep_atur: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_resep_hapus: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_stok_masuk: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_stok_masuk_banyak: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_stok_opname: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_tindakan_harga: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_tindakan_harga_massal: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_tindakan_tambah: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_agent_x_tindakan_ubah: {
        Args: { a: Json; v_clinic: string; v_user: string }
        Returns: Json
      }
      ai_analisis_margin: { Args: { p_limit?: number }; Returns: Json }
      ai_anomali_pengeluaran: { Args: never; Returns: Json }
      ai_answer_feedback: {
        Args: { p_correct: boolean; p_note?: string; p_usage_id: string }
        Returns: Json
      }
      ai_bahan_kadaluarsa: { Args: { p_hari?: number }; Returns: Json }
      ai_break_even: { Args: { p_bulan: number }; Returns: Json }
      ai_briefing_agen: { Args: never; Returns: Json }
      ai_cari_bahan: {
        Args: { p_aktif?: boolean; p_kata?: string; p_limit?: number }
        Returns: Json
      }
      ai_cari_pengeluaran: {
        Args: {
          p_dari?: string
          p_kata?: string
          p_kategori?: string
          p_limit?: number
          p_sampai?: string
        }
        Returns: Json
      }
      ai_cari_tindakan: {
        Args: { p_kata?: string; p_limit?: number }
        Returns: Json
      }
      ai_cashflow_projection: {
        Args: { p_bulan_historis: number; p_bulan_ke_depan: number }
        Returns: Json
      }
      ai_check_range: {
        Args: { p_from: string; p_to: string }
        Returns: undefined
      }
      ai_daftar_overhead: { Args: never; Returns: Json }
      ai_doctor_performance: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      ai_doctor_schedule_load: { Args: { p_minggu: number }; Returns: Json }
      ai_expense_summary: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      ai_kartu_stok: {
        Args: { p_bahan: string; p_hari?: number }
        Returns: Json
      }
      ai_knowledge_hit: { Args: { p_id: string }; Returns: undefined }
      ai_knowledge_match: {
        Args: { p_limit?: number; p_norm: string }
        Returns: {
          answer: string
          data_fingerprint: string
          id: string
          kind: string
          question: string
          question_norm: string
          similarity: number
        }[]
      }
      ai_price_simulation: {
        Args: { p_bulan: number; p_nama: string; p_perubahan_persen: number }
        Returns: Json
      }
      ai_recall_stats: { Args: { p_bulan: number }; Returns: Json }
      ai_require_admin: { Args: never; Returns: string }
      ai_resep_tindakan: { Args: { p_tindakan: string }; Returns: Json }
      ai_reserve_usage: {
        Args: {
          p_clinic: string
          p_feature: string
          p_model: string
          p_user: string
        }
        Returns: string
      }
      ai_revenue_summary: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      ai_ringkasan_gudang: { Args: never; Returns: Json }
      ai_riwayat_agen: { Args: { p_limit?: number }; Returns: Json }
      ai_riwayat_harga_bahan: {
        Args: { p_bahan: string; p_bulan?: number }
        Returns: Json
      }
      ai_saran_pemesanan: {
        Args: { p_hari_cakupan?: number; p_hari_riwayat?: number }
        Returns: Json
      }
      ai_service_clinics: {
        Args: never
        Returns: {
          clinic_id: string
        }[]
      }
      ai_service_snapshots: { Args: { p_clinic: string }; Returns: Json }
      ai_set_enabled: { Args: { p_enabled: boolean }; Returns: Json }
      ai_snapshot: { Args: never; Returns: Json }
      ai_staff_snapshot: { Args: never; Returns: Json }
      ai_staff_status: { Args: never; Returns: Json }
      ai_status: { Args: never; Returns: Json }
      ai_stock_alerts: { Args: never; Returns: Json }
      ai_today_summary: { Args: never; Returns: Json }
      ai_treatment_performance: {
        Args: { p_from: string; p_to: string }
        Returns: Json
      }
      ai_unbilled_visits: { Args: { p_days?: number }; Returns: Json }
      ai_visit_stats: { Args: { p_from: string; p_to: string }; Returns: Json }
      akun_adalah_operator: { Args: { p_user: string }; Returns: boolean }
      akun_email_terpakai: { Args: { p_email: string }; Returns: boolean }
      audit_verify_chain: { Args: { p_limit?: number }; Returns: Json }
      batalkan_alokasi_cicilan: {
        Args: { p_alasan: string; p_alokasi_id: string }
        Returns: undefined
      }
      bayar_cicilan_rencana: {
        Args: {
          p_amount_idr: number
          p_installment_id: string
          p_payment_id: string
        }
        Returns: Json
      }
      billing_invoice_klinik: { Args: never; Returns: Json }
      billing_minta_invoice: {
        Args: { p_billing_cycle: string; p_plan_id: string }
        Returns: Json
      }
      billing_register_midtrans_order: {
        Args: {
          p_billing_cycle: string
          p_clinic_id: string
          p_order_id: string
          p_plan_id: string
        }
        Returns: {
          amount_idr: number
          invoice_id: string
          payment_id: string
          plan_name: string
        }[]
      }
      billing_settle_midtrans_order: {
        Args: {
          p_gross_amount: number
          p_order_id: string
          p_outcome: string
          p_raw: Json
        }
        Returns: string
      }
      buka_kasir: {
        Args: {
          p_catatan?: string
          p_opening_cash_idr?: number
          p_shift_date?: string
        }
        Returns: Json
      }
      catat_biaya_lab_ke_pengeluaran: {
        Args: { p_order_id: string; p_tanggal?: string }
        Returns: string
      }
      cicilan_jatuh_tempo: {
        Args: { p_sampai?: string }
        Returns: {
          case_id: string
          case_title: string
          due_date: string
          installment_id: string
          label: string
          patient_id: string
          sisa_idr: number
          terlambat: boolean
        }[]
      }
      consent_isi_kanonik: {
        Args: { c: Database["public"]["Tables"]["informed_consents"]["Row"] }
        Returns: string
      }
      create_queue_display_link: { Args: { p_label?: string }; Returns: Json }
      daftar_asisten_pendamping: {
        Args: never
        Returns: {
          full_name: string
          id: string
          staff_category: string
        }[]
      }
      daftar_order_lab_admin: {
        Args: { p_dari?: string; p_sampai?: string }
        Returns: {
          created_at: string
          estimated_ready_date: string
          expense_id: string
          id: string
          installed_at: string
          is_paid_to_lab: boolean
          lab_cost_idr: number
          lab_name: string
          order_number: string
          prosthesis_type: string
          received_at: string
          sent_at: string
          status: string
          terlambat: boolean
        }[]
      }
      decrypt_batch: { Args: { p_payloads: string[] }; Returns: string[] }
      decrypt_field: { Args: { p_ciphertext: string }; Returns: string }
      encrypt_batch: { Args: { p_payloads: string[] }; Returns: string[] }
      encrypt_field: { Args: { p_plaintext: string }; Returns: string }
      estimasi_fee_saya: { Args: { p_period_month?: string }; Returns: Json }
      finalisasi_payroll: {
        Args: { p_catat_expense?: boolean; p_payroll_run_id: string }
        Returns: Json
      }
      fn_proses_stok_dan_snapshot_visit_treatment: {
        Args: { p_visit_treatment_id: string }
        Returns: undefined
      }
      general_consent_aktif: {
        Args: { p_patient_id: string }
        Returns: Json | null
      }
      get_active_announcements: {
        Args: never
        Returns: {
          body: string
          ends_at: string
          id: string
          severity: string
          starts_at: string
          title: string
        }[]
      }
      get_audit_logs: {
        Args: never
        Returns: {
          action: string
          clinic_id: string
          id: string
          ip_address: string | null
          module: string
          new_value: Json | null
          patient_id: string | null
          prev_hash: string | null
          previous_value: Json | null
          risk_level: string | null
          row_hash: string | null
          seq: number | null
          session_id: string | null
          timestamp: string
          user_agent: string | null
          user_id: string | null
          user_role: string | null
          visit_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "audit_logs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_booking_page: { Args: { p_slug: string }; Returns: Json }
      get_checkout_plans: {
        Args: never
        Returns: {
          features: Json
          id: string
          max_patients: number
          max_users: number
          name: string
          price_monthly: number
          price_yearly: number
        }[]
      }
      get_checkout_status: {
        Args: { p_order_id: string }
        Returns: {
          amount_idr: number
          clinic_status: string
          invoice_number: string
          paid_at: string
          status: string
        }[]
      }
      get_my_account_status: {
        Args: never
        Returns: {
          clinic_id: string
          clinic_name: string
          clinic_status: string
          has_access: boolean
          role: string
          suspended_reason: string
          trial_ends_at: string
          user_id: string
          user_status: string
        }[]
      }
      get_my_permissions: {
        Args: never
        Returns: {
          permission_name: string
        }[]
      }
      get_onboarding_status: { Args: never; Returns: Json }
      get_patient_media_paths: {
        Args: { p_patient_id: string }
        Returns: {
          category: string
          file_url: string
        }[]
      }
      get_queue_display: { Args: { p_token: string }; Returns: Json }
      get_user_clinic_id: { Args: never; Returns: string }
      get_user_role: { Args: never; Returns: string }
      has_permission: { Args: { p_permission_name: string }; Returns: boolean }
      hitung_payroll_periode: {
        Args: { p_period_month: string }
        Returns: Json
      }
      hook_mfa_verification_attempt: { Args: { event: Json }; Returns: Json }
      hook_password_verification_attempt: {
        Args: { event: Json }
        Returns: Json
      }
      is_medical_reader: { Args: never; Returns: boolean }
      is_permission_revoked: { Args: { p_name: string }; Returns: boolean }
      json_kanonik: { Args: { p: Json }; Returns: string }
      keluar_perangkat_lain: { Args: never; Returns: number }
      klaim_termin_tagihan: {
        Args: {
          p_amount_idr: number
          p_installment_id: string
          p_payment_id: string
        }
        Returns: Json
      }
      kode_klinik_dasar: { Args: { p_nama: string }; Returns: string }
      kode_klinik_saya: { Args: never; Returns: string }
      kode_klinik_ubah: { Args: { p_kode: string }; Returns: string }
      kode_klinik_usulan: {
        Args: { p_kecuali?: string; p_nama: string }
        Returns: string
      }
      koreksi_shift_kasir: {
        Args: {
          p_actual_cash_idr: number
          p_catatan: string
          p_shift_id: string
        }
        Returns: Json
      }
      mfa_terpenuhi: { Args: never; Returns: boolean }
      notifikasi_pengingat_trial: { Args: never; Returns: number }
      order_lab_peringatan: {
        Args: never
        Returns: {
          estimated_ready_date: string
          kritis: boolean
          lab_name: string
          next_visit_date: string
          next_visit_id: string
          order_id: string
          order_number: string
          patient_id: string
          status: string
          terlambat: boolean
        }[]
      }
      outbox_payload_ringkas: {
        Args: { p: Json; p_resource_type: string }
        Returns: Json
      }
      outbox_samarkan_teks: { Args: { p: string }; Returns: string }
      payroll_rincian: {
        Args: { p_clinic: string; p_period: string }
        Returns: {
          basis_fee_idr: number
          biaya_bahan_idr: number
          biaya_lab_idr: number
          biaya_overhead_idr: number
          detail_kind: string
          fee_amount_idr: number
          fee_rate_applied: number
          fee_type_applied: string
          harga_jual_net_idr: number
          modal_mode_applied: string
          payment_receipt_id: string
          quantity: number
          staff_profile_id: string
          threshold_reached: boolean
          treatment_name: string
          visit_date: string
          visit_id: string
          visit_treatment_id: string
        }[]
      }
      payroll_run_total: { Args: { p_run: string }; Returns: undefined }
      payroll_status_run: { Args: { p_run: string }; Returns: string }
      penyiapan_klinik_gaji_bawaan: { Args: never; Returns: Json }
      penyiapan_klinik_kemajuan: {
        Args: {
          p_bagian?: Json
          p_draf?: Json
          p_layar?: string
          p_status: string
        }
        Returns: Json
      }
      penyiapan_klinik_keuangan: {
        Args: { p_isi: Json; p_kunci: string }
        Returns: Json
      }
      penyiapan_klinik_layanan: {
        Args: { p_isi: Json; p_kunci: string }
        Returns: Json
      }
      penyiapan_klinik_profil: {
        Args: { p_isi: Json; p_kunci: string }
        Returns: Json
      }
      penyiapan_klinik_selesai: { Args: never; Returns: Json }
      penyiapan_klinik_status: { Args: never; Returns: Json }
      penyiapan_klinik_stok: {
        Args: { p_isi: Json; p_kunci: string }
        Returns: Json
      }
      pilih_audit_acak: { Args: { p_period_month?: string }; Returns: Json }
      queue_initials: { Args: { p_name: string }; Returns: string }
      queue_today: {
        Args: never
        Returns: {
          dokter: string
          jam: string
          nomor: number
          status: string
        }[]
      }
      recall_candidates: {
        Args: { p_bulan: number; p_limit?: number }
        Returns: {
          jumlah_dihubungi: number
          jumlah_kunjungan: number
          kunjungan_terakhir: string
          nama_lengkap: string
          no_rm: string
          no_wa: string
          patient_id: string
          terakhir_dihubungi: string
          wa_consent: boolean
        }[]
      }
      recall_daftar: {
        Args: { p_limit?: number; p_tab: string }
        Returns: {
          catatan: string
          diputuskan_at: string
          dokter_id: string
          dokter_nama: string
          hari_lagi: number
          id: string
          interval_hari: number
          keputusan: string
          nama_lengkap: string
          no_rm: string
          no_wa: string
          patient_id: string
          status: string
          status_diubah_at: string
          tanggal_kunjungan: string
          tanggal_target: string
          tujuan: string
          visit_id: string
          wa_consent: boolean
          wajib: boolean
        }[]
      }
      recall_hari_ini: { Args: never; Returns: string }
      recall_harian: { Args: never; Returns: number }
      recall_mark_contacted: {
        Args: { p_channel: string; p_patient_id: string }
        Returns: string
      }
      recall_require_staff: { Args: never; Returns: string }
      recall_ringkasan: {
        Args: never
        Returns: {
          belum: number
          jatuh_tempo: number
          minta_ganti: number
          terlewat: number
          wajib_jatuh_tempo: number
        }[]
      }
      recall_simpan_keputusan: {
        Args: {
          p_interval_hari?: number
          p_keputusan: string
          p_sumber?: string
          p_tujuan?: string
          p_visit_id: string
          p_wajib?: boolean
        }
        Returns: {
          catatan: string | null
          clinic_id: string
          created_at: string
          diputuskan_at: string | null
          diputuskan_oleh: string | null
          ditangani_at: string | null
          ditangani_oleh: string | null
          ditutup_oleh_visit_id: string | null
          dokter_id: string | null
          id: string
          interval_hari: number | null
          keputusan: string
          patient_id: string
          status: string | null
          status_diubah_at: string | null
          status_diubah_oleh: string | null
          sumber: string
          tanggal_target: string | null
          tujuan: string | null
          updated_at: string
          visit_id: string
          wa_awal_at: string | null
          wa_dijawab_at: string | null
          wa_jawaban: string | null
          wa_petunjuk_at: string | null
          wa_ulang_at: string | null
          wajib: boolean
        }
        SetofOptions: {
          from: "*"
          to: "recall_jadwal"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      recall_sop_isi_default: { Args: { p_clinic: string }; Returns: number }
      recall_sop_isi_default_saya: { Args: never; Returns: number }
      recall_ubah_status: {
        Args: { p_catatan?: string; p_id: string; p_status: string }
        Returns: {
          catatan: string | null
          clinic_id: string
          created_at: string
          diputuskan_at: string | null
          diputuskan_oleh: string | null
          ditangani_at: string | null
          ditangani_oleh: string | null
          ditutup_oleh_visit_id: string | null
          dokter_id: string | null
          id: string
          interval_hari: number | null
          keputusan: string
          patient_id: string
          status: string | null
          status_diubah_at: string | null
          status_diubah_oleh: string | null
          sumber: string
          tanggal_target: string | null
          tujuan: string | null
          updated_at: string
          visit_id: string
          wa_awal_at: string | null
          wa_dijawab_at: string | null
          wa_jawaban: string | null
          wa_petunjuk_at: string | null
          wa_ulang_at: string | null
          wajib: boolean
        }
        SetofOptions: {
          from: "*"
          to: "recall_jadwal"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      recall_wa_antrean: {
        Args: { p_limit?: number }
        Returns: {
          clinic_id: string
          id: string
          jenis: string
          kode_wa: string
          nama_klinik: string
          nama_lengkap: string
          no_rm: string
          no_wa: string
          patient_id: string
          tanggal_target: string
          telepon_klinik: string
          tujuan: string
          visit_id: string
          wajib: boolean
        }[]
      }
      recall_wa_cari: {
        Args: { p_pesan_id: string; p_sender_hash: string }
        Returns: {
          clinic_id: string
          id: string
          kode_wa: string
          nama_klinik: string
          nama_lengkap: string
          no_rm: string
          patient_id: string
          status: string
          tanggal_target: string
          telepon_klinik: string
          wa_jawaban: string
          wa_petunjuk_at: string
          wajib: boolean
        }[]
      }
      recall_wa_jawab: {
        Args: { p_id: string; p_jawaban: string }
        Returns: string
      }
      recall_wa_petunjuk: { Args: { p_id: string }; Returns: boolean }
      recall_wa_tandai: {
        Args: { p_id: string; p_jenis: string }
        Returns: undefined
      }
      record_login: { Args: never; Returns: undefined }
      register_clinic: {
        Args: {
          p_city: string
          p_clinic_name: string
          p_clinic_phone: string
          p_owner_name: string
          p_owner_phone: string
          p_province: string
        }
        Returns: string
      }
      rencana_untuk_kasir: { Args: { p_patient_id: string }; Returns: Json }
      replace_tooth_conditions: {
        Args: { p_conditions: Json; p_patient_id: string }
        Returns: undefined
      }
      replace_treatment_plans: {
        Args: { p_patient_id: string; p_plans: Json }
        Returns: undefined
      }
      replace_visit_treatments: {
        Args: { p_treatments: Json; p_visit_id: string }
        Returns: undefined
      }
      report_ar_aging: { Args: { p_as_of?: string }; Returns: Json }
      report_counts: {
        Args: { p_end: string; p_start: string }
        Returns: {
          patients_new: number
          patients_total: number
          visits_in_range: number
        }[]
      }
      report_kpi: { Args: { p_end?: string; p_start?: string }; Returns: Json }
      report_pnl: { Args: { p_end?: string; p_start?: string }; Returns: Json }
      report_popular_treatments: {
        Args: { p_limit?: number }
        Returns: {
          kategori: string
          nama_treatment: string
          total_revenue: number
          treatment_id: string
          usage_count: number
        }[]
      }
      report_profitability_summary: {
        Args: { p_end?: string; p_start?: string }
        Returns: Json
      }
      report_revenue_daily: {
        Args: { p_end: string; p_start: string }
        Returns: {
          tanggal: string
          total_revenue: number
          total_transactions: number
        }[]
      }
      report_visit_counts: {
        Args: { p_end: string; p_start: string }
        Returns: {
          jumlah: number
          tanggal: string
        }[]
      }
      restore_emr_version: {
        Args: { p_reason?: string; p_version: number; p_visit_id: string }
        Returns: boolean
      }
      restore_visit_version: {
        Args: { p_version: number; p_visit_id: string }
        Returns: undefined
      }
      revoke_queue_display_link: { Args: { p_id: string }; Returns: undefined }
      ringkasan_audit_klinis_admin: {
        Args: { p_months?: number }
        Returns: Json
      }
      ringkasan_consent_pasien: {
        Args: { p_patient_id: string }
        Returns: {
          id: string
          keputusan: string
          photo_publication_consent: boolean
          signed_at: string
          title: string
          treatment_type: string
          versi: number
        }[]
      }
      ringkasan_piutang_rencana: { Args: never; Returns: Json }
      save_visit_payment: {
        Args: {
          p_medications: Json
          p_payment: Json
          p_treatments: Json
          p_visit_id: string
        }
        Returns: Json
      }
      sesi_saya: {
        Args: never
        Returns: {
          aal: string
          dibuat: string
          id: string
          ip_tersamar: string
          perangkat: string
          sesi_ini: boolean
          terakhir_aktif: string
        }[]
      }
      set_penanggung_jawab_medis: { Args: { p_user_id: string }; Returns: Json }
      simpan_ambang_kpi: {
        Args: {
          p_aging_lancar_min_pct?: number
          p_bahan_ratio_max_pct?: number
          p_case_acceptance_min_pct?: number
          p_collection_ratio_min_pct?: number
          p_lab_ratio_max_pct?: number
          p_overhead_ratio_max_pct?: number
          p_sdm_ratio_max_pct?: number
        }
        Returns: Json
      }
      simpan_consent_v2: { Args: { p: Json }; Returns: Json }
      simpan_diagnosa_kunjungan: {
        Args: { p_daftar: Json; p_visit_id: string }
        Returns: undefined
      }
      simpan_general_consent: { Args: { p: Json }; Returns: Json }
      simpan_hasil_audit_klinis: {
        Args: {
          p_audit_id: string
          p_catatan?: string
          p_checklist: Json
          p_selesai?: boolean
        }
        Returns: Json
      }
      slip_terbit_milik_saya: { Args: { p_run: string }; Returns: boolean }
      staf_cabut_sesi: { Args: { p_user: string }; Returns: number }
      storage_object_in_my_clinic: {
        Args: { p_name: string }
        Returns: boolean
      }
      submit_booking_request: {
        Args: {
          p_complaint?: string
          p_date: string
          p_dokter_id: string
          p_name: string
          p_phone: string
          p_slug: string
          p_time: string
        }
        Returns: Json
      }
      tandai_semua_notifikasi_dibaca: { Args: never; Returns: number }
      templat_tandai_ditinjau: {
        Args: { p_id: string; p_jenis: string }
        Returns: boolean
      }
      tutup_kasir: {
        Args: {
          p_actual_cash_idr: number
          p_catatan?: string
          p_shift_id?: string
        }
        Returns: Json
      }
      ubah_status_order_lab: {
        Args: { p_catatan?: string; p_order_id: string; p_status: string }
        Returns: Json
      }
      verifikasi_consent: { Args: { p_id: string }; Returns: Json }
      wa_akun_pengirim: {
        Args: { p_sender_hash: string }
        Returns: {
          clinic_id: string
          email: string
          klinik: string
          nama: string
          peran: string
          user_id: string
        }[]
      }
      wa_buat_kode_tautan: { Args: never; Returns: Json }
      wa_cabut_persetujuan: { Args: { p_sender_hash: string }; Returns: number }
      wa_catat_status: {
        Args: {
          p_at: string
          p_error?: string
          p_status: string
          p_wamid: string
        }
        Returns: boolean
      }
      wa_tautkan: {
        Args: {
          p_kode: string
          p_nomor_tersamar: string
          p_sender_hash: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  platform: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
