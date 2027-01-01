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
      ai_image_requests: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          requested_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          requested_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          requested_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_image_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ai_image_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_integrations: {
        Row: {
          base_url: string | null
          created_at: string
          has_key: boolean
          id: string
          key_ciphertext: string | null
          key_last4: string | null
          kind: string
          model: string
          monthly_limit: number | null
          organization_id: string
          provider: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_url?: string | null
          created_at?: string
          has_key?: never
          id?: string
          key_ciphertext?: string | null
          key_last4?: string | null
          kind: string
          model: string
          monthly_limit?: number | null
          organization_id?: string
          provider: string
          updated_at?: string
        }
        Update: {
          base_url?: string | null
          created_at?: string
          has_key?: never
          id?: string
          key_ciphertext?: string | null
          key_last4?: string | null
          kind?: string
          model?: string
          monthly_limit?: number | null
          organization_id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_integrations_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          organization_id: string | null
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
          organization_id?: string | null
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
          organization_id?: string | null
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
      catalog_prices: {
        Row: {
          created_at: string
          currency: string
          hardware_id: string | null
          id: string
          material_id: string | null
          organization_id: string
          supplier: string | null
          unit: string
          unit_cost: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency: string
          hardware_id?: string | null
          id?: string
          material_id?: string | null
          organization_id?: string
          supplier?: string | null
          unit: string
          unit_cost: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          currency?: string
          hardware_id?: string | null
          id?: string
          material_id?: string | null
          organization_id?: string
          supplier?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_prices_hardware_id_fkey"
            columns: ["organization_id", "hardware_id"]
            isOneToOne: false
            referencedRelation: "hardware_items"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "catalog_prices_material_id_fkey"
            columns: ["organization_id", "material_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "catalog_prices_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_prices_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      change_requests: {
        Row: {
          category: string
          client_reply: string | null
          created_at: string
          created_by: string | null
          description: string
          design_review_id: string | null
          id: string
          project_id: string
          project_version_id: string | null
          reference_image_path: string | null
          resolved_in_review_id: string | null
          responded_at: string | null
          responded_by: string | null
          response: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          client_reply?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          design_review_id?: string | null
          id?: string
          project_id: string
          project_version_id?: string | null
          reference_image_path?: string | null
          resolved_in_review_id?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          client_reply?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          design_review_id?: string | null
          id?: string
          project_id?: string
          project_version_id?: string | null
          reference_image_path?: string | null
          resolved_in_review_id?: string | null
          responded_at?: string | null
          responded_by?: string | null
          response?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "change_requests_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_design_review_id_fkey"
            columns: ["design_review_id"]
            isOneToOne: false
            referencedRelation: "design_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_project_version_id_fkey"
            columns: ["project_version_id"]
            isOneToOne: false
            referencedRelation: "project_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_resolved_in_review_id_fkey"
            columns: ["resolved_in_review_id"]
            isOneToOne: false
            referencedRelation: "design_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "change_requests_responded_by_fkey"
            columns: ["responded_by"]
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
          organization_id: string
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
          organization_id?: string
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
          organization_id?: string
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
          {
            foreignKeyName: "customers_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      design_approvals: {
        Row: {
          client_id: string | null
          comment: string | null
          created_at: string
          decision: string
          design_hash: string
          design_review_id: string
          id: string
          project_id: string
          project_version_id: string
          quotation_id: string | null
          recorded_by: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          decision: string
          design_hash: string
          design_review_id: string
          id?: string
          project_id: string
          project_version_id: string
          quotation_id?: string | null
          recorded_by?: string | null
        }
        Update: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          decision?: string
          design_hash?: string
          design_review_id?: string
          id?: string
          project_id?: string
          project_version_id?: string
          quotation_id?: string | null
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "design_approvals_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_approvals_design_review_id_fkey"
            columns: ["design_review_id"]
            isOneToOne: false
            referencedRelation: "design_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_approvals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_approvals_project_version_id_fkey"
            columns: ["project_version_id"]
            isOneToOne: false
            referencedRelation: "project_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_approvals_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_approvals_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      design_reviews: {
        Row: {
          decided_at: string | null
          design_hash: string
          design_snapshot: NonNullable<Json>
          id: string
          message: string | null
          project_id: string
          project_version_id: string
          published_at: string
          published_by: string | null
          quotation_id: string | null
          review_number: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          design_hash: string
          design_snapshot: NonNullable<Json>
          id?: string
          message?: string | null
          project_id: string
          project_version_id: string
          published_at?: string
          published_by?: string | null
          quotation_id?: string | null
          review_number: number
          status?: string
          updated_at?: string
        }
        Update: {
          decided_at?: string | null
          design_hash?: string
          design_snapshot?: NonNullable<Json>
          id?: string
          message?: string | null
          project_id?: string
          project_version_id?: string
          published_at?: string
          published_by?: string | null
          quotation_id?: string | null
          review_number?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "design_reviews_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_reviews_project_version_id_fkey"
            columns: ["project_version_id"]
            isOneToOne: false
            referencedRelation: "project_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_reviews_published_by_fkey"
            columns: ["published_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "design_reviews_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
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
          organization_id: string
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
          organization_id?: string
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
          organization_id?: string
          product_code?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hardware_items_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      installation_team: {
        Row: {
          created_at: string
          installation_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          installation_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          installation_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "installation_team_installation_id_fkey"
            columns: ["installation_id"]
            isOneToOne: false
            referencedRelation: "installations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installation_team_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      installations: {
        Row: {
          address: string
          completed_at: string | null
          contact_email: string | null
          contact_name: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          planned_end: string
          planned_start: string
          production_order_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          completed_at?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          planned_end: string
          planned_start: string
          production_order_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string
          completed_at?: string | null
          contact_email?: string | null
          contact_name?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          planned_end?: string
          planned_start?: string
          production_order_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "installations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "installations_production_order_id_fkey"
            columns: ["production_order_id"]
            isOneToOne: true
            referencedRelation: "production_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      kitchen_components: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          items: NonNullable<Json>
          name: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          items: NonNullable<Json>
          name: string
          organization_id?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          items?: NonNullable<Json>
          name?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kitchen_components_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "kitchen_components_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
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
          organization_id: string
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
          organization_id?: string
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
          organization_id?: string
          product_code?: string | null
          roughness?: number | null
          sheet_length_mm?: number | null
          sheet_width_mm?: number | null
          texture_url?: string | null
          thickness_mm?: number | null
          updated_at?: string
          waste_pct?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "materials_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          project_id: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          project_id?: string | null
          read_at?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          project_id?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      preproduction_checks: {
        Row: {
          done_at: string | null
          done_by: string | null
          item: string
          note: string | null
          project_id: string
          requested_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          done_at?: string | null
          done_by?: string | null
          item: string
          note?: string | null
          project_id: string
          requested_at?: string | null
          updated_at?: string
        }
        Update: {
          done_at?: string | null
          done_by?: string | null
          item?: string
          note?: string | null
          project_id?: string
          requested_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "preproduction_checks_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "preproduction_checks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      production_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          from_value: string | null
          id: string
          production_order_id: string
          task_id: string | null
          to_value: string | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          from_value?: string | null
          id?: string
          production_order_id: string
          task_id?: string | null
          to_value?: string | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          from_value?: string | null
          id?: string
          production_order_id?: string
          task_id?: string | null
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "production_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_events_production_order_id_fkey"
            columns: ["production_order_id"]
            isOneToOne: false
            referencedRelation: "production_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "production_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      production_orders: {
        Row: {
          actual_completion_date: string | null
          actual_start_date: string | null
          assigned_to: string | null
          created_at: string
          created_by: string | null
          id: string
          manufacturing_snapshot_id: string
          notes: string | null
          order_number: string
          planned_completion_date: string | null
          planned_start_date: string | null
          priority: string
          project_id: string
          quotation_id: string | null
          source_input_hash: string
          source_project_version: number | null
          status: string
          status_changed_at: string | null
          status_changed_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_completion_date?: string | null
          actual_start_date?: string | null
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          manufacturing_snapshot_id: string
          notes?: string | null
          order_number?: string
          planned_completion_date?: string | null
          planned_start_date?: string | null
          priority?: string
          project_id: string
          quotation_id?: string | null
          source_input_hash: string
          source_project_version?: number | null
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          updated_at?: string
        }
        Update: {
          actual_completion_date?: string | null
          actual_start_date?: string | null
          assigned_to?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          manufacturing_snapshot_id?: string
          notes?: string | null
          order_number?: string
          planned_completion_date?: string | null
          planned_start_date?: string | null
          priority?: string
          project_id?: string
          quotation_id?: string | null
          source_input_hash?: string
          source_project_version?: number | null
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_orders_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_orders_manufacturing_snapshot_id_fkey"
            columns: ["manufacturing_snapshot_id"]
            isOneToOne: false
            referencedRelation: "manufacturing_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_orders_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_orders_status_changed_by_fkey"
            columns: ["status_changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      production_tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          notes: string | null
          planned_start_date: string | null
          priority: string
          production_order_id: string
          stage: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          planned_start_date?: string | null
          priority?: string
          production_order_id: string
          stage: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          planned_start_date?: string | null
          priority?: string
          production_order_id?: string
          stage?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_tasks_production_order_id_fkey"
            columns: ["production_order_id"]
            isOneToOne: false
            referencedRelation: "production_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_active: boolean
          organization_id: string | null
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
          organization_id?: string | null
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
          organization_id?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_appointments: {
        Row: {
          assignee: string | null
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          kind: string
          notes: string | null
          project_id: string
          starts_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee?: string | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          kind: string
          notes?: string | null
          project_id: string
          starts_at: string
          status?: string
          updated_at?: string
        }
        Update: {
          assignee?: string | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          kind?: string
          notes?: string | null
          project_id?: string
          starts_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_appointments_assignee_fkey"
            columns: ["assignee"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_appointments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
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
      project_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          id: string
          project_id: string
          revoked_at: string | null
          revoked_by: string | null
          token_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          expires_at: string
          id?: string
          project_id: string
          revoked_at?: string | null
          revoked_by?: string | null
          token_hash: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          id?: string
          project_id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_invitations_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_invitations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_invitations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_invitations_revoked_by_fkey"
            columns: ["revoked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      project_payments: {
        Row: {
          amount: number | null
          due_date: string | null
          kind: string
          method: string | null
          paid_date: string | null
          percent: number
          project_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          due_date?: string | null
          kind: string
          method?: string | null
          paid_date?: string | null
          percent: number
          project_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          amount?: number | null
          due_date?: string | null
          kind?: string
          method?: string | null
          paid_date?: string | null
          percent?: number
          project_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_payments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_payments_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_renders: {
        Row: {
          client_visible: boolean
          created_at: string
          created_by: string | null
          id: string
          label: string
          path: string
          project_id: string
          room_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          path: string
          project_id: string
          room_id?: string | null
        }
        Update: {
          client_visible?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          path?: string
          project_id?: string
          room_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_renders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_renders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_renders_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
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
          organization_id: string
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
          organization_id?: string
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
          organization_id?: string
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
          {
            foreignKeyName: "projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_client_responses: {
        Row: {
          client_id: string | null
          comment: string | null
          created_at: string
          id: string
          project_id: string
          quotation_id: string
          response: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          project_id: string
          quotation_id: string
          response: string
        }
        Update: {
          client_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          project_id?: string
          quotation_id?: string
          response?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_client_responses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_client_responses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_client_responses_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_events: {
        Row: {
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          event_type: string
          from_status: string | null
          id: string
          quotation_id: string
          quotation_number: string
          to_status: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          from_status?: string | null
          id?: string
          quotation_id: string
          quotation_number: string
          to_status?: string | null
          version_number: number
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          from_status?: string | null
          id?: string
          quotation_id?: string
          quotation_number?: string
          to_status?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotation_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_events_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_internals: {
        Row: {
          cost_total: number | null
          created_at: string
          internal_notes: string | null
          pricing: NonNullable<Json>
          quotation_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_total?: number | null
          created_at?: string
          internal_notes?: string | null
          pricing?: NonNullable<Json>
          quotation_id: string
          updated_at?: string
        }
        Update: {
          cost_total?: number | null
          created_at?: string
          internal_notes?: string | null
          pricing?: NonNullable<Json>
          quotation_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_internals_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: true
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_item_costs: {
        Row: {
          cost_source: Json | null
          cost_total: number | null
          created_at: string
          item_id: string
          quotation_id: string
          unit_cost: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost_source?: Json | null
          cost_total?: number | null
          created_at?: string
          item_id: string
          quotation_id: string
          unit_cost?: number | null
          updated_at?: string
        }
        Update: {
          cost_source?: Json | null
          cost_total?: number | null
          created_at?: string
          item_id?: string
          quotation_id?: string
          unit_cost?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_item_costs_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "quotation_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotation_item_costs_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotation_items: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          position: number
          quantity: number
          quotation_id: string
          source_reference: string | null
          total_price: number | null
          unit: string
          unit_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          description: string
          id?: string
          position?: number
          quantity: number
          quotation_id: string
          source_reference?: string | null
          total_price?: number | null
          unit: string
          unit_price?: number | null
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          position?: number
          quantity?: number
          quotation_id?: string
          source_reference?: string | null
          total_price?: number | null
          unit?: string
          unit_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotation_items_quotation_id_fkey"
            columns: ["quotation_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
        ]
      }
      quotations: {
        Row: {
          accepted_at: string | null
          approved_at: string | null
          approved_by: string | null
          archived_at: string | null
          change_summary: Json | null
          created_at: string
          created_by: string | null
          currency: string
          customer_id: string
          discount: number
          discount_type: string
          discount_value: number
          id: string
          manufacturing_snapshot_id: string | null
          notes: string | null
          previous_version_id: string | null
          pricing_complete: boolean
          project_id: string
          quotation_number: string
          rejected_at: string | null
          sent_at: string | null
          shared_with_client: boolean
          source_project_version: number | null
          status: string
          status_changed_at: string | null
          subtotal: number
          superseded_at: string | null
          tax_amount: number
          tax_rate: number | null
          terms: string | null
          total_amount: number
          updated_at: string
          valid_until: string | null
          version_number: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          change_summary?: Json | null
          created_at?: string
          created_by?: string | null
          currency: string
          customer_id: string
          discount?: number
          discount_type?: string
          discount_value?: number
          id?: string
          manufacturing_snapshot_id?: string | null
          notes?: string | null
          previous_version_id?: string | null
          pricing_complete?: boolean
          project_id: string
          quotation_number?: string
          rejected_at?: string | null
          sent_at?: string | null
          shared_with_client?: boolean
          source_project_version?: number | null
          status?: string
          status_changed_at?: string | null
          subtotal?: number
          superseded_at?: string | null
          tax_amount?: number
          tax_rate?: number | null
          terms?: string | null
          total_amount?: number
          updated_at?: string
          valid_until?: string | null
          version_number?: number
        }
        Update: {
          accepted_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string | null
          change_summary?: Json | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id?: string
          discount?: number
          discount_type?: string
          discount_value?: number
          id?: string
          manufacturing_snapshot_id?: string | null
          notes?: string | null
          previous_version_id?: string | null
          pricing_complete?: boolean
          project_id?: string
          quotation_number?: string
          rejected_at?: string | null
          sent_at?: string | null
          shared_with_client?: boolean
          source_project_version?: number | null
          status?: string
          status_changed_at?: string | null
          subtotal?: number
          superseded_at?: string | null
          tax_amount?: number
          tax_rate?: number | null
          terms?: string | null
          total_amount?: number
          updated_at?: string
          valid_until?: string | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quotations_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_manufacturing_snapshot_id_fkey"
            columns: ["manufacturing_snapshot_id"]
            isOneToOne: false
            referencedRelation: "manufacturing_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_previous_version_id_fkey"
            columns: ["previous_version_id"]
            isOneToOne: false
            referencedRelation: "quotations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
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
      room_objects: {
        Row: {
          allow_overlap: boolean
          catalog_id: string
          created_at: string
          created_by: string | null
          elevation_mm: number
          id: string
          name: string
          position_x_mm: number
          position_y_mm: number
          project_id: string
          room_id: string
          rotation_deg: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_overlap?: boolean
          catalog_id: string
          created_at?: string
          created_by?: string | null
          elevation_mm?: number
          id?: string
          name: string
          position_x_mm: number
          position_y_mm: number
          project_id: string
          room_id: string
          rotation_deg?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          allow_overlap?: boolean
          catalog_id?: string
          created_at?: string
          created_by?: string | null
          elevation_mm?: number
          id?: string
          name?: string
          position_x_mm?: number
          position_y_mm?: number
          project_id?: string
          room_id?: string
          rotation_deg?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "room_objects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_objects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "room_objects_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "rooms"
            referencedColumns: ["id"]
          },
        ]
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
          material_defaults: NonNullable<Json>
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
          material_defaults?: NonNullable<Json>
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
          material_defaults?: NonNullable<Json>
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
      supplier_price_items: {
        Row: {
          attrs: NonNullable<Json>
          category: string
          code: string
          id: string
          list_id: string
          name: string
          price: number | null
          unit: string
        }
        ComputedFields: never
        Insert: {
          attrs?: NonNullable<Json>
          category: string
          code: string
          id?: string
          list_id: string
          name: string
          price?: number | null
          unit: string
        }
        Update: {
          attrs?: NonNullable<Json>
          category?: string
          code?: string
          id?: string
          list_id?: string
          name?: string
          price?: number | null
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_price_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "supplier_price_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_price_lists: {
        Row: {
          active: boolean
          created_by: string | null
          id: string
          imported_at: string
          name: string
          organization_id: string
          supplier: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_by?: string | null
          id?: string
          imported_at?: string
          name: string
          organization_id?: string
          supplier: string
        }
        Update: {
          active?: boolean
          created_by?: string | null
          id?: string
          imported_at?: string
          name?: string
          organization_id?: string
          supplier?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_price_lists_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_price_lists_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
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
      walkin_films: {
        Row: {
          created_at: string
          created_by: string | null
          design_version_id: string
          film_path: string
          id: string
          is_stale: boolean
          poster_path: string
          project_id: string
          stops: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          design_version_id: string
          film_path: string
          id?: string
          is_stale?: boolean
          poster_path: string
          project_id: string
          stops: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          design_version_id?: string
          film_path?: string
          id?: string
          is_stale?: boolean
          poster_path?: string
          project_id?: string
          stops?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "walkin_films_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walkin_films_design_version_id_fkey"
            columns: ["design_version_id"]
            isOneToOne: true
            referencedRelation: "design_reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "walkin_films_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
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
      workshop_settings: {
        Row: {
          auto_pricing: boolean
          company_address: string | null
          company_email: string | null
          company_name: string | null
          company_phone: string | null
          company_tax_id: string | null
          created_at: string
          currency: string
          default_edge_banding_id: string | null
          default_leg_height_mm: number
          default_margin_pct: number | null
          default_tax_rate: number | null
          hardware_rules: Json | null
          id: string
          installation_per_cabinet: number | null
          installation_per_countertop: number | null
          labor_hourly_rate: number | null
          labor_minutes_per_cabinet: number | null
          labor_minutes_per_part: number | null
          organization_id: string
          quotation_terms: string | null
          quotation_validity_days: number
          singleton: boolean
          transport_cost: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          auto_pricing?: boolean
          company_address?: string | null
          company_email?: string | null
          company_name?: string | null
          company_phone?: string | null
          company_tax_id?: string | null
          created_at?: string
          currency?: string
          default_edge_banding_id?: string | null
          default_leg_height_mm?: number
          default_margin_pct?: number | null
          default_tax_rate?: number | null
          hardware_rules?: Json | null
          id?: string
          installation_per_cabinet?: number | null
          installation_per_countertop?: number | null
          labor_hourly_rate?: number | null
          labor_minutes_per_cabinet?: number | null
          labor_minutes_per_part?: number | null
          organization_id?: string
          quotation_terms?: string | null
          quotation_validity_days?: number
          singleton?: boolean
          transport_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          auto_pricing?: boolean
          company_address?: string | null
          company_email?: string | null
          company_name?: string | null
          company_phone?: string | null
          company_tax_id?: string | null
          created_at?: string
          currency?: string
          default_edge_banding_id?: string | null
          default_leg_height_mm?: number
          default_margin_pct?: number | null
          default_tax_rate?: number | null
          hardware_rules?: Json | null
          id?: string
          installation_per_cabinet?: number | null
          installation_per_countertop?: number | null
          labor_hourly_rate?: number | null
          labor_minutes_per_cabinet?: number | null
          labor_minutes_per_part?: number | null
          organization_id?: string
          quotation_terms?: string | null
          quotation_validity_days?: number
          singleton?: boolean
          transport_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workshop_settings_default_edge_banding_fkey"
            columns: ["organization_id", "default_edge_banding_id"]
            isOneToOne: false
            referencedRelation: "materials"
            referencedColumns: ["organization_id", "id"]
          },
          {
            foreignKeyName: "workshop_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workshop_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_project_invitation: { Args: { p_token: string }; Returns: string }
      activate_price_list: { Args: { p_list_id: string }; Returns: undefined }
      admin_space_usage: {
        Args: Record<PropertyKey, never>
        Returns: {
          database_bytes: number
          storage_bytes: number
        }[]
      }
      ai_image_finish: {
        Args: { p_ok: boolean; p_request_id: string }
        Returns: undefined
      }
      ai_image_start: { Args: Record<PropertyKey, never>; Returns: string }
      ai_images_this_month: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ai_runtime_config: {
        Args: { p_kind: string }
        Returns: {
          base_url: string
          key_ciphertext: string
          model: string
          organization_id: string
          provider: string
        }[]
      }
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
      create_quotation: {
        Args: {
          p_header: Json
          p_internal: Json
          p_items: Json
          p_previous_version_id?: string
          p_project_id: string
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
      decide_design_review: {
        Args: {
          p_comment?: string
          p_decision: string
          p_on_behalf_of?: string
          p_review_id: string
        }
        Returns: string
      }
      import_price_list: {
        Args: { p_items: Json; p_name: string; p_supplier: string }
        Returns: string
      }
      mark_quotation_viewed: {
        Args: { p_quotation_id: string }
        Returns: undefined
      }
      portal_appointments: {
        Args: { p_project_id: string }
        Returns: {
          ends_at: string
          id: string
          kind: string
          starts_at: string
          status: string
        }[]
      }
      portal_project_payments: {
        Args: { p_project_id: string }
        Returns: {
          amount: number
          due_date: string
          kind: string
          paid_date: string
          percent: number
        }[]
      }
      portal_walkin_film: { Args: { p_project_id: string }; Returns: Json }
      project_deposit_paid_on: {
        Args: { p_project_id: string }
        Returns: string
      }
      project_design_current: { Args: { p_project_id: string }; Returns: Json }
      project_design_state: {
        Args: { p_project_id: string }
        Returns: {
          approval_current: boolean
          current_hash: string
          design_changed: boolean
          latest_hash: string
          latest_review_id: string
          latest_review_number: number
          latest_status: string
        }[]
      }
      project_timeline: {
        Args: { p_project_id: string }
        Returns: {
          detail: string
          event_type: string
          occurred_at: string
          title: string
        }[]
      }
      publish_design_review: {
        Args: {
          p_message?: string
          p_project_id: string
          p_quotation_id?: string
        }
        Returns: string
      }
      quotation_document_header: {
        Args: { p_quotation_id: string }
        Returns: Json
      }
      request_from_client: {
        Args: { p_item: string; p_message: string; p_project_id: string }
        Returns: undefined
      }
      respond_to_quotation: {
        Args: { p_comment?: string; p_quotation_id: string; p_response: string }
        Returns: string
      }
      restore_approved_design: {
        Args: { p_review_id: string }
        Returns: undefined
      }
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
      save_quotation_draft: {
        Args: {
          p_expected_updated_at: string
          p_header: Json
          p_internal: Json
          p_items: Json
          p_quotation_id: string
        }
        Returns: string
      }
      save_room_layout:
        | {
            Args: {
              p_cabinets: Json
              p_countertops: Json
              p_deleted_cabinet_ids: string[]
              p_deleted_countertop_ids: string[]
              p_deleted_object_ids: string[]
              p_material_defaults?: Json
              p_objects: Json
              p_project_id: string
              p_room_id: string
            }
            Returns: Json
          }
        | {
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
      schedule_installation: {
        Args: {
          p_installation: Json
          p_production_order_id: string
          p_team: string[]
        }
        Returns: string
      }
      start_project: {
        Args: {
          p_customer_id: string
          p_first_name: string
          p_last_name: string
          p_measurement_minutes?: number
          p_measurement_starts_at?: string
          p_phone: string
          p_project_name: string
          p_project_type: string
          p_site_address: string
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
      workshop_hardware_rules: {
        Args: Record<PropertyKey, never>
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
  public: {
    Enums: {},
  },
} as const
