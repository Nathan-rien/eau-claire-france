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
    PostgrestVersion: "13.0.4"
  }
  public: {
    Tables: {
      alertes_utilisateurs: {
        Row: {
          actif: boolean
          commune: string
          consent_rgpd: boolean
          created_at: string
          date_inscription: string
          email: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          commune: string
          consent_rgpd?: boolean
          created_at?: string
          date_inscription?: string
          email: string
          id?: string
          updated_at?: string
        }
        Update: {
          actif?: boolean
          commune?: string
          consent_rgpd?: boolean
          created_at?: string
          date_inscription?: string
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string | null
          details: Json | null
          event_type: string
          id: string
          ip_address: unknown
          severity: string
          timestamp: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string | null
          details?: Json | null
          event_type: string
          id?: string
          ip_address?: unknown
          severity: string
          timestamp?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: Json | null
          event_type?: string
          id?: string
          ip_address?: unknown
          severity?: string
          timestamp?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      blog_articles: {
        Row: {
          category: string
          content_md: string
          cover_image_url: string | null
          created_at: string
          excerpt: string
          id: string
          infographic: Json | null
          published_at: string
          reading_time_min: number
          seo_description: string | null
          seo_title: string | null
          slug: string
          sources: NonNullable<Json>
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          content_md: string
          cover_image_url?: string | null
          created_at?: string
          excerpt: string
          id?: string
          infographic?: Json | null
          published_at?: string
          reading_time_min?: number
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          sources?: NonNullable<Json>
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          content_md?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          infographic?: Json | null
          published_at?: string
          reading_time_min?: number
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          sources?: NonNullable<Json>
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      blog_generation_log: {
        Row: {
          article_id: string | null
          created_at: string
          error: string | null
          id: string
          payload: Json | null
          status: string
          topic: string | null
        }
        ComputedFields: never
        Insert: {
          article_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          payload?: Json | null
          status: string
          topic?: string | null
        }
        Update: {
          article_id?: string | null
          created_at?: string
          error?: string | null
          id?: string
          payload?: Json | null
          status?: string
          topic?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "blog_generation_log_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "blog_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      brand_retailer_mapping: {
        Row: {
          brand_name: string
          created_at: string
          id: string
          is_available: boolean
          price_position: string | null
          retailer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_name: string
          created_at?: string
          id?: string
          is_available?: boolean
          price_position?: string | null
          retailer_id: string
          updated_at?: string
        }
        Update: {
          brand_name?: string
          created_at?: string
          id?: string
          is_available?: boolean
          price_position?: string | null
          retailer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brand_retailer_mapping_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
        ]
      }
      eu_water_composition: {
        Row: {
          avg_value: number | null
          country_code: string
          country_name: string
          created_at: string
          data_year: number | null
          id: string
          max_value: number | null
          min_value: number | null
          parameter: string
          samples_count: number | null
          source: string
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avg_value?: number | null
          country_code: string
          country_name?: string
          created_at?: string
          data_year?: number | null
          id?: string
          max_value?: number | null
          min_value?: number | null
          parameter: string
          samples_count?: number | null
          source?: string
          unit?: string
          updated_at?: string
        }
        Update: {
          avg_value?: number | null
          country_code?: string
          country_name?: string
          created_at?: string
          data_year?: number | null
          id?: string
          max_value?: number | null
          min_value?: number | null
          parameter?: string
          samples_count?: number | null
          source?: string
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      indexation_status: {
        Row: {
          coverage_state: string | null
          created_at: string
          first_seen_unindexed: string | null
          id: string
          import_source: string | null
          is_indexed: boolean
          last_crawled_at: string | null
          updated_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          coverage_state?: string | null
          created_at?: string
          first_seen_unindexed?: string | null
          id?: string
          import_source?: string | null
          is_indexed?: boolean
          last_crawled_at?: string | null
          updated_at?: string
          url: string
        }
        Update: {
          coverage_state?: string | null
          created_at?: string
          first_seen_unindexed?: string | null
          id?: string
          import_source?: string | null
          is_indexed?: boolean
          last_crawled_at?: string | null
          updated_at?: string
          url?: string
        }
        Relationships: []
      }
      prices: {
        Row: {
          availability: string | null
          brand: string
          created_at: string
          id: string
          image_url: string | null
          is_promo: boolean | null
          pack_count: number | null
          price_per_l_eur: number | null
          price_total_eur: number | null
          product_name: string
          promo_label: string | null
          retailer_id: string
          run_id: string
          scraped_at: string
          sku: string | null
          total_volume_l: number | null
          unique_hash: string
          unit_volume_l: number | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: string | null
          brand: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_promo?: boolean | null
          pack_count?: number | null
          price_per_l_eur?: number | null
          price_total_eur?: number | null
          product_name: string
          promo_label?: string | null
          retailer_id: string
          run_id: string
          scraped_at?: string
          sku?: string | null
          total_volume_l?: number | null
          unique_hash: string
          unit_volume_l?: number | null
          url?: string | null
        }
        Update: {
          availability?: string | null
          brand?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_promo?: boolean | null
          pack_count?: number | null
          price_per_l_eur?: number | null
          price_total_eur?: number | null
          product_name?: string
          promo_label?: string | null
          retailer_id?: string
          run_id?: string
          scraped_at?: string
          sku?: string | null
          total_volume_l?: number | null
          unique_hash?: string
          unit_volume_l?: number | null
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prices_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prices_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      prices_history: {
        Row: {
          availability: string | null
          brand: string
          created_at: string
          id: string
          image_url: string | null
          is_promo: boolean | null
          pack_count: number | null
          price_per_l_eur: number | null
          price_total_eur: number | null
          product_name: string
          promo_label: string | null
          retailer_id: string
          run_id: string
          scraped_at: string
          sku: string | null
          total_volume_l: number | null
          unique_hash: string
          unit_volume_l: number | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          availability?: string | null
          brand: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_promo?: boolean | null
          pack_count?: number | null
          price_per_l_eur?: number | null
          price_total_eur?: number | null
          product_name: string
          promo_label?: string | null
          retailer_id: string
          run_id: string
          scraped_at?: string
          sku?: string | null
          total_volume_l?: number | null
          unique_hash: string
          unit_volume_l?: number | null
          url?: string | null
        }
        Update: {
          availability?: string | null
          brand?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_promo?: boolean | null
          pack_count?: number | null
          price_per_l_eur?: number | null
          price_total_eur?: number | null
          product_name?: string
          promo_label?: string | null
          retailer_id?: string
          run_id?: string
          scraped_at?: string
          sku?: string | null
          total_volume_l?: number | null
          unique_hash?: string
          unit_volume_l?: number | null
          url?: string | null
        }
        Relationships: []
      }
      prices_view_refresh_log: {
        Row: {
          id: string
          refreshed_at: string
          refreshed_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          refreshed_at?: string
          refreshed_by?: string | null
        }
        Update: {
          id?: string
          refreshed_at?: string
          refreshed_by?: string | null
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          count: number
          created_at: string
          id: string
          identifier: string
          last_reset: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          id?: string
          identifier: string
          last_reset?: string
          type: string
          updated_at?: string
        }
        Update: {
          count?: number
          created_at?: string
          id?: string
          identifier?: string
          last_reset?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      raw_products: {
        Row: {
          created_at: string
          id: string
          payload_json: NonNullable<Json>
          retailer_id: string
          run_id: string
          scraped_at: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          payload_json?: NonNullable<Json>
          retailer_id: string
          run_id: string
          scraped_at?: string
          url: string
        }
        Update: {
          created_at?: string
          id?: string
          payload_json?: NonNullable<Json>
          retailer_id?: string
          run_id?: string
          scraped_at?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "raw_products_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raw_products_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      retailers: {
        Row: {
          created_at: string
          domain: string
          id: string
          name: string
          search_url_template: string | null
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain: string
          id?: string
          name: string
          search_url_template?: string | null
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          domain?: string
          id?: string
          name?: string
          search_url_template?: string | null
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      runs: {
        Row: {
          created_at: string
          error: Json | null
          error_rate: number | null
          finished_at: string | null
          id: string
          items_found: number | null
          items_saved: number | null
          notes: string | null
          outliers_count: number | null
          payload: Json | null
          quality_score: number | null
          queued_at: string
          result: Json | null
          retailer_id: string | null
          started_at: string
          status: string
          type: string
          unknown_brands_count: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: Json | null
          error_rate?: number | null
          finished_at?: string | null
          id?: string
          items_found?: number | null
          items_saved?: number | null
          notes?: string | null
          outliers_count?: number | null
          payload?: Json | null
          quality_score?: number | null
          queued_at?: string
          result?: Json | null
          retailer_id?: string | null
          started_at?: string
          status?: string
          type?: string
          unknown_brands_count?: number | null
        }
        Update: {
          created_at?: string
          error?: Json | null
          error_rate?: number | null
          finished_at?: string | null
          id?: string
          items_found?: number | null
          items_saved?: number | null
          notes?: string | null
          outliers_count?: number | null
          payload?: Json | null
          quality_score?: number | null
          queued_at?: string
          result?: Json | null
          retailer_id?: string | null
          started_at?: string
          status?: string
          type?: string
          unknown_brands_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "runs_retailer_id_fkey"
            columns: ["retailer_id"]
            isOneToOne: false
            referencedRelation: "retailers"
            referencedColumns: ["id"]
          },
        ]
      }
      tap_water_aggregates: {
        Row: {
          ac_communes: number | null
          ac_population: number | null
          ac_price_avg: number | null
          aep_communes: number | null
          aep_population: number | null
          aep_price_avg: number | null
          code: string
          communes_count: number | null
          label: string | null
          level: string
          source: string
          source_url: string | null
          total_communes: number | null
          total_population: number | null
          total_price_avg: number | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          ac_communes?: number | null
          ac_population?: number | null
          ac_price_avg?: number | null
          aep_communes?: number | null
          aep_population?: number | null
          aep_price_avg?: number | null
          code: string
          communes_count?: number | null
          label?: string | null
          level: string
          source: string
          source_url?: string | null
          total_communes?: number | null
          total_population?: number | null
          total_price_avg?: number | null
          updated_at?: string
          year: number
        }
        Update: {
          ac_communes?: number | null
          ac_population?: number | null
          ac_price_avg?: number | null
          aep_communes?: number | null
          aep_population?: number | null
          aep_price_avg?: number | null
          code?: string
          communes_count?: number | null
          label?: string | null
          level?: string
          source?: string
          source_url?: string | null
          total_communes?: number | null
          total_population?: number | null
          total_price_avg?: number | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      tap_water_commune_services: {
        Row: {
          adhesion_type: string | null
          competence: string
          import_id: string
          insee_code: string
          missions: string[]
          price_anomaly: string | null
          price_raw: number | null
          price_ttc_m3: number | null
          sector: string | null
          service_id: number
          updated_at: string
          year: number
          zones: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          adhesion_type?: string | null
          competence: string
          import_id: string
          insee_code: string
          missions?: string[]
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          sector?: string | null
          service_id: number
          updated_at?: string
          year: number
          zones?: NonNullable<Json>
        }
        Update: {
          adhesion_type?: string | null
          competence?: string
          import_id?: string
          insee_code?: string
          missions?: string[]
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          sector?: string | null
          service_id?: number
          updated_at?: string
          year?: number
          zones?: NonNullable<Json>
        }
        Relationships: []
      }
      tap_water_communes: {
        Row: {
          ac_missing_count: number
          ac_price_max: number | null
          ac_price_min: number | null
          ac_service_count: number
          aep_missing_count: number
          aep_price_max: number | null
          aep_price_min: number | null
          aep_service_count: number
          dept_code: string
          geo_matched: boolean
          has_price_anomaly: boolean
          import_id: string
          insee_code: string
          latitude: number | null
          longitude: number | null
          name: string
          name_search: string
          population: number | null
          postal_codes: string[]
          region_code: string | null
          total_price_ttc_m3: number | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          ac_missing_count?: number
          ac_price_max?: number | null
          ac_price_min?: number | null
          ac_service_count?: number
          aep_missing_count?: number
          aep_price_max?: number | null
          aep_price_min?: number | null
          aep_service_count?: number
          dept_code: string
          geo_matched?: boolean
          has_price_anomaly?: boolean
          import_id: string
          insee_code: string
          latitude?: number | null
          longitude?: number | null
          name: string
          name_search: string
          population?: number | null
          postal_codes?: string[]
          region_code?: string | null
          total_price_ttc_m3?: number | null
          updated_at?: string
          year: number
        }
        Update: {
          ac_missing_count?: number
          ac_price_max?: number | null
          ac_price_min?: number | null
          ac_service_count?: number
          aep_missing_count?: number
          aep_price_max?: number | null
          aep_price_min?: number | null
          aep_service_count?: number
          dept_code?: string
          geo_matched?: boolean
          has_price_anomaly?: boolean
          import_id?: string
          insee_code?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          name_search?: string
          population?: number | null
          postal_codes?: string[]
          region_code?: string | null
          total_price_ttc_m3?: number | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      tap_water_imports: {
        Row: {
          created_at: string
          dataset_date: string | null
          details: Json | null
          id: string
          import_id: string
          rows_count: number | null
          source_file: string
          status: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dataset_date?: string | null
          details?: Json | null
          id?: string
          import_id: string
          rows_count?: number | null
          source_file: string
          status?: string
          year: number
        }
        Update: {
          created_at?: string
          dataset_date?: string | null
          details?: Json | null
          id?: string
          import_id?: string
          rows_count?: number | null
          source_file?: string
          status?: string
          year?: number
        }
        Relationships: []
      }
      tap_water_services: {
        Row: {
          bill_120_collectivity_ht: number | null
          bill_120_operator_ht: number | null
          bill_120_taxes: number | null
          collectivity_id: number | null
          collectivity_name: string | null
          collectivity_type: string | null
          competence: string
          data_status: string | null
          dept_code: string | null
          fixed_part_collectivity_ht: number | null
          fixed_part_operator_ht: number | null
          import_id: string
          management_end: string | null
          management_mode: string | null
          management_start: string | null
          operator_name: string | null
          operator_status: string | null
          population: number | null
          price_anomaly: string | null
          price_raw: number | null
          price_ttc_m3: number | null
          service_id: number
          service_name: string | null
          updated_at: string
          vat_rate: number | null
          year: number
        }
        ComputedFields: never
        Insert: {
          bill_120_collectivity_ht?: number | null
          bill_120_operator_ht?: number | null
          bill_120_taxes?: number | null
          collectivity_id?: number | null
          collectivity_name?: string | null
          collectivity_type?: string | null
          competence: string
          data_status?: string | null
          dept_code?: string | null
          fixed_part_collectivity_ht?: number | null
          fixed_part_operator_ht?: number | null
          import_id: string
          management_end?: string | null
          management_mode?: string | null
          management_start?: string | null
          operator_name?: string | null
          operator_status?: string | null
          population?: number | null
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          service_id: number
          service_name?: string | null
          updated_at?: string
          vat_rate?: number | null
          year: number
        }
        Update: {
          bill_120_collectivity_ht?: number | null
          bill_120_operator_ht?: number | null
          bill_120_taxes?: number | null
          collectivity_id?: number | null
          collectivity_name?: string | null
          collectivity_type?: string | null
          competence?: string
          data_status?: string | null
          dept_code?: string | null
          fixed_part_collectivity_ht?: number | null
          fixed_part_operator_ht?: number | null
          import_id?: string
          management_end?: string | null
          management_mode?: string | null
          management_start?: string | null
          operator_name?: string | null
          operator_status?: string | null
          population?: number | null
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          service_id?: number
          service_name?: string | null
          updated_at?: string
          vat_rate?: number | null
          year?: number
        }
        Relationships: []
      }
      tap_water_staging_commune_services: {
        Row: {
          adhesion_type: string | null
          competence: string
          import_id: string
          insee_code: string
          missions: string[]
          price_anomaly: string | null
          price_raw: number | null
          price_ttc_m3: number | null
          sector: string | null
          service_id: number
          updated_at: string
          year: number
          zones: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          adhesion_type?: string | null
          competence: string
          import_id: string
          insee_code: string
          missions?: string[]
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          sector?: string | null
          service_id: number
          updated_at?: string
          year: number
          zones?: NonNullable<Json>
        }
        Update: {
          adhesion_type?: string | null
          competence?: string
          import_id?: string
          insee_code?: string
          missions?: string[]
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          sector?: string | null
          service_id?: number
          updated_at?: string
          year?: number
          zones?: NonNullable<Json>
        }
        Relationships: []
      }
      tap_water_staging_communes: {
        Row: {
          ac_missing_count: number
          ac_price_max: number | null
          ac_price_min: number | null
          ac_service_count: number
          aep_missing_count: number
          aep_price_max: number | null
          aep_price_min: number | null
          aep_service_count: number
          dept_code: string
          geo_matched: boolean
          has_price_anomaly: boolean
          import_id: string
          insee_code: string
          latitude: number | null
          longitude: number | null
          name: string
          name_search: string
          population: number | null
          postal_codes: string[]
          region_code: string | null
          total_price_ttc_m3: number | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          ac_missing_count?: number
          ac_price_max?: number | null
          ac_price_min?: number | null
          ac_service_count?: number
          aep_missing_count?: number
          aep_price_max?: number | null
          aep_price_min?: number | null
          aep_service_count?: number
          dept_code: string
          geo_matched?: boolean
          has_price_anomaly?: boolean
          import_id: string
          insee_code: string
          latitude?: number | null
          longitude?: number | null
          name: string
          name_search: string
          population?: number | null
          postal_codes?: string[]
          region_code?: string | null
          total_price_ttc_m3?: number | null
          updated_at?: string
          year: number
        }
        Update: {
          ac_missing_count?: number
          ac_price_max?: number | null
          ac_price_min?: number | null
          ac_service_count?: number
          aep_missing_count?: number
          aep_price_max?: number | null
          aep_price_min?: number | null
          aep_service_count?: number
          dept_code?: string
          geo_matched?: boolean
          has_price_anomaly?: boolean
          import_id?: string
          insee_code?: string
          latitude?: number | null
          longitude?: number | null
          name?: string
          name_search?: string
          population?: number | null
          postal_codes?: string[]
          region_code?: string | null
          total_price_ttc_m3?: number | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      tap_water_staging_services: {
        Row: {
          bill_120_collectivity_ht: number | null
          bill_120_operator_ht: number | null
          bill_120_taxes: number | null
          collectivity_id: number | null
          collectivity_name: string | null
          collectivity_type: string | null
          competence: string
          data_status: string | null
          dept_code: string | null
          fixed_part_collectivity_ht: number | null
          fixed_part_operator_ht: number | null
          import_id: string
          management_end: string | null
          management_mode: string | null
          management_start: string | null
          operator_name: string | null
          operator_status: string | null
          population: number | null
          price_anomaly: string | null
          price_raw: number | null
          price_ttc_m3: number | null
          service_id: number
          service_name: string | null
          updated_at: string
          vat_rate: number | null
          year: number
        }
        ComputedFields: never
        Insert: {
          bill_120_collectivity_ht?: number | null
          bill_120_operator_ht?: number | null
          bill_120_taxes?: number | null
          collectivity_id?: number | null
          collectivity_name?: string | null
          collectivity_type?: string | null
          competence: string
          data_status?: string | null
          dept_code?: string | null
          fixed_part_collectivity_ht?: number | null
          fixed_part_operator_ht?: number | null
          import_id: string
          management_end?: string | null
          management_mode?: string | null
          management_start?: string | null
          operator_name?: string | null
          operator_status?: string | null
          population?: number | null
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          service_id: number
          service_name?: string | null
          updated_at?: string
          vat_rate?: number | null
          year: number
        }
        Update: {
          bill_120_collectivity_ht?: number | null
          bill_120_operator_ht?: number | null
          bill_120_taxes?: number | null
          collectivity_id?: number | null
          collectivity_name?: string | null
          collectivity_type?: string | null
          competence?: string
          data_status?: string | null
          dept_code?: string | null
          fixed_part_collectivity_ht?: number | null
          fixed_part_operator_ht?: number | null
          import_id?: string
          management_end?: string | null
          management_mode?: string | null
          management_start?: string | null
          operator_name?: string | null
          operator_status?: string | null
          population?: number | null
          price_anomaly?: string | null
          price_raw?: number | null
          price_ttc_m3?: number | null
          service_id?: number
          service_name?: string | null
          updated_at?: string
          vat_rate?: number | null
          year?: number
        }
        Relationships: []
      }
      taste_partner_submissions: {
        Row: {
          company_name: string
          contact_name: string
          created_at: string
          email: string
          id: string
          message: string
          product_category: string | null
          status: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          company_name: string
          contact_name: string
          created_at?: string
          email: string
          id?: string
          message: string
          product_category?: string | null
          status?: string
          website?: string | null
        }
        Update: {
          company_name?: string
          contact_name?: string
          created_at?: string
          email?: string
          id?: string
          message?: string
          product_category?: string | null
          status?: string
          website?: string | null
        }
        Relationships: []
      }
      taste_reports_submissions: {
        Row: {
          created_at: string
          email: string | null
          id: string
          location_label: string | null
          moderated_at: string | null
          moderated_by: string | null
          moderator_note: string | null
          quote: string
          region: string | null
          status: string
          tag: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          location_label?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderator_note?: string | null
          quote: string
          region?: string | null
          status?: string
          tag: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          location_label?: string | null
          moderated_at?: string | null
          moderated_by?: string | null
          moderator_note?: string | null
          quote?: string
          region?: string | null
          status?: string
          tag?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      water_points: {
        Row: {
          accessibilite: string | null
          created_at: string
          derniere_verification_at: string | null
          description: string | null
          id: string
          latitude: number
          longitude: number
          photo_url: string | null
          soumis_par: string | null
          source_donnee: Database["public"]["Enums"]["water_point_source_donnee"]
          source_ref: string | null
          statut_moderation: Database["public"]["Enums"]["water_point_moderation"]
          statut_potabilite: Database["public"]["Enums"]["water_point_potabilite"]
          type: Database["public"]["Enums"]["water_point_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accessibilite?: string | null
          created_at?: string
          derniere_verification_at?: string | null
          description?: string | null
          id?: string
          latitude: number
          longitude: number
          photo_url?: string | null
          soumis_par?: string | null
          source_donnee?: Database["public"]["Enums"]["water_point_source_donnee"]
          source_ref?: string | null
          statut_moderation?: Database["public"]["Enums"]["water_point_moderation"]
          statut_potabilite?: Database["public"]["Enums"]["water_point_potabilite"]
          type: Database["public"]["Enums"]["water_point_type"]
          updated_at?: string
        }
        Update: {
          accessibilite?: string | null
          created_at?: string
          derniere_verification_at?: string | null
          description?: string | null
          id?: string
          latitude?: number
          longitude?: number
          photo_url?: string | null
          soumis_par?: string | null
          source_donnee?: Database["public"]["Enums"]["water_point_source_donnee"]
          source_ref?: string | null
          statut_moderation?: Database["public"]["Enums"]["water_point_moderation"]
          statut_potabilite?: Database["public"]["Enums"]["water_point_potabilite"]
          type?: Database["public"]["Enums"]["water_point_type"]
          updated_at?: string
        }
        Relationships: []
      }
      water_points_reports: {
        Row: {
          commentaire: string | null
          created_at: string
          id: string
          statut_moderation: Database["public"]["Enums"]["water_point_moderation"]
          type_signalement: Database["public"]["Enums"]["water_point_report_type"]
          water_point_id: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          id?: string
          statut_moderation?: Database["public"]["Enums"]["water_point_moderation"]
          type_signalement: Database["public"]["Enums"]["water_point_report_type"]
          water_point_id: string
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          id?: string
          statut_moderation?: Database["public"]["Enums"]["water_point_moderation"]
          type_signalement?: Database["public"]["Enums"]["water_point_report_type"]
          water_point_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "water_points_reports_water_point_id_fkey"
            columns: ["water_point_id"]
            isOneToOne: false
            referencedRelation: "water_points"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      prices_history_last: {
        Row: {
          availability: string | null
          brand: string | null
          created_at: string | null
          id: string | null
          image_url: string | null
          is_promo: boolean | null
          pack_count: number | null
          price_per_l_eur: number | null
          price_total_eur: number | null
          product_name: string | null
          promo_label: string | null
          retailer_id: string | null
          run_id: string | null
          scraped_at: string | null
          sku: string | null
          total_volume_l: number | null
          unique_hash: string | null
          unit_volume_l: number | null
          url: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      cleanup_old_rate_limits: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      distinct_price_brands: {
        Args: Record<PropertyKey, never>
        Returns: {
          brand: string
        }[]
      }
      has_admin_role: { Args: { check_user_id: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      refresh_prices_view: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      tap_water_commit_import: {
        Args: {
          p_details?: Json
          p_dry_run?: boolean
          p_files?: Json
          p_import_id: string
          p_year: number
        }
        Returns: Json
      }
      tap_water_nearby_communes: {
        Args: { p_insee: string; p_limit?: number; p_year: number }
        Returns: {
          ac_price_max: number
          ac_price_min: number
          aep_price_max: number
          aep_price_min: number
          dept_code: string
          distance_km: number
          has_price_anomaly: boolean
          insee_code: string
          name: string
          population: number
          total_price_ttc_m3: number
        }[]
      }
      tap_water_recompute: { Args: { p_year: number }; Returns: Json }
      tap_water_search_communes: {
        Args: { p_limit?: number; p_query: string; p_year: number }
        Returns: {
          ac_missing_count: number
          ac_price_max: number | null
          ac_price_min: number | null
          ac_service_count: number
          aep_missing_count: number
          aep_price_max: number | null
          aep_price_min: number | null
          aep_service_count: number
          dept_code: string
          geo_matched: boolean
          has_price_anomaly: boolean
          import_id: string
          insee_code: string
          latitude: number | null
          longitude: number | null
          name: string
          name_search: string
          population: number | null
          postal_codes: string[]
          region_code: string | null
          total_price_ttc_m3: number | null
          updated_at: string
          year: number
        }[]
        SetofOptions: {
          from: "*"
          to: "tap_water_communes"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      water_points_grid: {
        Args: {
          cell: number
          max_lat: number
          max_lon: number
          min_lat: number
          min_lon: number
          p_types: string[]
        }
        Returns: {
          cell_lat: number
          cell_lon: number
          n: number
          type: string
        }[]
      }
      water_points_in_bbox: {
        Args: {
          max_lat: number
          max_lon: number
          min_lat: number
          min_lon: number
          p_limit?: number
          p_types: string[]
        }
        Returns: {
          accessibilite: string | null
          created_at: string
          derniere_verification_at: string | null
          description: string | null
          id: string
          latitude: number
          longitude: number
          photo_url: string | null
          soumis_par: string | null
          source_donnee: Database["public"]["Enums"]["water_point_source_donnee"]
          source_ref: string | null
          statut_moderation: Database["public"]["Enums"]["water_point_moderation"]
          statut_potabilite: Database["public"]["Enums"]["water_point_potabilite"]
          type: Database["public"]["Enums"]["water_point_type"]
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "water_points"
          isOneToOne: false
          isSetofReturn: true
        }
      }
    }
    Enums: {
      app_role: "admin" | "user"
      water_point_moderation: "en_attente" | "valide" | "rejete"
      water_point_potabilite:
        | "non_verifie"
        | "declare_potable"
        | "declare_non_potable"
      water_point_report_type:
        | "hors_service"
        | "information_incorrecte"
        | "autre"
      water_point_source_donnee: "citoyen" | "import_osm" | "officiel"
      water_point_type:
        | "fontaine_publique"
        | "source"
        | "point_recharge"
        | "autre"
        | "robinet"
        | "point_eau_campingcar"
        | "puits"
        | "fontaine_decorative"
        | "lac"
        | "etang"
        | "reservoir"
        | "autre_plan_eau"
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
    Enums: {
      app_role: ["admin", "user"],
      water_point_moderation: ["en_attente", "valide", "rejete"],
      water_point_potabilite: [
        "non_verifie",
        "declare_potable",
        "declare_non_potable",
      ],
      water_point_report_type: [
        "hors_service",
        "information_incorrecte",
        "autre",
      ],
      water_point_source_donnee: ["citoyen", "import_osm", "officiel"],
      water_point_type: [
        "fontaine_publique",
        "source",
        "point_recharge",
        "autre",
        "robinet",
        "point_eau_campingcar",
        "puits",
        "fontaine_decorative",
        "lac",
        "etang",
        "reservoir",
        "autre_plan_eau",
      ],
    },
  },
} as const
