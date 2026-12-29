export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          created_at: string
          credit_limit: number | null
          current_balance: number
          id: string
          last_statement_balance: number | null
          last_statement_date: string | null
          last4: string | null
          name: string
          payment_due_day: number | null
          statement_closing_day: number | null
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credit_limit?: number | null
          current_balance?: number
          id?: string
          last_statement_balance?: number | null
          last_statement_date?: string | null
          last4?: string | null
          name: string
          payment_due_day?: number | null
          statement_closing_day?: number | null
          type: string
          user_id?: string
        }
        Update: {
          created_at?: string
          credit_limit?: number | null
          current_balance?: number
          id?: string
          last_statement_balance?: number | null
          last_statement_date?: string | null
          last4?: string | null
          name?: string
          payment_due_day?: number | null
          statement_closing_day?: number | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          cache_read_tokens: number
          cache_write_tokens: number
          cost_usd: number
          created_at: string
          feature: string
          id: string
          input_tokens: number
          model: string
          output_tokens: number
          user_id: string
        }
        Insert: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          cost_usd?: number
          created_at?: string
          feature: string
          id?: string
          input_tokens?: number
          model: string
          output_tokens?: number
          user_id?: string
        }
        Update: {
          cache_read_tokens?: number
          cache_write_tokens?: number
          cost_usd?: number
          created_at?: string
          feature?: string
          id?: string
          input_tokens?: number
          model?: string
          output_tokens?: number
          user_id?: string
        }
        Relationships: []
      }
      alerts_sent: {
        Row: {
          alert_key: string
          id: string
          sent_at: string
          user_id: string
        }
        Insert: {
          alert_key: string
          id?: string
          sent_at?: string
          user_id: string
        }
        Update: {
          alert_key?: string
          id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bank_connections: {
        Row: {
          access_token: string
          account_map: Json
          created_at: string
          cursor: string | null
          id: string
          institution_name: string | null
          item_id: string
          last_error: string | null
          last_synced_at: string | null
          user_id: string
        }
        Insert: {
          access_token: string
          account_map?: Json
          created_at?: string
          cursor?: string | null
          id?: string
          institution_name?: string | null
          item_id: string
          last_error?: string | null
          last_synced_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string
          account_map?: Json
          created_at?: string
          cursor?: string | null
          id?: string
          institution_name?: string | null
          item_id?: string
          last_error?: string | null
          last_synced_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      card_profiles: {
        Row: {
          annual_fee: number
          base_rate: number
          created_at: string
          id: string
          name: string
          notes: string | null
          opened_on: string | null
          rates: Json
          role: string
          url: string | null
          user_id: string
          verified_on: string | null
        }
        Insert: {
          annual_fee?: number
          base_rate?: number
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          opened_on?: string | null
          rates?: Json
          role: string
          url?: string | null
          user_id?: string
          verified_on?: string | null
        }
        Update: {
          annual_fee?: number
          base_rate?: number
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          opened_on?: string | null
          rates?: Json
          role?: string
          url?: string | null
          user_id?: string
          verified_on?: string | null
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          id: string
          monthly_budget: number
          name: string
          neutral_color: string
          sort_order: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          monthly_budget?: number
          name: string
          neutral_color?: string
          sort_order?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          monthly_budget?: number
          name?: string
          neutral_color?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      categorization_rules: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          text_pattern: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category_id: string | null
          created_at?: string
          id?: string
          text_pattern: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          text_pattern?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categorization_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_reminders: {
        Row: {
          created_at: string
          done: boolean
          id: string
          remind_on: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          done?: boolean
          id?: string
          remind_on: string
          title: string
          user_id?: string
        }
        Update: {
          created_at?: string
          done?: boolean
          id?: string
          remind_on?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_scores: {
        Row: {
          created_at: string
          id: string
          score: number
          scored_on: string
          source: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          score: number
          scored_on: string
          source?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          score?: number
          scored_on?: string
          source?: string | null
          user_id?: string
        }
        Relationships: []
      }
      imports: {
        Row: {
          account_id: string | null
          created_at: string
          error: string | null
          file_name: string
          id: string
          kind: string
          status: string
          storage_path: string | null
          transactions_detected: number
          user_id: string
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          error?: string | null
          file_name: string
          id?: string
          kind: string
          status?: string
          storage_path?: string | null
          transactions_detected?: number
          user_id?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          error?: string | null
          file_name?: string
          id?: string
          kind?: string
          status?: string
          storage_path?: string | null
          transactions_detected?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "imports_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      paychecks: {
        Row: {
          account_id: string | null
          created_at: string
          gross_amount: number
          hours_worked: number
          id: string
          net_amount: number
          net_is_estimated: boolean
          pay_date: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          gross_amount: number
          hours_worked: number
          id?: string
          net_amount: number
          net_is_estimated?: boolean
          pay_date: string
          transaction_id?: string | null
          user_id?: string
        }
        Update: {
          account_id?: string | null
          created_at?: string
          gross_amount?: number
          hours_worked?: number
          id?: string
          net_amount?: number
          net_is_estimated?: boolean
          pay_date?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "paychecks_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "paychecks_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      savings_goals: {
        Row: {
          created_at: string
          current_amount: number
          id: string
          name: string
          target_amount: number
          target_date: string
          user_id: string
        }
        Insert: {
          created_at?: string
          current_amount?: number
          id?: string
          name: string
          target_amount: number
          target_date: string
          user_id?: string
        }
        Update: {
          created_at?: string
          current_amount?: number
          id?: string
          name?: string
          target_amount?: number
          target_date?: string
          user_id?: string
        }
        Relationships: []
      }
      scheduled_payments: {
        Row: {
          account_id: string | null
          amount: number
          created_at: string
          frequency: string
          id: string
          name: string
          next_due_date: string
          user_id: string
        }
        Insert: {
          account_id?: string | null
          amount: number
          created_at?: string
          frequency: string
          id?: string
          name: string
          next_due_date: string
          user_id?: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          created_at?: string
          frequency?: string
          id?: string
          name?: string
          next_due_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scheduled_payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      dismissed_offers: {
        Row: { id: string; offer_id: string; user_id: string }
        Insert: { id?: string; offer_id: string; user_id?: string }
        Update: { id?: string; offer_id?: string; user_id?: string }
        Relationships: []
      }
      transaction_splits: {
        Row: {
          amount: number
          category_id: string | null
          id: string
          transaction_id: string
          user_id: string
        }
        Insert: {
          amount: number
          category_id?: string | null
          id?: string
          transaction_id: string
          user_id?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          id?: string
          transaction_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_splits_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_splits_transaction_id_user_id_fkey"
            columns: ["transaction_id", "user_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      transactions: {
        Row: {
          account_id: string
          amount: number
          category_id: string | null
          created_at: string
          date: string
          id: string
          import_id: string | null
          is_recurring: boolean
          merchant: string
          needs_review: boolean
          original_description: string
          plaid_transaction_id: string | null
          type: string
          unique_hash: string
          user_id: string
        }
        Insert: {
          account_id: string
          amount: number
          category_id?: string | null
          created_at?: string
          date: string
          id?: string
          import_id?: string | null
          is_recurring?: boolean
          merchant: string
          needs_review?: boolean
          original_description: string
          plaid_transaction_id?: string | null
          type: string
          unique_hash: string
          user_id?: string
        }
        Update: {
          account_id?: string
          amount?: number
          category_id?: string | null
          created_at?: string
          date?: string
          id?: string
          import_id?: string | null
          is_recurring?: boolean
          merchant?: string
          needs_review?: boolean
          original_description?: string
          plaid_transaction_id?: string | null
          type?: string
          unique_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "imports"
            referencedColumns: ["id"]
          },
        ]
      }
      user_settings: {
        Row: {
          alert_email: string | null
          created_at: string
          credit_months_open: number
          credit_target_score: number | null
          credit_util_target: number
          hourly_rate: number
          take_home_percent: number
          time_zone: string
          user_id: string
        }
        Insert: {
          alert_email?: string | null
          created_at?: string
          credit_months_open?: number
          credit_target_score?: number | null
          credit_util_target?: number
          hourly_rate?: number
          take_home_percent?: number
          time_zone?: string
          user_id?: string
        }
        Update: {
          alert_email?: string | null
          created_at?: string
          credit_months_open?: number
          credit_target_score?: number | null
          credit_util_target?: number
          hourly_rate?: number
          take_home_percent?: number
          time_zone?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      commit_import: {
        Args: { p_import: Json; p_rows: Json }
        Returns: string
      }
      set_splits: {
        Args: { p_splits: Json; p_transaction_id: string }
        Returns: undefined
      }
      seed_user_defaults: { Args: { uid: string }; Returns: undefined }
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
  public: {
    Enums: {},
  },
} as const
