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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          project_id: string | null
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          project_id?: string | null
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          project_id?: string | null
          record_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_shares: {
        Row: {
          client_id: string
          created_at: string
          expires_at: string | null
          id: string
          permission: string
          project_id: string
          revoked_at: string | null
          shared_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          permission?: string
          project_id: string
          revoked_at?: string | null
          shared_by?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          permission?: string
          project_id?: string
          revoked_at?: string | null
          shared_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_shares_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_shares_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_shares_shared_by_fkey"
            columns: ["shared_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      countertops: {
        Row: {
          cabinet_ids: string[]
          created_at: string
          created_by: string | null
          depth_mm: number
          elevation_mm: number
          id: string
          length_mm: number
          material_id: string | null
          name: string
          overhang_back_mm: number
          overhang_front_mm: number
          overhang_left_mm: number
          overhang_right_mm: number
          position_x_mm: number
          position_y_mm: number
          project_id: string
          room_id: string
          rotation_deg: number
          sort_order: number
          thickness_mm: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cabinet_ids?: string[]
          created_at?: string
          created_by?: string | null
          depth_mm: number
          elevation_mm: number
          id?: string
          length_mm: number
          material_id?: string | null
          name: string
          overhang_back_mm?: number
          overhang_front_mm?: number
          overhang_left_mm?: number
          overhang_right_mm?: number
          position_x_mm: number
          position_y_mm: number
          project_id: string
          room_id: string
          rotation_deg?: number
          sort_order?: number
          thickness_mm: number
          updated_at?: string
        }
        Update: {
          cabinet_ids?: string[]
          created_at?: string
          created_by?: string | null
          depth_mm?: number
          elevation_mm?: number
          id?: string
          length_mm?: number
          material_id?: string | null
          name?: string
          overhang_back_mm?: number
          overhang_front_mm?: number
          overhang_left_mm?: number
          overhang_right_mm?: number
          position_x_mm?: number
          position_y_mm?: number
          project_id?: string
          room_id?: string
          rotation_deg?: number
          sort_order?: number
          thickness_mm?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "countertops_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "countertops_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "countertops_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          city: string | null
          company_name: string | null
          country_code: string | null
          created_at: string
          created_by: string | null
          customer_type: string
          deleted_at: string | null
          email: string | null
          first_name: string
          id: string
          internal_notes: string | null
          last_name: string
          name: string
          phone: string | null
          postal_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          company_name?: string | null
          country_code?: string | null
          created_at?: string
          created_by?: string | null
          customer_type?: string
          deleted_at?: string | null
          email?: string | null
          first_name: string
          id?: string
          internal_notes?: string | null
          last_name: string
          name: string
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          city?: string | null
          company_name?: string | null
          country_code?: string | null
          created_at?: string
          created_by?: string | null
          customer_type?: string
          deleted_at?: string | null
          email?: string | null
          first_name?: string
          id?: string
          internal_notes?: string | null
          last_name?: string
          name?: string
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      furniture_items: {
        Row: {
          allow_overlap: boolean
          cabinet_type: string
          category: string
          components: NonNullable<Json>
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          depth_mm: number
          elevation_mm: number
          engine_version: number
          height_mm: number
          id: string
          name: string
          position_x_mm: number | null
          position_y_mm: number | null
          project_id: string
          room_id: string | null
          rotation_deg: number
          sort_order: number
          updated_at: string
          width_mm: number
        }
        ComputedFields: never
        Insert: {
          allow_overlap?: boolean
          cabinet_type: string
          category: string
          components?: NonNullable<Json>
          config: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          depth_mm: number
          elevation_mm?: number
          engine_version: number
          height_mm: number
          id?: string
          name: string
          position_x_mm?: number | null
          position_y_mm?: number | null
          project_id: string
          room_id?: string | null
          rotation_deg?: number
          sort_order?: number
          updated_at?: string
          width_mm: number
        }
        Update: {
          allow_overlap?: boolean
          cabinet_type?: string
          category?: string
          components?: NonNullable<Json>
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          depth_mm?: number
          elevation_mm?: number
          engine_version?: number
          height_mm?: number
          id?: string
          name?: string
          position_x_mm?: number | null
          position_y_mm?: number | null
          project_id?: string
          room_id?: string | null
          rotation_deg?: number
          sort_order?: number
          updated_at?: string
          width_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "furniture_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "furniture_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "furniture_items_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      hardware_items: {
        Row: {
          category: string
          created_at: string
          id: string
          is_active: boolean
          manufacturer: string | null
          name: string
          product_code: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          id: string
          is_active?: boolean
          manufacturer?: string | null
          name: string
          product_code?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          manufacturer?: string | null
          name?: string
          product_code?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      manufacturing_snapshots: {
        Row: {
          calculation_version: number
          created_at: string
          created_by: string | null
          engine_version: number
          error_count: number
          id: string
          input_hash: string
          project_id: string
          project_version: number | null
          result: NonNullable<Json>
          settings: NonNullable<Json>
          status: string
          warning_count: number
        }
        ComputedFields: never
        Insert: {
          calculation_version: number
          created_at?: string
          created_by?: string | null
          engine_version: number
          error_count?: number
          id?: string
          input_hash: string
          project_id: string
          project_version?: number | null
          result: NonNullable<Json>
          settings: NonNullable<Json>
          status: string
          warning_count?: number
        }
        Update: {
          calculation_version?: number
          created_at?: string
          created_by?: string | null
          engine_version?: number
          error_count?: number
          id?: string
          input_hash?: string
          project_id?: string
          project_version?: number | null
          result?: NonNullable<Json>
          settings?: NonNullable<Json>
          status?: string
          warning_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "manufacturing_snapshots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manufacturing_snapshots_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      materials: {
        Row: {
          category: string
          color: string | null
          created_at: string
          has_grain: boolean
          id: string
          is_active: boolean
          manufacturer: string | null
          name: string
          product_code: string | null
          roughness: number | null
          sheet_length_mm: number | null
          sheet_width_mm: number | null
          texture_url: string | null
          thickness_mm: number | null
          updated_at: string
          waste_pct: number | null
        }
        ComputedFields: never
        Insert: {
          category: string
          color?: string | null
          created_at?: string
          has_grain?: boolean
          id: string
          is_active?: boolean
          manufacturer?: string | null
          name: string
          product_code?: string | null
          roughness?: number | null
          sheet_length_mm?: number | null
          sheet_width_mm?: number | null
          texture_url?: string | null
          thickness_mm?: number | null
          updated_at?: string
          waste_pct?: number | null
        }
        Update: {
          category?: string
          color?: string | null
          created_at?: string
          has_grain?: boolean
          id?: string
          is_active?: boolean
          manufacturer?: string | null
          name?: string
          product_code?: string | null
          roughness?: number | null
          sheet_length_mm?: number | null
          sheet_width_mm?: number | null
          texture_url?: string | null
          thickness_mm?: number | null
          updated_at?: string
          waste_pct?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_active?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_financials: {
        Row: {
          actual_price: number | null
          created_at: string
          currency: string
          internal_notes: string | null
          labor_cost: number | null
          material_cost: number | null
          project_id: string
          quoted_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_price?: number | null
          created_at?: string
          currency?: string
          internal_notes?: string | null
          labor_cost?: number | null
          material_cost?: number | null
          project_id: string
          quoted_price?: number | null
          updated_at?: string
        }
        Update: {
          actual_price?: number | null
          created_at?: string
          currency?: string
          internal_notes?: string | null
          labor_cost?: number | null
          material_cost?: number | null
          project_id?: string
          quoted_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_financials_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_internals: {
        Row: {
          created_at: string
          estimated_price: number | null
          internal_notes: string | null
          project_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimated_price?: number | null
          internal_notes?: string | null
          project_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          estimated_price?: number | null
          internal_notes?: string | null
          project_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_internals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          added_by: string | null
          created_at: string
          id: string
          member_role: string
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          id?: string
          member_role?: string
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          id?: string
          member_role?: string
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string | null
          notes: string | null
          project_id: string
          snapshot: NonNullable<Json>
          updated_at: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          project_id: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          version_number: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          project_id?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          assigned_to: string | null
          code: string
          created_at: string
          created_by: string | null
          customer_id: string
          deleted_at: string | null
          description: string | null
          id: string
          name: string
          project_type: string
          site_address: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name: string
          project_type?: string
          site_address?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name?: string
          project_type?: string
          site_address?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      room_obstacles: {
        Row: {
          created_at: string
          depth_mm: number
          height_mm: number
          id: string
          label: string | null
          obstacle_type: string
          properties: NonNullable<Json>
          room_id: string
          rotation_deg: number
          updated_at: string
          wall_id: string | null
          width_mm: number
          x_mm: number
          y_mm: number
          z_mm: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          depth_mm: number
          height_mm: number
          id?: string
          label?: string | null
          obstacle_type: string
          properties?: NonNullable<Json>
          room_id: string
          rotation_deg?: number
          updated_at?: string
          wall_id?: string | null
          width_mm: number
          x_mm: number
          y_mm: number
          z_mm?: number
        }
        Update: {
          created_at?: string
          depth_mm?: number
          height_mm?: number
          id?: string
          label?: string | null
          obstacle_type?: string
          properties?: NonNullable<Json>
          room_id?: string
          rotation_deg?: number
          updated_at?: string
          wall_id?: string | null
          width_mm?: number
          x_mm?: number
          y_mm?: number
          z_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "room_obstacles_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_obstacles_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      room_openings: {
        Row: {
          created_at: string
          height_mm: number
          id: string
          offset_mm: number
          opening_type: string
          properties: NonNullable<Json>
          sill_height_mm: number
          swing: string | null
          updated_at: string
          wall_id: string
          width_mm: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height_mm: number
          id?: string
          offset_mm: number
          opening_type: string
          properties?: NonNullable<Json>
          sill_height_mm?: number
          swing?: string | null
          updated_at?: string
          wall_id: string
          width_mm: number
        }
        Update: {
          created_at?: string
          height_mm?: number
          id?: string
          offset_mm?: number
          opening_type?: string
          properties?: NonNullable<Json>
          sill_height_mm?: number
          swing?: string | null
          updated_at?: string
          wall_id?: string
          width_mm?: number
        }
        Relationships: [
          {
            foreignKeyName: "room_openings_wall_id_fkey"
            columns: ["wall_id"]
            isOneToOne: false
            referencedRelation: "walls"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          ceiling_height_mm: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          floor_level: number
          id: string
          name: string
          notes: string | null
          project_id: string
          room_type: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ceiling_height_mm: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          floor_level?: number
          id?: string
          name: string
          notes?: string | null
          project_id: string
          room_type?: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          ceiling_height_mm?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          floor_level?: number
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          room_type?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rooms_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          role_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          role_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      walls: {
        Row: {
          created_at: string
          end_x_mm: number
          end_y_mm: number
          height_mm: number | null
          id: string
          name: string | null
          room_id: string
          sequence: number
          start_x_mm: number
          start_y_mm: number
          thickness_mm: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_x_mm: number
          end_y_mm: number
          height_mm?: number | null
          id?: string
          name?: string | null
          room_id: string
          sequence: number
          start_x_mm: number
          start_y_mm: number
          thickness_mm?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_x_mm?: number
          end_y_mm?: number
          height_mm?: number | null
          id?: string
          name?: string | null
          room_id?: string
          sequence?: number
          start_x_mm?: number
          start_y_mm?: number
          thickness_mm?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "walls_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_project: {
        Args: {
          p_actual_price?: number
          p_assigned_to?: string
          p_customer_id: string
          p_description?: string
          p_estimated_price?: number
          p_internal_notes?: string
          p_name: string
          p_project_type?: string
          p_status?: string
        }
        Returns: string
      }
      create_room: {
        Args: {
          p_ceiling_height_mm: number
          p_name: string
          p_project_id: string
          p_room_type: string
          p_walls?: Json
        }
        Returns: string
      }
      customer_cities: { Args: Record<PropertyKey, never>; Returns: string[] }
      save_furniture_layout: {
        Args: {
          p_cabinets: Json
          p_countertops: Json
          p_deleted_cabinet_ids: string[]
          p_deleted_countertop_ids: string[]
          p_project_id: string
          p_room_id: string
        }
        Returns: Json
      }
      save_room_layout: {
        Args: {
          p_ceiling_height_mm: number
          p_expected_updated_at: string
          p_name: string
          p_obstacles: Json
          p_openings: Json
          p_room_id: string
          p_room_type: string
          p_walls: Json
        }
        Returns: string
      }
      update_project: {
        Args: {
          p_actual_price?: number
          p_assigned_to?: string
          p_change_note?: string
          p_description?: string
          p_estimated_price?: number
          p_expected_updated_at: string
          p_internal_notes?: string
          p_name: string
          p_project_id: string
          p_project_type?: string
          p_status?: string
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
