export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      alert_preferences: {
        Row: {
          sms_enabled: boolean
          telegram_enabled: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          sms_enabled?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          sms_enabled?: boolean
          telegram_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'alert_preferences_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      deliveries: {
        Row: {
          attempt_count: number
          channel: Database['public']['Enums']['delivery_channel']
          created_at: string
          id: string
          last_error: string | null
          next_attempt_at: string
          provider_message_id: string | null
          signal_id: string
          status: Database['public']['Enums']['delivery_status']
          updated_at: string
          user_id: string
        }
        Insert: {
          attempt_count?: number
          channel: Database['public']['Enums']['delivery_channel']
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          provider_message_id?: string | null
          signal_id: string
          status?: Database['public']['Enums']['delivery_status']
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt_count?: number
          channel?: Database['public']['Enums']['delivery_channel']
          created_at?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          provider_message_id?: string | null
          signal_id?: string
          status?: Database['public']['Enums']['delivery_status']
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'deliveries_signal_id_fkey'
            columns: ['signal_id']
            isOneToOne: false
            referencedRelation: 'signals'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'deliveries_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
        }
        Insert: {
          created_at?: string
          id: string
        }
        Update: {
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      scan_runs: {
        Row: {
          bar_open_time: string | null
          finished_at: string
          id: string
          message: string | null
          signal_id: string | null
          started_at: string
          status: Database['public']['Enums']['scan_status']
        }
        Insert: {
          bar_open_time?: string | null
          finished_at: string
          id?: string
          message?: string | null
          signal_id?: string | null
          started_at: string
          status: Database['public']['Enums']['scan_status']
        }
        Update: {
          bar_open_time?: string | null
          finished_at?: string
          id?: string
          message?: string | null
          signal_id?: string | null
          started_at?: string
          status?: Database['public']['Enums']['scan_status']
        }
        Relationships: [
          {
            foreignKeyName: 'scan_runs_signal_id_fkey'
            columns: ['signal_id']
            isOneToOne: false
            referencedRelation: 'signals'
            referencedColumns: ['id']
          },
        ]
      }
      signals: {
        Row: {
          atr: number
          bar_open_time: string
          created_at: string
          direction: Database['public']['Enums']['signal_direction']
          entry_price: number
          id: string
          instrument: string
          seq: number
          stop_price: number
          strategy_version: string
          target_price: number
          timeframe: string
        }
        Insert: {
          atr: number
          bar_open_time: string
          created_at?: string
          direction: Database['public']['Enums']['signal_direction']
          entry_price: number
          id?: string
          instrument: string
          stop_price: number
          strategy_version: string
          target_price: number
          timeframe: string
        }
        Update: {
          atr?: number
          bar_open_time?: string
          created_at?: string
          direction?: Database['public']['Enums']['signal_direction']
          entry_price?: number
          id?: string
          instrument?: string
          stop_price?: number
          strategy_version?: string
          target_price?: number
          timeframe?: string
        }
        Relationships: []
      }
      sms_destinations: {
        Row: {
          created_at: string
          phone_ciphertext: string
          phone_last4: string
          user_id: string
          verified_at: string
        }
        Insert: {
          created_at?: string
          phone_ciphertext: string
          phone_last4: string
          user_id: string
          verified_at: string
        }
        Update: {
          created_at?: string
          phone_ciphertext?: string
          phone_last4?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sms_destinations_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      sms_verification_codes: {
        Row: {
          attempts: number
          code_hash: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          phone_ciphertext: string
          phone_last4: string
          user_id: string
        }
        Insert: {
          attempts?: number
          code_hash: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          phone_ciphertext: string
          phone_last4: string
          user_id: string
        }
        Update: {
          attempts?: number
          code_hash?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          phone_ciphertext?: string
          phone_last4?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sms_verification_codes_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      telegram_link_tokens: {
        Row: {
          consumed_at: string | null
          expires_at: string
          token_hash: string
          user_id: string
        }
        Insert: {
          consumed_at?: string | null
          expires_at: string
          token_hash: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          expires_at?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'telegram_link_tokens_user_id_fkey'
            columns: ['user_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      telegram_links: {
        Row: {
          chat_id: string
          connected_at: string
          telegram_username: string | null
          user_id: string
        }
        Insert: {
          chat_id: string
          connected_at?: string
          telegram_username?: string | null
          user_id: string
        }
        Update: {
          chat_id?: string
          connected_at?: string
          telegram_username?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'telegram_links_user_id_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      webhook_events: {
        Row: {
          event_id: string
          provider: string
          received_at: string
        }
        Insert: {
          event_id: string
          provider: string
          received_at?: string
        }
        Update: {
          event_id?: string
          provider?: string
          received_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_sms_destination: {
        Args: {
          p_code_id: string
          p_now: string
          p_phone_ciphertext: string
          p_phone_last4: string
          p_user_id: string
        }
        Returns: boolean
      }
      claim_deliveries: {
        Args: {
          p_limit?: number
        }
        Returns: {
          attempt_count: number
          channel: Database['public']['Enums']['delivery_channel']
          created_at: string
          id: string
          last_error: string | null
          next_attempt_at: string
          provider_message_id: string | null
          signal_id: string
          status: Database['public']['Enums']['delivery_status']
          updated_at: string
          user_id: string
        }[]
      }
      enqueue_signal_deliveries: {
        Args: {
          p_signal_id: string
        }
        Returns: number
      }
      redeem_telegram_link: {
        Args: {
          p_chat_id: string
          p_now: string
          p_token_hash: string
          p_username: string | null
        }
        Returns: string
      }
    }
    Enums: {
      delivery_channel: 'telegram' | 'sms'
      delivery_status: 'pending' | 'sending' | 'sent' | 'delivered' | 'failed'
      scan_status: 'succeeded' | 'failed'
      signal_direction: 'long' | 'short'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
