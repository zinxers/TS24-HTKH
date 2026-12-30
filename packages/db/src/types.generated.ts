
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_user": {
                  Row: {
                    "avatar_key": string | null,"created_at": string,"deleted_at": string | null,"deleted_by": string | null,"email": string,"employee_code": string | null,"failed_login_count": number,"full_name": string,"id": string,"login_blocked_until": string | null,"must_change_password": boolean,"password_hash": string | null,"password_set_at": string | null,"role": string,"status": string,"team_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"email": string,"employee_code"?: string | null,"failed_login_count"?: number,"full_name": string,"id"?: string,"login_blocked_until"?: string | null,"must_change_password"?: boolean,"password_hash"?: string | null,"password_set_at"?: string | null,"role": string,"status"?: string,"team_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_key"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"email"?: string,"employee_code"?: string | null,"failed_login_count"?: number,"full_name"?: string,"id"?: string,"login_blocked_until"?: string | null,"must_change_password"?: boolean,"password_hash"?: string | null,"password_set_at"?: string | null,"role"?: string,"status"?: string,"team_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_user_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "app_user_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string,"created_at": string,"detail": NonNullable<Json>,"id": string,"target_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id": string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"target_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"target_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_target_id_fkey"
      columns: ["target_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"evaluation_month": {
                  Row: {
                    "approved": Json | null,"approved_at": string | null,"approved_by": string | null,"created_at": string,"month": string,"submissions": NonNullable<Json>,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved"?: Json | null,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"month": string,"submissions"?: NonNullable<Json>,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "approved"?: Json | null,"approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"month"?: string,"submissions"?: NonNullable<Json>,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "evaluation_month_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"holiday": {
                  Row: {
                    "created_at": string,"created_by": string,"day": string,"deleted_at": string | null,"deleted_by": string | null,"id": string,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"day": string,"deleted_at"?: string | null,"deleted_by"?: string | null,"id"?: string,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"day"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"id"?: string,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "holiday_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "holiday_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"kpi_rate": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"effective_from": string,"id": string,"kenh": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"effective_from": string,"id"?: string,"kenh": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"id"?: string,"kenh"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpi_rate_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"kpi_report": {
                  Row: {
                    "created_at": string,"delete_reason": string | null,"deleted_at": string | null,"deleted_by": string | null,"full_name": string,"id": string,"kenh": string,"noi_dung": string,"phan_loai": string,"row_id": string,"team_id": string | null,"ticket": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delete_reason"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"full_name": string,"id"?: string,"kenh": string,"noi_dung": string,"phan_loai": string,"row_id": string,"team_id"?: string | null,"ticket": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"delete_reason"?: string | null,"deleted_at"?: string | null,"deleted_by"?: string | null,"full_name"?: string,"id"?: string,"kenh"?: string,"noi_dung"?: string,"phan_loai"?: string,"row_id"?: string,"team_id"?: string | null,"ticket"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpi_report_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpi_report_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpi_report_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"report_note": {
                  Row: {
                    "fields": NonNullable<Json>,"id": string,"period_start": string,"report_type": string,"team_id": string | null,"updated_at": string,"updated_by": string,"updated_by_name": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "fields"?: NonNullable<Json>,"id"?: string,"period_start": string,"report_type": string,"team_id"?: string | null,"updated_at"?: string,"updated_by": string,"updated_by_name": string,"version"?: number
                  }
                  Update: {
                    "fields"?: NonNullable<Json>,"id"?: string,"period_start"?: string,"report_type"?: string,"team_id"?: string | null,"updated_at"?: string,"updated_by"?: string,"updated_by_name"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_note_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "report_note_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_evaluation": {
                  Row: {
                    "created_at": string,"csat": number | null,"discipline": number | null,"excluded": boolean,"id": string,"month": string,"notes": number | null,"qa": number | null,"reopen": number | null,"sla": number | null,"solved": number | null,"surplus": boolean,"tagging": number | null,"team_id": string | null,"updated_at": string,"updated_by": string,"user_id": string,"version": number,"work": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"csat"?: number | null,"discipline"?: number | null,"excluded"?: boolean,"id"?: string,"month": string,"notes"?: number | null,"qa"?: number | null,"reopen"?: number | null,"sla"?: number | null,"solved"?: number | null,"surplus"?: boolean,"tagging"?: number | null,"team_id"?: string | null,"updated_at"?: string,"updated_by": string,"user_id": string,"version"?: number,"work"?: string
                  }
                  Update: {
                    "created_at"?: string,"csat"?: number | null,"discipline"?: number | null,"excluded"?: boolean,"id"?: string,"month"?: string,"notes"?: number | null,"qa"?: number | null,"reopen"?: number | null,"sla"?: number | null,"solved"?: number | null,"surplus"?: boolean,"tagging"?: number | null,"team_id"?: string | null,"updated_at"?: string,"updated_by"?: string,"user_id"?: string,"version"?: number,"work"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "staff_evaluation_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_evaluation_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "staff_evaluation_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"team": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"short_name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"short_name": string,"sort_order": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"short_name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ts24_session": {
                  Row: {
                    "checked_at": string,"created_at": string,"odoo_login": string,"odoo_name": string,"odoo_uid": number,"session_id_enc": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"created_at"?: string,"odoo_login": string,"odoo_name": string,"odoo_uid": number,"session_id_enc": string,"user_id": string
                  }
                  Update: {
                    "checked_at"?: string,"created_at"?: string,"odoo_login"?: string,"odoo_name"?: string,"odoo_uid"?: number,"session_id_enc"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ts24_session_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"ts24_template": {
                  Row: {
                    "data": NonNullable<Json>,"kind": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "data": NonNullable<Json>,"kind": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"kind"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ts24_template_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"ts24_ticket": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"draft": Json | null,"id": number,"kenh": string,"kind": string,"mst": string,"name": string,"noi_dung": string,"odoo_id": number,"status": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"draft"?: Json | null,"id"?: never,"kenh": string,"kind"?: string,"mst": string,"name"?: string,"noi_dung"?: string,"odoo_id": number,"status"?: string,"title": string,"user_id": string
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"draft"?: Json | null,"id"?: never,"kenh"?: string,"kind"?: string,"mst"?: string,"name"?: string,"noi_dung"?: string,"odoo_id"?: number,"status"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ts24_ticket_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"user_session": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"remember": boolean,"token_hash": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"remember"?: boolean,"token_hash": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"remember"?: boolean,"token_hash"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_session_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                },"work_schedule": {
                  Row: {
                    "created_at": string,"created_by": string,"draft": NonNullable<Json>,"month": string,"published": Json | null,"published_at": string | null,"published_by": string | null,"updated_at": string,"updated_by": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"draft": NonNullable<Json>,"month": string,"published"?: Json | null,"published_at"?: string | null,"published_by"?: string | null,"updated_at"?: string,"updated_by": string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"draft"?: NonNullable<Json>,"month"?: string,"published"?: Json | null,"published_at"?: string | null,"published_by"?: string | null,"updated_at"?: string,"updated_by"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_schedule_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_schedule_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_schedule_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "kpi_report_priced": {
                  Row: {
                    "amount": number,"created_at": string,"delete_reason": string | null,"deleted_at": string | null,"deleted_by": string | null,"full_name": string,"id": string,"kenh": string,"noi_dung": string,"phan_loai": string,"report_date": string | null,"row_id": string,"team_id": string | null,"ticket": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "kpi_report_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpi_report_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "team"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpi_report_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["id"]
    }
                  ]
                }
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
