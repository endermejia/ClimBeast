export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '13.0.5';
  };
  public: {
    Tables: {
      area_admin_requests: {
        Row: {
          area_id: number;
          created_at: string;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          area_id: number;
          created_at?: string;
          id?: number;
          user_id: string;
        };
        Update: {
          area_id?: number;
          created_at?: string;
          id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'area_admin_requests_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'area_admin_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      area_admins: {
        Row: {
          area_id: number;
          created_at: string | null;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          area_id: number;
          created_at?: string | null;
          id?: number;
          user_id: string;
        };
        Update: {
          area_id?: number;
          created_at?: string | null;
          id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'area_admins_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
        ];
      };
      area_donations: {
        Row: {
          anonymous: boolean;
          area_id: number;
          created_at: string;
          donor_message: string | null;
          gross_amount: number;
          id: number;
          net_amount: number;
          stripe_fee: number;
          stripe_session_id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          anonymous?: boolean;
          area_id: number;
          created_at?: string;
          donor_message?: string | null;
          gross_amount: number;
          id?: never;
          net_amount: number;
          stripe_fee?: number;
          stripe_session_id: string;
          user_id?: string | null;
        };
        Update: {
          anonymous?: boolean;
          area_id?: number;
          created_at?: string;
          donor_message?: string | null;
          gross_amount?: number;
          id?: never;
          net_amount?: number;
          stripe_fee?: number;
          stripe_session_id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'area_donations_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'area_donations_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      area_likes: {
        Row: {
          area_id: number;
          created_at: string;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          area_id: number;
          created_at?: string;
          id?: number;
          user_id: string;
        };
        Update: {
          area_id?: number;
          created_at?: string;
          id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'area_likes_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
        ];
      };
      area_material_request_items: {
        Row: {
          created_at: string;
          id: number;
          material_id: number;
          quantity: number;
          request_id: number;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          material_id: number;
          quantity: number;
          request_id: number;
          unit_price: number;
        };
        Update: {
          created_at?: string;
          id?: never;
          material_id?: number;
          quantity?: number;
          request_id?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'area_material_request_items_material_id_fkey';
            columns: ['material_id'];
            isOneToOne: false;
            referencedRelation: 'material_catalog';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'area_material_request_items_request_id_fkey';
            columns: ['request_id'];
            isOneToOne: false;
            referencedRelation: 'area_material_requests';
            referencedColumns: ['id'];
          },
        ];
      };
      area_material_requests: {
        Row: {
          area_id: number;
          created_at: string;
          id: number;
          notes: string | null;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: Database['public']['Enums']['material_request_status'];
          total_amount: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          area_id: number;
          created_at?: string;
          id?: never;
          notes?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database['public']['Enums']['material_request_status'];
          total_amount: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          area_id?: number;
          created_at?: string;
          id?: never;
          notes?: string | null;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: Database['public']['Enums']['material_request_status'];
          total_amount?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'area_material_requests_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'area_material_requests_reviewed_by_fkey';
            columns: ['reviewed_by'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'area_material_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      area_purchases: {
        Row: {
          amount: number;
          area_id: number;
          created_at: string | null;
          gross_amount: number;
          id: string;
          net_amount: number;
          stripe_fee: number;
          stripe_session_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          area_id: number;
          created_at?: string | null;
          gross_amount?: number;
          id?: string;
          net_amount?: number;
          stripe_fee?: number;
          stripe_session_id: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          area_id?: number;
          created_at?: string | null;
          gross_amount?: number;
          id?: string;
          net_amount?: number;
          stripe_fee?: number;
          stripe_session_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'area_purchases_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
        ];
      };
      areas: {
        Row: {
          created_at: string;
          eight_anu_crag_slugs: string[] | null;
          id: number;
          is_public: boolean | null;
          name: string;
          price: number | null;
          slug: string;
          user_creator_id: string | null;
          warning_en: string | null;
          warning_es: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          eight_anu_crag_slugs?: string[] | null;
          id?: number;
          is_public?: boolean | null;
          name: string;
          price?: number | null;
          slug: string;
          user_creator_id?: string | null;
          warning_en?: string | null;
          warning_es?: string | null;
        };
        Update: {
          created_at?: string;
          eight_anu_crag_slugs?: string[] | null;
          id?: number;
          is_public?: boolean | null;
          name?: string;
          price?: number | null;
          slug?: string;
          user_creator_id?: string | null;
          warning_en?: string | null;
          warning_es?: string | null;
        };
        Relationships: [];
      };
      cart_items: {
        Row: {
          created_at: string | null;
          id: string;
          item_id: string;
          item_type: string;
          quantity: number | null;
          selected_color: string | null;
          selected_size: string | null;
          updated_at: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          item_id: string;
          item_type: string;
          quantity?: number | null;
          selected_color?: string | null;
          selected_size?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          item_id?: string;
          item_type?: string;
          quantity?: number | null;
          selected_color?: string | null;
          selected_size?: string | null;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          created_at: string | null;
          id: string;
          read_at: string | null;
          room_id: string | null;
          sender_id: string | null;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          read_at?: string | null;
          room_id?: string | null;
          sender_id?: string | null;
          text: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          read_at?: string | null;
          room_id?: string | null;
          sender_id?: string | null;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_messages_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'chat_rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_sender_id_fkey';
            columns: ['sender_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_participants: {
        Row: {
          room_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          room_id: string;
          user_id: string;
        };
        Update: {
          room_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_participants_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'chat_rooms';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_participants_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      chat_rooms: {
        Row: {
          created_at: string | null;
          id: string;
          last_message_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          last_message_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          last_message_at?: string | null;
        };
        Relationships: [];
      };
      crag_likes: {
        Row: {
          crag_id: number;
          created_at: string;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          crag_id: number;
          created_at?: string;
          id?: number;
          user_id: string;
        };
        Update: {
          crag_id?: number;
          created_at?: string;
          id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'crag_likes_crag_id_fkey';
            columns: ['crag_id'];
            isOneToOne: false;
            referencedRelation: 'crags';
            referencedColumns: ['id'];
          },
        ];
      };
      crag_parkings: {
        Row: {
          crag_id: number;
          created_at: string;
          id: number;
          parking_id: number;
        };
        ComputedFields: never;
        Insert: {
          crag_id: number;
          created_at?: string;
          id?: number;
          parking_id: number;
        };
        Update: {
          crag_id?: number;
          created_at?: string;
          id?: number;
          parking_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'crag_parkings_crag_id_fkey';
            columns: ['crag_id'];
            isOneToOne: false;
            referencedRelation: 'crags';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'crag_parkings_parking_id_fkey';
            columns: ['parking_id'];
            isOneToOne: false;
            referencedRelation: 'parkings';
            referencedColumns: ['id'];
          },
        ];
      };
      crags: {
        Row: {
          approach: number | null;
          area_id: number;
          created_at: string;
          description_en: string | null;
          description_es: string | null;
          eight_anu_sector_slugs: string[] | null;
          id: number;
          latitude: number | null;
          longitude: number | null;
          name: string;
          slug: string;
          user_creator_id: string | null;
          warning_en: string | null;
          warning_es: string | null;
        };
        ComputedFields: never;
        Insert: {
          approach?: number | null;
          area_id: number;
          created_at?: string;
          description_en?: string | null;
          description_es?: string | null;
          eight_anu_sector_slugs?: string[] | null;
          id?: number;
          latitude?: number | null;
          longitude?: number | null;
          name: string;
          slug: string;
          user_creator_id?: string | null;
          warning_en?: string | null;
          warning_es?: string | null;
        };
        Update: {
          approach?: number | null;
          area_id?: number;
          created_at?: string;
          description_en?: string | null;
          description_es?: string | null;
          eight_anu_sector_slugs?: string[] | null;
          id?: number;
          latitude?: number | null;
          longitude?: number | null;
          name?: string;
          slug?: string;
          user_creator_id?: string | null;
          warning_en?: string | null;
          warning_es?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'crags_area_id_fkey';
            columns: ['area_id'];
            isOneToOne: false;
            referencedRelation: 'areas';
            referencedColumns: ['id'];
          },
        ];
      };
      equipper_requests: {
        Row: {
          created_at: string;
          equipper_id: number;
          id: number;
          status: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          equipper_id: number;
          id?: never;
          status?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          equipper_id?: number;
          id?: never;
          status?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'equipper_requests_equipper_id_fkey';
            columns: ['equipper_id'];
            isOneToOne: false;
            referencedRelation: 'equippers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'equipper_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      equippers: {
        Row: {
          created_at: string;
          description: string | null;
          id: number;
          name: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: number;
          name: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: number;
          name?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'equippers_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      error_logs: {
        Row: {
          code: string | null;
          context: string | null;
          created_at: string;
          id: string;
          message: string;
          severity: string;
          stack: string | null;
          url: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          code?: string | null;
          context?: string | null;
          created_at?: string;
          id?: string;
          message: string;
          severity?: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
        };
        Update: {
          code?: string | null;
          context?: string | null;
          created_at?: string;
          id?: string;
          message?: string;
          severity?: string;
          stack?: string | null;
          url?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      follow_requests: {
        Row: {
          created_at: string;
          followed_id: string;
          follower_id: string;
          id: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          followed_id: string;
          follower_id: string;
          id?: number;
          status?: string;
        };
        Update: {
          created_at?: string;
          followed_id?: string;
          follower_id?: string;
          id?: number;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'follow_requests_followed_id_fkey';
            columns: ['followed_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'follow_requests_follower_id_fkey';
            columns: ['follower_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_ascent_comment_likes: {
        Row: {
          comment_id: string;
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment_id: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_ascent_comment_likes_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_ascent_comments';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_ascent_comments: {
        Row: {
          ascent_id: string | null;
          comment: string;
          created_at: string;
          id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          ascent_id?: string | null;
          comment: string;
          created_at?: string;
          id?: string;
          user_id?: string | null;
        };
        Update: {
          ascent_id?: string | null;
          comment?: string;
          created_at?: string;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_ascent_comments_ascent_id_fkey';
            columns: ['ascent_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_ascents';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_ascent_likes: {
        Row: {
          ascent_id: string;
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          ascent_id: string;
          created_at?: string;
          user_id: string;
        };
        Update: {
          ascent_id?: string;
          created_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_ascent_likes_ascent_id_fkey';
            columns: ['ascent_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_ascents';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_ascents: {
        Row: {
          attempts: number | null;
          created_at: string;
          date: string;
          grade: number | null;
          id: string;
          notes: string | null;
          photo_height: number | null;
          photo_lqip: string | null;
          photo_path: string | null;
          photo_width: number | null;
          private_ascent: boolean | null;
          rate: number | null;
          recommended: boolean | null;
          route_id: string | null;
          type: string;
          user_id: string | null;
          video_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number | null;
          created_at?: string;
          date?: string;
          grade?: number | null;
          id?: string;
          notes?: string | null;
          photo_height?: number | null;
          photo_lqip?: string | null;
          photo_path?: string | null;
          photo_width?: number | null;
          private_ascent?: boolean | null;
          rate?: number | null;
          recommended?: boolean | null;
          route_id?: string | null;
          type: string;
          user_id?: string | null;
          video_url?: string | null;
        };
        Update: {
          attempts?: number | null;
          created_at?: string;
          date?: string;
          grade?: number | null;
          id?: string;
          notes?: string | null;
          photo_height?: number | null;
          photo_lqip?: string | null;
          photo_path?: string | null;
          photo_width?: number | null;
          private_ascent?: boolean | null;
          rate?: number | null;
          recommended?: boolean | null;
          route_id?: string | null;
          type?: string;
          user_id?: string | null;
          video_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'fk_indoor_ascents_user_profiles';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_ascents_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_routes';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_center_admin_requests: {
        Row: {
          center_id: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          center_id: string;
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          center_id?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_center_admin_requests_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_center_admin_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_center_admins: {
        Row: {
          center_id: string | null;
          created_at: string;
          id: string;
          role: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          center_id?: string | null;
          created_at?: string;
          id?: string;
          role?: string | null;
          user_id?: string | null;
        };
        Update: {
          center_id?: string | null;
          created_at?: string;
          id?: string;
          role?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_center_admins_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_center_likes: {
        Row: {
          center_id: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          center_id: string;
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          center_id?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_center_likes_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_center_routesetter_requests: {
        Row: {
          center_id: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          center_id: string;
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          center_id?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_center_routesetter_requests_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_center_routesetter_requests_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_center_routesetters: {
        Row: {
          center_id: string | null;
          created_at: string;
          id: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          center_id?: string | null;
          created_at?: string;
          id?: string;
          user_id?: string | null;
        };
        Update: {
          center_id?: string | null;
          created_at?: string;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_center_routesetters_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_centers: {
        Row: {
          avatar_url: string | null;
          city: string | null;
          contact_info: Json | null;
          country: string | null;
          created_at: string;
          description: string | null;
          gallery_urls: string[] | null;
          id: string;
          latitude: number | null;
          location: unknown;
          longitude: number | null;
          name: string;
          permissions: NonNullable<Json>;
          schedule: Json | null;
          slug: string;
          warning: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          city?: string | null;
          contact_info?: Json | null;
          country?: string | null;
          created_at?: string;
          description?: string | null;
          gallery_urls?: string[] | null;
          id?: string;
          latitude?: number | null;
          location?: unknown;
          longitude?: number | null;
          name: string;
          permissions?: NonNullable<Json>;
          schedule?: Json | null;
          slug: string;
          warning?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          city?: string | null;
          contact_info?: Json | null;
          country?: string | null;
          created_at?: string;
          description?: string | null;
          gallery_urls?: string[] | null;
          id?: string;
          latitude?: number | null;
          location?: unknown;
          longitude?: number | null;
          name?: string;
          permissions?: NonNullable<Json>;
          schedule?: Json | null;
          slug?: string;
          warning?: string | null;
        };
        Relationships: [];
      };
      indoor_inventory: {
        Row: {
          center_id: string;
          created_at: string | null;
          id: string;
          item_name: string;
          price: number;
          stock_quantity: number;
        };
        ComputedFields: never;
        Insert: {
          center_id: string;
          created_at?: string | null;
          id?: string;
          item_name: string;
          price?: number;
          stock_quantity?: number;
        };
        Update: {
          center_id?: string;
          created_at?: string | null;
          id?: string;
          item_name?: string;
          price?: number;
          stock_quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_inventory_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_route_equippers: {
        Row: {
          created_at: string;
          equipper_id: number;
          id: number;
          route_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          equipper_id: number;
          id?: number;
          route_id: string;
        };
        Update: {
          created_at?: string;
          equipper_id?: number;
          id?: number;
          route_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_route_equippers_equipper_id_fkey';
            columns: ['equipper_id'];
            isOneToOne: false;
            referencedRelation: 'equippers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_route_equippers_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_routes';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_routes: {
        Row: {
          center_id: string | null;
          climbing_kind: Database['public']['Enums']['climbing_kind'] | null;
          color: string | null;
          created_at: string;
          grade: number | null;
          id: string;
          legacy: boolean | null;
          name: string;
          slug: string;
          topo_id: string | null;
          user_creator_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          center_id?: string | null;
          climbing_kind?: Database['public']['Enums']['climbing_kind'] | null;
          color?: string | null;
          created_at?: string;
          grade?: number | null;
          id?: string;
          legacy?: boolean | null;
          name: string;
          slug: string;
          topo_id?: string | null;
          user_creator_id?: string | null;
        };
        Update: {
          center_id?: string | null;
          climbing_kind?: Database['public']['Enums']['climbing_kind'] | null;
          color?: string | null;
          created_at?: string;
          grade?: number | null;
          id?: string;
          legacy?: boolean | null;
          name?: string;
          slug?: string;
          topo_id?: string | null;
          user_creator_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_routes_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_routes_topo_id_fkey';
            columns: ['topo_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_topos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_routes_user_creator_id_fkey';
            columns: ['user_creator_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_sales: {
        Row: {
          amount: number;
          category: string;
          center_id: string;
          created_at: string | null;
          id: string;
          item_name: string;
          payment_method: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          category: string;
          center_id: string;
          created_at?: string | null;
          id?: string;
          item_name: string;
          payment_method: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          category?: string;
          center_id?: string;
          created_at?: string | null;
          id?: string;
          item_name?: string;
          payment_method?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_sales_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_topo_photos: {
        Row: {
          created_at: string;
          id: string;
          image_url: string;
          topo_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          image_url: string;
          topo_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          image_url?: string;
          topo_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_topo_photos_topo_id_fkey';
            columns: ['topo_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_topos';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_topo_routes: {
        Row: {
          number: number | null;
          path: Json | null;
          route_id: string;
          topo_id: string;
          user_creator_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          number?: number | null;
          path?: Json | null;
          route_id: string;
          topo_id: string;
          user_creator_id?: string | null;
        };
        Update: {
          number?: number | null;
          path?: Json | null;
          route_id?: string;
          topo_id?: string;
          user_creator_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_topo_routes_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_routes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_topo_routes_topo_id_fkey';
            columns: ['topo_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_topos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_topo_routes_user_creator_id_fkey';
            columns: ['user_creator_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_topos: {
        Row: {
          center_id: string | null;
          climbing_kind: Database['public']['Enums']['climbing_kind'] | null;
          created_at: string;
          end_date: string | null;
          id: string;
          image_url: string;
          legacy: boolean | null;
          name: string;
          start_date: string | null;
          user_creator_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          center_id?: string | null;
          climbing_kind?: Database['public']['Enums']['climbing_kind'] | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          image_url: string;
          legacy?: boolean | null;
          name: string;
          start_date?: string | null;
          user_creator_id?: string | null;
        };
        Update: {
          center_id?: string | null;
          climbing_kind?: Database['public']['Enums']['climbing_kind'] | null;
          created_at?: string;
          end_date?: string | null;
          id?: string;
          image_url?: string;
          legacy?: boolean | null;
          name?: string;
          start_date?: string | null;
          user_creator_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_topos_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'indoor_topos_user_creator_id_fkey';
            columns: ['user_creator_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_voucher_purchases: {
        Row: {
          created_at: string | null;
          expiration_date: string;
          id: string;
          purchase_date: string | null;
          remaining_sessions: number | null;
          status: string | null;
          user_id: string;
          voucher_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          expiration_date: string;
          id?: string;
          purchase_date?: string | null;
          remaining_sessions?: number | null;
          status?: string | null;
          user_id: string;
          voucher_id: string;
        };
        Update: {
          created_at?: string | null;
          expiration_date?: string;
          id?: string;
          purchase_date?: string | null;
          remaining_sessions?: number | null;
          status?: string | null;
          user_id?: string;
          voucher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_voucher_purchases_voucher_id_fkey';
            columns: ['voucher_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_vouchers';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_voucher_usage: {
        Row: {
          created_at: string | null;
          id: string;
          purchase_id: string;
          usage_date: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          purchase_id: string;
          usage_date?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          purchase_id?: string;
          usage_date?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_voucher_usage_purchase_id_fkey';
            columns: ['purchase_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_voucher_purchases';
            referencedColumns: ['id'];
          },
        ];
      };
      indoor_vouchers: {
        Row: {
          active: boolean | null;
          center_id: string;
          created_at: string | null;
          description: string | null;
          duration_days: number;
          id: string;
          kind: string | null;
          name: string;
          price: number;
          sessions_count: number | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          center_id: string;
          created_at?: string | null;
          description?: string | null;
          duration_days: number;
          id?: string;
          kind?: string | null;
          name: string;
          price?: number;
          sessions_count?: number | null;
        };
        Update: {
          active?: boolean | null;
          center_id?: string;
          created_at?: string | null;
          description?: string | null;
          duration_days?: number;
          id?: string;
          kind?: string | null;
          name?: string;
          price?: number;
          sessions_count?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'indoor_vouchers_center_id_fkey';
            columns: ['center_id'];
            isOneToOne: false;
            referencedRelation: 'indoor_centers';
            referencedColumns: ['id'];
          },
        ];
      };
      material_catalog: {
        Row: {
          active: boolean;
          created_at: string;
          description: string | null;
          id: number;
          image_url: string | null;
          name: string;
          price: number;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: never;
          image_url?: string | null;
          name: string;
          price: number;
          unit?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          description?: string | null;
          id?: never;
          image_url?: string | null;
          name?: string;
          price?: number;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      merchandise_items: {
        Row: {
          active: boolean | null;
          available_colors: string[] | null;
          available_sizes: string[] | null;
          category: string | null;
          created_at: string | null;
          description: string | null;
          id: string;
          image_urls: string[] | null;
          name: string;
          price: number;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean | null;
          available_colors?: string[] | null;
          available_sizes?: string[] | null;
          category?: string | null;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          image_urls?: string[] | null;
          name: string;
          price?: number;
        };
        Update: {
          active?: boolean | null;
          available_colors?: string[] | null;
          available_sizes?: string[] | null;
          category?: string | null;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          image_urls?: string[] | null;
          name?: string;
          price?: number;
        };
        Relationships: [];
      };
      merchandise_purchases: {
        Row: {
          amount: number;
          created_at: string | null;
          id: string;
          item_id: string | null;
          quantity: number;
          selected_color: string | null;
          selected_size: string | null;
          shipping_address: string | null;
          status: string | null;
          stripe_session_id: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string | null;
          id?: string;
          item_id?: string | null;
          quantity?: number;
          selected_color?: string | null;
          selected_size?: string | null;
          shipping_address?: string | null;
          status?: string | null;
          stripe_session_id?: string | null;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string | null;
          id?: string;
          item_id?: string | null;
          quantity?: number;
          selected_color?: string | null;
          selected_size?: string | null;
          shipping_address?: string | null;
          status?: string | null;
          stripe_session_id?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'merchandise_purchases_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'merchandise_items';
            referencedColumns: ['id'];
          },
        ];
      };
      merchandise_stock: {
        Row: {
          created_at: string | null;
          id: string;
          item_id: string;
          size: string;
          stock: number;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          item_id: string;
          size: string;
          stock?: number;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          item_id?: string;
          size?: string;
          stock?: number;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'merchandise_stock_item_id_fkey';
            columns: ['item_id'];
            isOneToOne: false;
            referencedRelation: 'merchandise_items';
            referencedColumns: ['id'];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          created_at: string | null;
          id: string;
          read_at: string | null;
          resource_id: string | null;
          type: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string | null;
          id?: string;
          read_at?: string | null;
          resource_id?: string | null;
          type: string;
          user_id?: string | null;
        };
        Update: {
          actor_id?: string | null;
          created_at?: string | null;
          id?: string;
          read_at?: string | null;
          resource_id?: string | null;
          type?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'notifications_actor_id_fkey';
            columns: ['actor_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notifications_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      order_items: {
        Row: {
          created_at: string | null;
          id: string;
          item_id: string;
          item_numeric_id: number | null;
          item_type: string;
          order_id: string | null;
          quantity: number | null;
          selected_color: string | null;
          selected_size: string | null;
          unit_price: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          item_id: string;
          item_numeric_id?: number | null;
          item_type: string;
          order_id?: string | null;
          quantity?: number | null;
          selected_color?: string | null;
          selected_size?: string | null;
          unit_price: number;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          item_id?: string;
          item_numeric_id?: number | null;
          item_type?: string;
          order_id?: string | null;
          quantity?: number | null;
          selected_color?: string | null;
          selected_size?: string | null;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'order_items_order_id_fkey';
            columns: ['order_id'];
            isOneToOne: false;
            referencedRelation: 'orders';
            referencedColumns: ['id'];
          },
        ];
      };
      orders: {
        Row: {
          created_at: string | null;
          currency: string | null;
          id: string;
          shipping_address: string | null;
          shipping_city: string | null;
          shipping_country: string | null;
          shipping_name: string | null;
          shipping_phone: string | null;
          shipping_zip: string | null;
          status: string | null;
          stripe_session_id: string | null;
          total_amount: number;
          updated_at: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          currency?: string | null;
          id?: string;
          shipping_address?: string | null;
          shipping_city?: string | null;
          shipping_country?: string | null;
          shipping_name?: string | null;
          shipping_phone?: string | null;
          shipping_zip?: string | null;
          status?: string | null;
          stripe_session_id?: string | null;
          total_amount: number;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string | null;
          currency?: string | null;
          id?: string;
          shipping_address?: string | null;
          shipping_city?: string | null;
          shipping_country?: string | null;
          shipping_name?: string | null;
          shipping_phone?: string | null;
          shipping_zip?: string | null;
          status?: string | null;
          stripe_session_id?: string | null;
          total_amount?: number;
          updated_at?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      parkings: {
        Row: {
          created_at: string;
          id: number;
          latitude: number;
          longitude: number;
          name: string;
          size: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          latitude: number;
          longitude: number;
          name: string;
          size: number;
        };
        Update: {
          created_at?: string;
          id?: number;
          latitude?: number;
          longitude?: number;
          name?: string;
          size?: number;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          created_at: string | null;
          id: string;
          subscription: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: string;
          subscription: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          id?: string;
          subscription?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [];
      };
      route_ascent_comment_likes: {
        Row: {
          comment_id: number;
          created_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment_id: number;
          created_at?: string | null;
          user_id: string;
        };
        Update: {
          comment_id?: number;
          created_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'route_ascent_comment_likes_comment_id_fkey';
            columns: ['comment_id'];
            isOneToOne: false;
            referencedRelation: 'route_ascent_comments';
            referencedColumns: ['id'];
          },
        ];
      };
      route_ascent_comments: {
        Row: {
          comment: string;
          created_at: string;
          id: number;
          route_ascent_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment: string;
          created_at?: string;
          id?: number;
          route_ascent_id: number;
          user_id: string;
        };
        Update: {
          comment?: string;
          created_at?: string;
          id?: number;
          route_ascent_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'route_ascent_comments_route_ascent_id_fkey';
            columns: ['route_ascent_id'];
            isOneToOne: false;
            referencedRelation: 'route_ascents';
            referencedColumns: ['id'];
          },
        ];
      };
      route_ascent_likes: {
        Row: {
          created_at: string;
          id: number;
          route_ascent_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          route_ascent_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          route_ascent_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'route_ascent_likes_route_ascent_id_fkey';
            columns: ['route_ascent_id'];
            isOneToOne: false;
            referencedRelation: 'route_ascents';
            referencedColumns: ['id'];
          },
        ];
      };
      route_ascents: {
        Row: {
          anchor_replaced_by_me: boolean | null;
          athletic: boolean | null;
          attempts: number | null;
          bad_anchor: boolean | null;
          bad_bolts: boolean | null;
          bad_clipping_position: boolean | null;
          bolted_by_me: boolean | null;
          chipped: boolean | null;
          comment: string | null;
          created_at: string | null;
          crimpy: boolean | null;
          cruxy: boolean | null;
          date: string | null;
          endurance: boolean | null;
          first_ascent: boolean | null;
          grade: number | null;
          hard: boolean | null;
          high_first_bolt: boolean | null;
          highball: boolean | null;
          id: number;
          lose_rock: boolean | null;
          no_score: boolean | null;
          overhang: boolean | null;
          photo_height: number | null;
          photo_lqip: string | null;
          photo_path: string | null;
          photo_width: number | null;
          private_ascent: boolean | null;
          rate: number | null;
          rebolted_by_me: boolean | null;
          recommended: boolean | null;
          roof: boolean | null;
          route_id: number;
          sit_start: boolean | null;
          slab: boolean | null;
          sloper: boolean | null;
          soft: boolean | null;
          technical: boolean | null;
          top_out: boolean | null;
          traditional: boolean | null;
          type: Database['public']['Enums']['ascent_type'] | null;
          user_id: string;
          vertical: boolean | null;
          video_url: string | null;
          with_kneepad: boolean | null;
        };
        ComputedFields: never;
        Insert: {
          anchor_replaced_by_me?: boolean | null;
          athletic?: boolean | null;
          attempts?: number | null;
          bad_anchor?: boolean | null;
          bad_bolts?: boolean | null;
          bad_clipping_position?: boolean | null;
          bolted_by_me?: boolean | null;
          chipped?: boolean | null;
          comment?: string | null;
          created_at?: string | null;
          crimpy?: boolean | null;
          cruxy?: boolean | null;
          date?: string | null;
          endurance?: boolean | null;
          first_ascent?: boolean | null;
          grade?: number | null;
          hard?: boolean | null;
          high_first_bolt?: boolean | null;
          highball?: boolean | null;
          id?: number;
          lose_rock?: boolean | null;
          no_score?: boolean | null;
          overhang?: boolean | null;
          photo_height?: number | null;
          photo_lqip?: string | null;
          photo_path?: string | null;
          photo_width?: number | null;
          private_ascent?: boolean | null;
          rate?: number | null;
          rebolted_by_me?: boolean | null;
          recommended?: boolean | null;
          roof?: boolean | null;
          route_id: number;
          sit_start?: boolean | null;
          slab?: boolean | null;
          sloper?: boolean | null;
          soft?: boolean | null;
          technical?: boolean | null;
          top_out?: boolean | null;
          traditional?: boolean | null;
          type?: Database['public']['Enums']['ascent_type'] | null;
          user_id: string;
          vertical?: boolean | null;
          video_url?: string | null;
          with_kneepad?: boolean | null;
        };
        Update: {
          anchor_replaced_by_me?: boolean | null;
          athletic?: boolean | null;
          attempts?: number | null;
          bad_anchor?: boolean | null;
          bad_bolts?: boolean | null;
          bad_clipping_position?: boolean | null;
          bolted_by_me?: boolean | null;
          chipped?: boolean | null;
          comment?: string | null;
          created_at?: string | null;
          crimpy?: boolean | null;
          cruxy?: boolean | null;
          date?: string | null;
          endurance?: boolean | null;
          first_ascent?: boolean | null;
          grade?: number | null;
          hard?: boolean | null;
          high_first_bolt?: boolean | null;
          highball?: boolean | null;
          id?: number;
          lose_rock?: boolean | null;
          no_score?: boolean | null;
          overhang?: boolean | null;
          photo_height?: number | null;
          photo_lqip?: string | null;
          photo_path?: string | null;
          photo_width?: number | null;
          private_ascent?: boolean | null;
          rate?: number | null;
          rebolted_by_me?: boolean | null;
          recommended?: boolean | null;
          roof?: boolean | null;
          route_id?: number;
          sit_start?: boolean | null;
          slab?: boolean | null;
          sloper?: boolean | null;
          soft?: boolean | null;
          technical?: boolean | null;
          top_out?: boolean | null;
          traditional?: boolean | null;
          type?: Database['public']['Enums']['ascent_type'] | null;
          user_id?: string;
          vertical?: boolean | null;
          video_url?: string | null;
          with_kneepad?: boolean | null;
        };
        Relationships: [
          {
            foreignKeyName: 'route_ascents_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      route_equippers: {
        Row: {
          created_at: string;
          equipper_id: number;
          id: number;
          route_id: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          equipper_id: number;
          id?: number;
          route_id: number;
        };
        Update: {
          created_at?: string;
          equipper_id?: number;
          id?: number;
          route_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'route_equippers_equipper_id_fkey';
            columns: ['equipper_id'];
            isOneToOne: false;
            referencedRelation: 'equippers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'route_equippers_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      route_likes: {
        Row: {
          created_at: string;
          id: number;
          route_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          route_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          route_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'route_likes_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      route_projects: {
        Row: {
          created_at: string | null;
          id: number;
          route_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          id?: number;
          route_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          id?: number;
          route_id?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'route_projects_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      routes: {
        Row: {
          climbing_kind: Database['public']['Enums']['climbing_kind'];
          crag_id: number;
          created_at: string;
          eight_anu_route_slugs: string[] | null;
          grade: number;
          height: number | null;
          id: number;
          name: string;
          slug: string;
          user_creator_id: string | null;
          search_text: string | null;
        };
        ComputedFields: 'search_text';
        Insert: {
          climbing_kind: Database['public']['Enums']['climbing_kind'];
          crag_id: number;
          created_at?: string;
          eight_anu_route_slugs?: string[] | null;
          grade: number;
          height?: number | null;
          id?: number;
          name: string;
          slug: string;
          user_creator_id?: string | null;
        };
        Update: {
          climbing_kind?: Database['public']['Enums']['climbing_kind'];
          crag_id?: number;
          created_at?: string;
          eight_anu_route_slugs?: string[] | null;
          grade?: number;
          height?: number | null;
          id?: number;
          name?: string;
          slug?: string;
          user_creator_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'routes_crag_id_fkey';
            columns: ['crag_id'];
            isOneToOne: false;
            referencedRelation: 'crags';
            referencedColumns: ['id'];
          },
        ];
      };
      spatial_ref_sys: {
        Row: {
          auth_name: string | null;
          auth_srid: number | null;
          proj4text: string | null;
          srid: number;
          srtext: string | null;
        };
        ComputedFields: never;
        Insert: {
          auth_name?: string | null;
          auth_srid?: number | null;
          proj4text?: string | null;
          srid: number;
          srtext?: string | null;
        };
        Update: {
          auth_name?: string | null;
          auth_srid?: number | null;
          proj4text?: string | null;
          srid?: number;
          srtext?: string | null;
        };
        Relationships: [];
      };
      topo_crags: {
        Row: {
          crag_id: number;
          created_at: string;
          topo_id: number;
        };
        ComputedFields: never;
        Insert: {
          crag_id: number;
          created_at?: string;
          topo_id: number;
        };
        Update: {
          crag_id?: number;
          created_at?: string;
          topo_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'topo_crags_crag_id_fkey';
            columns: ['crag_id'];
            isOneToOne: false;
            referencedRelation: 'crags';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'topo_crags_topo_id_fkey';
            columns: ['topo_id'];
            isOneToOne: false;
            referencedRelation: 'topos';
            referencedColumns: ['id'];
          },
        ];
      };
      topo_routes: {
        Row: {
          created_at: string;
          id: number;
          number: number;
          path: Json | null;
          route_id: number;
          topo_id: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: number;
          number: number;
          path?: Json | null;
          route_id: number;
          topo_id: number;
        };
        Update: {
          created_at?: string;
          id?: number;
          number?: number;
          path?: Json | null;
          route_id?: number;
          topo_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'topo_routes_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'topo_routes_topo_id_fkey';
            columns: ['topo_id'];
            isOneToOne: false;
            referencedRelation: 'topos';
            referencedColumns: ['id'];
          },
        ];
      };
      topos: {
        Row: {
          crag_id: number;
          created_at: string;
          id: number;
          name: string;
          photo: string | null;
          shade_afternoon: boolean;
          shade_change_hour: string | null;
          shade_morning: boolean;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          crag_id: number;
          created_at?: string;
          id?: number;
          name: string;
          photo?: string | null;
          shade_afternoon?: boolean;
          shade_change_hour?: string | null;
          shade_morning?: boolean;
          slug: string;
        };
        Update: {
          crag_id?: number;
          created_at?: string;
          id?: number;
          name?: string;
          photo?: string | null;
          shade_afternoon?: boolean;
          shade_change_hour?: string | null;
          shade_morning?: boolean;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'Topo_crag_id_fkey';
            columns: ['crag_id'];
            isOneToOne: false;
            referencedRelation: 'crags';
            referencedColumns: ['id'];
          },
        ];
      };
      user_blocks: {
        Row: {
          block_ascents: boolean;
          block_messages: boolean;
          blocked_id: string;
          blocker_id: string;
          created_at: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          block_ascents?: boolean;
          block_messages?: boolean;
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
          id?: number;
        };
        Update: {
          block_ascents?: boolean;
          block_messages?: boolean;
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
          id?: number;
        };
        Relationships: [];
      };
      user_follows: {
        Row: {
          created_at: string;
          followed_user_id: string;
          id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          followed_user_id: string;
          id?: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          followed_user_id?: string;
          id?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      user_profiles: {
        Row: {
          '8anu_user_slug': string | null;
          avatar: string | null;
          bio: string | null;
          birth_date: string | null;
          city: string | null;
          country: string | null;
          created_at: string | null;
          editing_mode: boolean | null;
          first_steps: boolean | null;
          follow_news: boolean;
          id: string;
          is_admin: boolean | null;
          language: Database['public']['Enums']['language'] | null;
          name: string;
          notifications_enabled: boolean;
          notify_comments: boolean;
          notify_follows: boolean;
          notify_likes: boolean;
          notify_messages: boolean;
          private: boolean | null;
          sex: Database['public']['Enums']['sex'] | null;
          size: number | null;
          starting_climbing_year: number | null;
          theme: Database['public']['Enums']['theme'] | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          '8anu_user_slug'?: string | null;
          avatar?: string | null;
          bio?: string | null;
          birth_date?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          editing_mode?: boolean | null;
          first_steps?: boolean | null;
          follow_news?: boolean;
          id?: string;
          is_admin?: boolean | null;
          language?: Database['public']['Enums']['language'] | null;
          name: string;
          notifications_enabled?: boolean;
          notify_comments?: boolean;
          notify_follows?: boolean;
          notify_likes?: boolean;
          notify_messages?: boolean;
          private?: boolean | null;
          sex?: Database['public']['Enums']['sex'] | null;
          size?: number | null;
          starting_climbing_year?: number | null;
          theme?: Database['public']['Enums']['theme'] | null;
          updated_at?: string | null;
        };
        Update: {
          '8anu_user_slug'?: string | null;
          avatar?: string | null;
          bio?: string | null;
          birth_date?: string | null;
          city?: string | null;
          country?: string | null;
          created_at?: string | null;
          editing_mode?: boolean | null;
          first_steps?: boolean | null;
          follow_news?: boolean;
          id?: string;
          is_admin?: boolean | null;
          language?: Database['public']['Enums']['language'] | null;
          name?: string;
          notifications_enabled?: boolean;
          notify_comments?: boolean;
          notify_follows?: boolean;
          notify_likes?: boolean;
          notify_messages?: boolean;
          private?: boolean | null;
          sex?: Database['public']['Enums']['sex'] | null;
          size?: number | null;
          starting_climbing_year?: number | null;
          theme?: Database['public']['Enums']['theme'] | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      user_pyramid_slots: {
        Row: {
          created_at: string;
          id: string;
          level: number;
          position: number;
          route_id: number | null;
          updated_at: string;
          user_id: string;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          level: number;
          position: number;
          route_id?: number | null;
          updated_at?: string;
          user_id: string;
          year: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          level?: number;
          position?: number;
          route_id?: number | null;
          updated_at?: string;
          user_id?: string;
          year?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'user_pyramid_slots_route_id_fkey';
            columns: ['route_id'];
            isOneToOne: false;
            referencedRelation: 'routes';
            referencedColumns: ['id'];
          },
        ];
      };
      user_reports: {
        Row: {
          created_at: string;
          details: string | null;
          id: number;
          reason: string;
          reported_id: string;
          reporter_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: string | null;
          id?: number;
          reason: string;
          reported_id: string;
          reporter_id: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          details?: string | null;
          id?: number;
          reason?: string;
          reported_id?: string;
          reporter_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'user_reports_reported_id_fkey';
            columns: ['reported_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'user_reports_reporter_id_fkey';
            columns: ['reporter_id'];
            isOneToOne: false;
            referencedRelation: 'user_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      geography_columns: {
        Row: {
          coord_dimension: number | null;
          f_geography_column: unknown;
          f_table_catalog: unknown;
          f_table_name: unknown;
          f_table_schema: unknown;
          srid: number | null;
          type: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      geometry_columns: {
        Row: {
          coord_dimension: number | null;
          f_geometry_column: unknown;
          f_table_catalog: string | null;
          f_table_name: unknown;
          f_table_schema: unknown;
          srid: number | null;
          type: string | null;
        };
        ComputedFields: never;
        Insert: {
          coord_dimension?: number | null;
          f_geometry_column?: unknown;
          f_table_catalog?: string | null;
          f_table_name?: unknown;
          f_table_schema?: unknown;
          srid?: number | null;
          type?: string | null;
        };
        Update: {
          coord_dimension?: number | null;
          f_geometry_column?: unknown;
          f_table_catalog?: string | null;
          f_table_name?: unknown;
          f_table_schema?: unknown;
          srid?: number | null;
          type?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      _postgis_deprecate: {
        Args: { newname: string; oldname: string; version: string };
        Returns: undefined;
      };
      _postgis_index_extent: {
        Args: { col: string; tbl: unknown };
        Returns: unknown;
      };
      _postgis_pgsql_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _postgis_scripts_pgsql_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      _postgis_selectivity: {
        Args: { att_name: string; geom: unknown; mode?: string; tbl: unknown };
        Returns: number;
      };
      _postgis_stats: {
        Args: { ''?: string; att_name: string; tbl: unknown };
        Returns: string;
      };
      _st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_contains: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      _st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      _st_crosses: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_dwithin: {
        Args: {
          geog1: unknown;
          geog2: unknown;
          tolerance: number;
          use_spheroid?: boolean;
        };
        Returns: boolean;
      };
      _st_equals: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_intersects: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown };
        Returns: number;
      };
      _st_longestline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      _st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      _st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_overlaps: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_sortablehash: { Args: { geom: unknown }; Returns: number };
      _st_touches: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      _st_voronoi: {
        Args: {
          clip?: unknown;
          g1: unknown;
          return_polygons?: boolean;
          tolerance?: number;
        };
        Returns: unknown;
      };
      _st_within: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      accept_follow_request: {
        Args: { p_request_id: number };
        Returns: undefined;
      };
      addauth: { Args: { '': string }; Returns: boolean };
      addgeometrycolumn:
        | {
            Args: {
              catalog_name: string;
              column_name: string;
              new_dim: number;
              new_srid_in: number;
              new_type: string;
              schema_name: string;
              table_name: string;
              use_typmod?: boolean;
            };
            Returns: string;
          }
        | {
            Args: {
              column_name: string;
              new_dim: number;
              new_srid: number;
              new_type: string;
              schema_name: string;
              table_name: string;
              use_typmod?: boolean;
            };
            Returns: string;
          }
        | {
            Args: {
              column_name: string;
              new_dim: number;
              new_srid: number;
              new_type: string;
              table_name: string;
              use_typmod?: boolean;
            };
            Returns: string;
          };
      backfill_ascent_photo_metadata: {
        Args: {
          p_ascent_id: string;
          p_height: number;
          p_is_indoor: boolean;
          p_lqip: string;
          p_width: number;
        };
        Returns: undefined;
      };
      check_storage_permission: {
        Args: { p_bucket: string; p_op: string; p_path: string };
        Returns: boolean;
      };
      claim_area_access_from_donations: {
        Args: { p_area_id: number };
        Returns: boolean;
      };
      create_area_material_request: {
        Args: { p_area_id: number; p_items: Json; p_notes?: string };
        Returns: number;
      };
      create_chat_room: { Args: { other_user_id: string }; Returns: string };
      disablelongtransactions: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      dropgeometrycolumn:
        | {
            Args: {
              catalog_name: string;
              column_name: string;
              schema_name: string;
              table_name: string;
            };
            Returns: string;
          }
        | {
            Args: {
              column_name: string;
              schema_name: string;
              table_name: string;
            };
            Returns: string;
          }
        | {
            Args: { column_name: string; table_name: string };
            Returns: string;
          };
      dropgeometrytable:
        | {
            Args: {
              catalog_name: string;
              schema_name: string;
              table_name: string;
            };
            Returns: string;
          }
        | { Args: { schema_name: string; table_name: string }; Returns: string }
        | { Args: { table_name: string }; Returns: string };
      enablelongtransactions: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      geometry: { Args: { '': string }; Returns: unknown };
      geometry_above: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_below: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_cmp: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      geometry_contained_3d: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_contains: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_contains_3d: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_distance_box: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      geometry_distance_centroid: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      geometry_eq: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_ge: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_gt: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_le: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_left: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_lt: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overabove: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overbelow: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overlaps: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overlaps_3d: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overleft: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_overright: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_right: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_same: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_same_3d: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geometry_within: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      geomfromewkt: { Args: { '': string }; Returns: unknown };
      get_admin_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          avatar: string;
          email: string;
          id: string;
          is_admin: boolean;
          name: string;
        }[];
      };
      get_area_balance: { Args: { p_area_id: number }; Returns: Json };
      get_area_cards_summary: {
        Args: Record<PropertyKey, never>;
        Returns: {
          area_id: number;
          area_slug: string;
          crags: Json;
          topos: Json;
        }[];
      };
      get_area_public_timeline: { Args: { p_area_id: number }; Returns: Json };
      get_area_topos_preview: {
        Args: { p_area_slug: string; p_crag_slug?: string };
        Returns: {
          crag_slug: string;
          grades: Json;
          id: number;
          name: string;
          photo: string;
          route_ids: number[];
          shade_afternoon: boolean;
          shade_change_hour: string;
          shade_morning: boolean;
          slug: string;
        }[];
      };
      get_areas_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          climbing_kind: Database['public']['Enums']['climbing_kind'][];
          crags_count: number;
          created_at: string;
          grades: Json;
          id: number;
          liked: boolean;
          name: string;
          shade_afternoon: boolean;
          shade_all_day: boolean;
          shade_morning: boolean;
          slug: string;
          sun_all_day: boolean;
          topos_count: number;
          user_creator_id: string;
        }[];
      };
      get_crags_list: {
        Args: Record<PropertyKey, never>;
        Returns: {
          area_id: number;
          area_name: string;
          area_slug: string;
          climbing_kind: Database['public']['Enums']['climbing_kind'][];
          created_at: string;
          grades: Json;
          id: number;
          liked: boolean;
          name: string;
          routes_count: number;
          shade_afternoon: boolean;
          shade_all_day: boolean;
          shade_morning: boolean;
          slug: string;
          sun_all_day: boolean;
          topos: Json;
          topos_count: number;
          user_creator_id: string;
        }[];
      };
      get_crags_list_by_area: {
        Args: { p_area_slug: string };
        Returns: {
          area_id: number;
          area_name: string;
          area_slug: string;
          climbing_kind: Database['public']['Enums']['climbing_kind'][];
          created_at: string;
          grades: Json;
          id: number;
          liked: boolean;
          name: string;
          routes_count: number;
          shade_afternoon: boolean;
          shade_all_day: boolean;
          shade_morning: boolean;
          slug: string;
          sun_all_day: boolean;
          topos: Json;
          topos_count: number;
          user_creator_id: string;
        }[];
      };
      get_indoor_center_permission: {
        Args: { p_center_id: string; p_permission_key: string };
        Returns: string;
      };
      get_indoor_centers_in_bounds: {
        Args: {
          max_lat: number;
          max_lng: number;
          min_lat: number;
          min_lng: number;
        };
        Returns: {
          id: string;
          location: string;
          name: string;
          slug: string;
        }[];
      };
      get_outdoor_routes: {
        Args: { p_area_id?: number; p_crag_id?: number };
        Returns: Json;
      };
      get_user_statistics: {
        Args: { p_user_id: string };
        Returns: Database['public']['CompositeTypes']['user_ascent_stat_record'][];
        SetofOptions: {
          from: '*';
          to: 'user_ascent_stat_record';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      gettransactionid: { Args: Record<PropertyKey, never>; Returns: unknown };
      has_ascent_blocking: {
        Args: { user_a: string; user_b: string };
        Returns: boolean;
      };
      has_message_blocking: {
        Args: { user_a: string; user_b: string };
        Returns: boolean;
      };
      import_8a_ascents: {
        Args: { ascents: Json };
        Returns: Database['public']['CompositeTypes']['import_8a_ascents_result'];
        SetofOptions: {
          from: '*';
          to: 'import_8a_ascents_result';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      is_area_equipper:
        | { Args: { p_area_id: number }; Returns: boolean }
        | { Args: { p_area_id: number; p_uid: string }; Returns: boolean };
      is_chat_participant: {
        Args: { room_id_param: string };
        Returns: boolean;
      };
      is_crag_equipper:
        | { Args: { p_crag_id: number }; Returns: boolean }
        | { Args: { p_crag_id: number; p_uid: string }; Returns: boolean };
      is_indoor_center_admin: {
        Args: { p_center_id: string };
        Returns: boolean;
      };
      is_indoor_center_routesetter: {
        Args: { p_center_id: string };
        Returns: boolean;
      };
      is_profile_public: { Args: { p_user_id: string }; Returns: boolean };
      is_room_blocked: {
        Args: { p_room_id: string; p_user_id: string };
        Returns: boolean;
      };
      is_user_admin: { Args: { p_uid: string }; Returns: boolean };
      longtransactionsenabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      populate_geometry_columns:
        | { Args: { tbl_oid: unknown; use_typmod?: boolean }; Returns: number }
        | { Args: { use_typmod?: boolean }; Returns: string };
      postgis_constraint_dims: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string };
        Returns: number;
      };
      postgis_constraint_srid: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string };
        Returns: number;
      };
      postgis_constraint_type: {
        Args: { geomcolumn: string; geomschema: string; geomtable: string };
        Returns: string;
      };
      postgis_extensions_upgrade: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_full_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_geos_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_lib_build_date: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_lib_revision: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_lib_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_libjson_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_liblwgeom_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_libprotobuf_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_libxml_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_proj_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_scripts_build_date: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_scripts_installed: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_scripts_released: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_svn_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      postgis_type_name: {
        Args: {
          coord_dimension: number;
          geomname: string;
          use_new_name?: boolean;
        };
        Returns: string;
      };
      postgis_version: { Args: Record<PropertyKey, never>; Returns: string };
      postgis_wagyu_version: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      reject_follow_request: {
        Args: { p_request_id: number };
        Returns: undefined;
      };
      search_items_fuzzy: { Args: { p_query: string }; Returns: Json };
      search_text: {
        Args: {
          r: Omit<
            Database['public']['Tables']['routes']['Row'],
            Database['public']['Tables']['routes']['ComputedFields']
          >;
        };
        Returns: string;
      };
      st_3dclosestpoint: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_3ddistance: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_3dintersects: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_3dlongestline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_3dmakebox: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_3dmaxdistance: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_3dshortestline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_addpoint: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_angle:
        | { Args: { line1: unknown; line2: unknown }; Returns: number }
        | {
            Args: { pt1: unknown; pt2: unknown; pt3: unknown; pt4?: unknown };
            Returns: number;
          };
      st_area:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { '': string }; Returns: number };
      st_asencodedpolyline: {
        Args: { geom: unknown; nprecision?: number };
        Returns: string;
      };
      st_asewkt: { Args: { '': string }; Returns: string };
      st_asgeojson:
        | {
            Args: {
              geog: unknown;
              maxdecimaldigits?: number;
              options?: number;
            };
            Returns: string;
          }
        | {
            Args: {
              geom: unknown;
              maxdecimaldigits?: number;
              options?: number;
            };
            Returns: string;
          }
        | {
            Args: {
              geom_column?: string;
              maxdecimaldigits?: number;
              pretty_bool?: boolean;
              r: Record<string, unknown>;
            };
            Returns: string;
          }
        | { Args: { '': string }; Returns: string };
      st_asgml:
        | {
            Args: {
              geog: unknown;
              id?: string;
              maxdecimaldigits?: number;
              nprefix?: string;
              options?: number;
            };
            Returns: string;
          }
        | {
            Args: {
              geom: unknown;
              maxdecimaldigits?: number;
              options?: number;
            };
            Returns: string;
          }
        | { Args: { '': string }; Returns: string }
        | {
            Args: {
              geog: unknown;
              id?: string;
              maxdecimaldigits?: number;
              nprefix?: string;
              options?: number;
              version: number;
            };
            Returns: string;
          }
        | {
            Args: {
              geom: unknown;
              id?: string;
              maxdecimaldigits?: number;
              nprefix?: string;
              options?: number;
              version: number;
            };
            Returns: string;
          };
      st_askml:
        | {
            Args: {
              geog: unknown;
              maxdecimaldigits?: number;
              nprefix?: string;
            };
            Returns: string;
          }
        | {
            Args: {
              geom: unknown;
              maxdecimaldigits?: number;
              nprefix?: string;
            };
            Returns: string;
          }
        | { Args: { '': string }; Returns: string };
      st_aslatlontext: {
        Args: { geom: unknown; tmpl?: string };
        Returns: string;
      };
      st_asmarc21: {
        Args: { format?: string; geom: unknown };
        Returns: string;
      };
      st_asmvtgeom: {
        Args: {
          bounds: unknown;
          buffer?: number;
          clip_geom?: boolean;
          extent?: number;
          geom: unknown;
        };
        Returns: unknown;
      };
      st_assvg:
        | {
            Args: { geog: unknown; maxdecimaldigits?: number; rel?: number };
            Returns: string;
          }
        | {
            Args: { geom: unknown; maxdecimaldigits?: number; rel?: number };
            Returns: string;
          }
        | { Args: { '': string }; Returns: string };
      st_astext: { Args: { '': string }; Returns: string };
      st_astwkb:
        | {
            Args: {
              geom: unknown;
              prec?: number;
              prec_m?: number;
              prec_z?: number;
              with_boxes?: boolean;
              with_sizes?: boolean;
            };
            Returns: string;
          }
        | {
            Args: {
              geom: unknown[];
              ids: number[];
              prec?: number;
              prec_m?: number;
              prec_z?: number;
              with_boxes?: boolean;
              with_sizes?: boolean;
            };
            Returns: string;
          };
      st_asx3d: {
        Args: { geom: unknown; maxdecimaldigits?: number; options?: number };
        Returns: string;
      };
      st_azimuth:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: number }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number };
      st_boundingdiagonal: {
        Args: { fits?: boolean; geom: unknown };
        Returns: unknown;
      };
      st_buffer:
        | {
            Args: { geom: unknown; options?: string; radius: number };
            Returns: unknown;
          }
        | {
            Args: { geom: unknown; quadsegs: number; radius: number };
            Returns: unknown;
          };
      st_centroid: { Args: { '': string }; Returns: unknown };
      st_clipbybox2d: {
        Args: { box: unknown; geom: unknown };
        Returns: unknown;
      };
      st_closestpoint: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_collect: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_concavehull: {
        Args: {
          param_allow_holes?: boolean;
          param_geom: unknown;
          param_pctconvex: number;
        };
        Returns: unknown;
      };
      st_contains: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_containsproperly: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_coorddim: { Args: { geometry: unknown }; Returns: number };
      st_coveredby:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      st_covers:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      st_crosses: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_curvetoline: {
        Args: { flags?: number; geom: unknown; tol?: number; toltype?: number };
        Returns: unknown;
      };
      st_delaunaytriangles: {
        Args: { flags?: number; g1: unknown; tolerance?: number };
        Returns: unknown;
      };
      st_difference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number };
        Returns: unknown;
      };
      st_disjoint: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_distance:
        | {
            Args: { geog1: unknown; geog2: unknown; use_spheroid?: boolean };
            Returns: number;
          }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number };
      st_distancesphere:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: number }
        | {
            Args: { geom1: unknown; geom2: unknown; radius: number };
            Returns: number;
          };
      st_distancespheroid: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_dwithin: {
        Args: {
          geog1: unknown;
          geog2: unknown;
          tolerance: number;
          use_spheroid?: boolean;
        };
        Returns: boolean;
      };
      st_equals: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      st_expand:
        | { Args: { box: unknown; dx: number; dy: number }; Returns: unknown }
        | {
            Args: { box: unknown; dx: number; dy: number; dz?: number };
            Returns: unknown;
          }
        | {
            Args: {
              dm?: number;
              dx: number;
              dy: number;
              dz?: number;
              geom: unknown;
            };
            Returns: unknown;
          };
      st_force3d: {
        Args: { geom: unknown; zvalue?: number };
        Returns: unknown;
      };
      st_force3dm: {
        Args: { geom: unknown; mvalue?: number };
        Returns: unknown;
      };
      st_force3dz: {
        Args: { geom: unknown; zvalue?: number };
        Returns: unknown;
      };
      st_force4d: {
        Args: { geom: unknown; mvalue?: number; zvalue?: number };
        Returns: unknown;
      };
      st_generatepoints:
        | { Args: { area: unknown; npoints: number }; Returns: unknown }
        | {
            Args: { area: unknown; npoints: number; seed: number };
            Returns: unknown;
          };
      st_geogfromtext: { Args: { '': string }; Returns: unknown };
      st_geographyfromtext: { Args: { '': string }; Returns: unknown };
      st_geohash:
        | { Args: { geog: unknown; maxchars?: number }; Returns: string }
        | { Args: { geom: unknown; maxchars?: number }; Returns: string };
      st_geomcollfromtext: { Args: { '': string }; Returns: unknown };
      st_geometricmedian: {
        Args: {
          fail_if_not_converged?: boolean;
          g: unknown;
          max_iter?: number;
          tolerance?: number;
        };
        Returns: unknown;
      };
      st_geometryfromtext: { Args: { '': string }; Returns: unknown };
      st_geomfromewkt: { Args: { '': string }; Returns: unknown };
      st_geomfromgeojson:
        | { Args: { '': Json }; Returns: unknown }
        | { Args: { '': Json }; Returns: unknown }
        | { Args: { '': string }; Returns: unknown };
      st_geomfromgml: { Args: { '': string }; Returns: unknown };
      st_geomfromkml: { Args: { '': string }; Returns: unknown };
      st_geomfrommarc21: { Args: { marc21xml: string }; Returns: unknown };
      st_geomfromtext: { Args: { '': string }; Returns: unknown };
      st_gmltosql: { Args: { '': string }; Returns: unknown };
      st_hasarc: { Args: { geometry: unknown }; Returns: boolean };
      st_hausdorffdistance: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_hexagon: {
        Args: {
          cell_i: number;
          cell_j: number;
          origin?: unknown;
          size: number;
        };
        Returns: unknown;
      };
      st_hexagongrid: {
        Args: { bounds: unknown; size: number };
        Returns: Record<string, unknown>[];
      };
      st_interpolatepoint: {
        Args: { line: unknown; point: unknown };
        Returns: number;
      };
      st_intersection: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number };
        Returns: unknown;
      };
      st_intersects:
        | { Args: { geog1: unknown; geog2: unknown }; Returns: boolean }
        | { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      st_isvaliddetail: {
        Args: { flags?: number; geom: unknown };
        Returns: Database['public']['CompositeTypes']['valid_detail'];
        SetofOptions: {
          from: '*';
          to: 'valid_detail';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      st_length:
        | { Args: { geog: unknown; use_spheroid?: boolean }; Returns: number }
        | { Args: { '': string }; Returns: number };
      st_letters: { Args: { font?: Json; letters: string }; Returns: unknown };
      st_linecrossingdirection: {
        Args: { line1: unknown; line2: unknown };
        Returns: number;
      };
      st_linefromencodedpolyline: {
        Args: { nprecision?: number; txtin: string };
        Returns: unknown;
      };
      st_linefromtext: { Args: { '': string }; Returns: unknown };
      st_linelocatepoint: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_linetocurve: { Args: { geometry: unknown }; Returns: unknown };
      st_locatealong: {
        Args: { geometry: unknown; leftrightoffset?: number; measure: number };
        Returns: unknown;
      };
      st_locatebetween: {
        Args: {
          frommeasure: number;
          geometry: unknown;
          leftrightoffset?: number;
          tomeasure: number;
        };
        Returns: unknown;
      };
      st_locatebetweenelevations: {
        Args: { fromelevation: number; geometry: unknown; toelevation: number };
        Returns: unknown;
      };
      st_longestline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_makebox2d: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_makeline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_makevalid: {
        Args: { geom: unknown; params: string };
        Returns: unknown;
      };
      st_maxdistance: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: number;
      };
      st_minimumboundingcircle: {
        Args: { inputgeom: unknown; segs_per_quarter?: number };
        Returns: unknown;
      };
      st_mlinefromtext: { Args: { '': string }; Returns: unknown };
      st_mpointfromtext: { Args: { '': string }; Returns: unknown };
      st_mpolyfromtext: { Args: { '': string }; Returns: unknown };
      st_multilinestringfromtext: { Args: { '': string }; Returns: unknown };
      st_multipointfromtext: { Args: { '': string }; Returns: unknown };
      st_multipolygonfromtext: { Args: { '': string }; Returns: unknown };
      st_node: { Args: { g: unknown }; Returns: unknown };
      st_normalize: { Args: { geom: unknown }; Returns: unknown };
      st_offsetcurve: {
        Args: { distance: number; line: unknown; params?: string };
        Returns: unknown;
      };
      st_orderingequals: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_overlaps: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_perimeter: {
        Args: { geog: unknown; use_spheroid?: boolean };
        Returns: number;
      };
      st_pointfromtext: { Args: { '': string }; Returns: unknown };
      st_pointm: {
        Args: {
          mcoordinate: number;
          srid?: number;
          xcoordinate: number;
          ycoordinate: number;
        };
        Returns: unknown;
      };
      st_pointz: {
        Args: {
          srid?: number;
          xcoordinate: number;
          ycoordinate: number;
          zcoordinate: number;
        };
        Returns: unknown;
      };
      st_pointzm: {
        Args: {
          mcoordinate: number;
          srid?: number;
          xcoordinate: number;
          ycoordinate: number;
          zcoordinate: number;
        };
        Returns: unknown;
      };
      st_polyfromtext: { Args: { '': string }; Returns: unknown };
      st_polygonfromtext: { Args: { '': string }; Returns: unknown };
      st_project: {
        Args: { azimuth: number; distance: number; geog: unknown };
        Returns: unknown;
      };
      st_quantizecoordinates: {
        Args: {
          g: unknown;
          prec_m?: number;
          prec_x: number;
          prec_y?: number;
          prec_z?: number;
        };
        Returns: unknown;
      };
      st_reduceprecision: {
        Args: { geom: unknown; gridsize: number };
        Returns: unknown;
      };
      st_relate: { Args: { geom1: unknown; geom2: unknown }; Returns: string };
      st_removerepeatedpoints: {
        Args: { geom: unknown; tolerance?: number };
        Returns: unknown;
      };
      st_segmentize: {
        Args: { geog: unknown; max_segment_length: number };
        Returns: unknown;
      };
      st_setsrid:
        | { Args: { geog: unknown; srid: number }; Returns: unknown }
        | { Args: { geom: unknown; srid: number }; Returns: unknown };
      st_sharedpaths: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_shortestline: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_simplifypolygonhull: {
        Args: { geom: unknown; is_outer?: boolean; vertex_fraction: number };
        Returns: unknown;
      };
      st_split: { Args: { geom1: unknown; geom2: unknown }; Returns: unknown };
      st_square: {
        Args: {
          cell_i: number;
          cell_j: number;
          origin?: unknown;
          size: number;
        };
        Returns: unknown;
      };
      st_squaregrid: {
        Args: { bounds: unknown; size: number };
        Returns: Record<string, unknown>[];
      };
      st_srid:
        | { Args: { geog: unknown }; Returns: number }
        | { Args: { geom: unknown }; Returns: number };
      st_subdivide: {
        Args: { geom: unknown; gridsize?: number; maxvertices?: number };
        Returns: unknown[];
      };
      st_swapordinates: {
        Args: { geom: unknown; ords: unknown };
        Returns: unknown;
      };
      st_symdifference: {
        Args: { geom1: unknown; geom2: unknown; gridsize?: number };
        Returns: unknown;
      };
      st_symmetricdifference: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: unknown;
      };
      st_tileenvelope: {
        Args: {
          bounds?: unknown;
          margin?: number;
          x: number;
          y: number;
          zoom: number;
        };
        Returns: unknown;
      };
      st_touches: {
        Args: { geom1: unknown; geom2: unknown };
        Returns: boolean;
      };
      st_transform:
        | {
            Args: { from_proj: string; geom: unknown; to_proj: string };
            Returns: unknown;
          }
        | {
            Args: { from_proj: string; geom: unknown; to_srid: number };
            Returns: unknown;
          }
        | { Args: { geom: unknown; to_proj: string }; Returns: unknown };
      st_triangulatepolygon: { Args: { g1: unknown }; Returns: unknown };
      st_union:
        | { Args: { geom1: unknown; geom2: unknown }; Returns: unknown }
        | {
            Args: { geom1: unknown; geom2: unknown; gridsize: number };
            Returns: unknown;
          };
      st_voronoilines: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number };
        Returns: unknown;
      };
      st_voronoipolygons: {
        Args: { extend_to?: unknown; g1: unknown; tolerance?: number };
        Returns: unknown;
      };
      st_within: { Args: { geom1: unknown; geom2: unknown }; Returns: boolean };
      st_wkbtosql: { Args: { wkb: string }; Returns: unknown };
      st_wkttosql: { Args: { '': string }; Returns: unknown };
      st_wrapx: {
        Args: { geom: unknown; move: number; wrap: number };
        Returns: unknown;
      };
      toggle_area_like: { Args: { p_area_id: number }; Returns: boolean };
      toggle_comment_like: { Args: { p_comment_id: number }; Returns: boolean };
      toggle_crag_like: { Args: { p_crag_id: number }; Returns: boolean };
      toggle_indoor_center_like: {
        Args: { p_center_id: string };
        Returns: boolean;
      };
      toggle_route_ascent_like: {
        Args: { p_route_ascent_id: number };
        Returns: boolean;
      };
      toggle_route_like: { Args: { p_route_id: number }; Returns: boolean };
      toggle_route_project: { Args: { p_route_id: number }; Returns: boolean };
      unify_areas: {
        Args: {
          p_new_name: string;
          p_source_area_ids: number[];
          p_target_area_id: number;
        };
        Returns: undefined;
      };
      unify_crags: {
        Args: {
          p_new_name: string;
          p_source_crag_ids: number[];
          p_target_crag_id: number;
        };
        Returns: undefined;
      };
      unify_routes: {
        Args: {
          p_new_name: string;
          p_source_route_ids: number[];
          p_target_route_id: number;
        };
        Returns: undefined;
      };
      unlockrows: { Args: { '': string }; Returns: number };
      updategeometrysrid: {
        Args: {
          catalogn_name: string;
          column_name: string;
          new_srid_in: number;
          schema_name: string;
          table_name: string;
        };
        Returns: string;
      };
      verify_notify_push_secret: {
        Args: { p_secret: string };
        Returns: boolean;
      };
    };
    Enums: {
      ascent_type: 'os' | 'rp' | 'f' | 'attempt';
      climbing_kind: 'sport' | 'boulder' | 'trad' | 'multipitch' | 'mixed';
      language: 'es' | 'en' | 'va' | 'de' | 'eu' | 'fr' | 'it';
      material_request_status:
        'pending' | 'approved' | 'rejected' | 'disposed' | 'cancelled';
      sex: 'male' | 'female' | 'other';
      theme: 'dark' | 'light';
    };
    CompositeTypes: {
      geometry_dump: {
        path: number[] | null;
        geom: unknown;
      };
      grades_obj: {
        '0': number | null;
        '1': number | null;
        '2': number | null;
        '3': number | null;
        '4': number | null;
        '5': number | null;
        '6': number | null;
        '7': number | null;
        '8': number | null;
        '9': number | null;
        '10': number | null;
        '11': number | null;
        '12': number | null;
        '13': number | null;
        '14': number | null;
        '15': number | null;
        '16': number | null;
        '17': number | null;
        '18': number | null;
        '19': number | null;
        '20': number | null;
        '21': number | null;
        '22': number | null;
        '23': number | null;
        '24': number | null;
        '25': number | null;
        '26': number | null;
        '27': number | null;
        '28': number | null;
        '29': number | null;
        '30': number | null;
        '31': number | null;
        '32': number | null;
        '33': number | null;
        '34': number | null;
        '35': number | null;
        '36': number | null;
        '37': number | null;
        '38': number | null;
        '39': number | null;
      };
      import_8a_ascents_result: {
        inserted_ascents: number | null;
        skipped_ascents: number | null;
        created_areas: number | null;
        created_crags: number | null;
        created_routes: number | null;
      };
      user_ascent_stat_record: {
        ascent_date: string | null;
        ascent_type: string | null;
        ascent_grade: number | null;
        route_grade: number | null;
        route_name: string | null;
        route_slug: string | null;
        crag_slug: string | null;
        area_slug: string | null;
      };
      valid_detail: {
        valid: boolean | null;
        reason: string | null;
        location: unknown;
      };
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      ascent_type: ['os', 'rp', 'f', 'attempt'],
      climbing_kind: ['sport', 'boulder', 'trad', 'multipitch', 'mixed'],
      language: ['es', 'en', 'va', 'de', 'eu', 'fr', 'it'],
      material_request_status: [
        'pending',
        'approved',
        'rejected',
        'disposed',
        'cancelled',
      ],
      sex: ['male', 'female', 'other'],
      theme: ['dark', 'light'],
    },
  },
} as const;
