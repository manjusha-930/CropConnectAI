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
      crops: {
        Row: {
          id: string
          created_at: string
          name: string
          farmer_id: string | null
          farmer_name: string
          location: string
          price: number
          unit: string
          quality: string
          stock: number
          image: string | null
          rating: number
        }
        Insert: {
          id?: string
          created_at?: string
          name: string
          farmer_id?: string | null
          farmer_name: string
          location: string
          price: number
          unit: string
          quality: string
          stock: number
          image?: string | null
          rating?: number
        }
        Update: {
          id?: string
          created_at?: string
          name?: string
          farmer_id?: string | null
          farmer_name?: string
          location?: string
          price?: number
          unit?: string
          quality?: string
          stock?: number
          image?: string | null
          rating?: number
        }
      }
      orders: {
        Row: {
          id: string
          created_at: string
          crop_id: string | null
          crop_name: string
          buyer_id: string | null
          buyer_name: string
          farmer_id: string | null
          farmer_name: string | null
          qty: number
          amount: number
          status: string
        }
        Insert: {
          id?: string
          created_at?: string
          crop_id?: string | null
          crop_name: string
          buyer_id?: string | null
          buyer_name: string
          farmer_id?: string | null
          farmer_name?: string | null
          qty: number
          amount: number
          status?: string
        }
        Update: {
          id?: string
          created_at?: string
          crop_id?: string | null
          crop_name?: string
          buyer_id?: string | null
          buyer_name?: string
          farmer_id?: string | null
          farmer_name?: string | null
          qty?: number
          amount?: number
          status?: string
        }
      }
      messages: {
        Row: {
          id: string
          created_at: string
          sender_id: string
          sender_name: string
          receiver_id: string
          text: string
          read: boolean
        }
        Insert: {
          id?: string
          created_at?: string
          sender_id: string
          sender_name: string
          receiver_id: string
          text: string
          read?: boolean
        }
        Update: {
          id?: string
          created_at?: string
          sender_id?: string
          sender_name?: string
          receiver_id?: string
          text?: string
          read?: boolean
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
