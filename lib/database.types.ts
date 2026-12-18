
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_opportunity": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"effort": number | null,"engagement_id": string | null,"id": string,"map_step_id": string | null,"organisation_id": string,"process_id": string | null,"rec_build_type": string | null,"risk": number | null,"status": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null,"value_gbp_year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"effort"?: number | null,"engagement_id"?: string | null,"id"?: string,"map_step_id"?: string | null,"organisation_id": string,"process_id"?: string | null,"rec_build_type"?: string | null,"risk"?: number | null,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp_year"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"effort"?: number | null,"engagement_id"?: string | null,"id"?: string,"map_step_id"?: string | null,"organisation_id"?: string,"process_id"?: string | null,"rec_build_type"?: string | null,"risk"?: number | null,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp_year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_opportunity_map_step_fk"
      columns: ["tenant_id","map_step_id"]
isOneToOne: false
      referencedRelation: "map_step"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ai_opportunity_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ai_opportunity_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_opportunity_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "ai_opportunity_tenant_id_process_id_fkey"
      columns: ["tenant_id","process_id"]
isOneToOne: false
      referencedRelation: "client_process"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"alert_setting": {
                  Row: {
                    "alert_email": string | null,"created_at": string,"created_by": string | null,"digest_email_on": boolean,"email_on": boolean,"id": string,"report_email_on": boolean,"tenant_id": string,"updated_at": string,"updated_by": string | null,"whatsapp_number": string | null,"whatsapp_on": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"digest_email_on"?: boolean,"email_on"?: boolean,"id"?: string,"report_email_on"?: boolean,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"whatsapp_number"?: string | null,"whatsapp_on"?: boolean
                  }
                  Update: {
                    "alert_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"digest_email_on"?: boolean,"email_on"?: boolean,"id"?: string,"report_email_on"?: boolean,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"whatsapp_number"?: string | null,"whatsapp_on"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "alert_setting_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"app_user": {
                  Row: {
                    "created_at": string,"created_by": string | null,"display_name": string,"email": string,"id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"display_name": string,"email": string,"id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"display_name"?: string,"email"?: string,"id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_user_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_action": {
                  Row: {
                    "after": Json | null,"before": Json | null,"contact_id": string | null,"conversation_id": string,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"diary_entry_id": string | null,"email": Json | null,"id": string,"kind": string,"question_id": string,"reason": string | null,"status": string,"summary": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "after"?: Json | null,"before"?: Json | null,"contact_id"?: string | null,"conversation_id": string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"diary_entry_id"?: string | null,"email"?: Json | null,"id"?: string,"kind": string,"question_id": string,"reason"?: string | null,"status": string,"summary": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "after"?: Json | null,"before"?: Json | null,"contact_id"?: string | null,"conversation_id"?: string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"diary_entry_id"?: string | null,"email"?: Json | null,"id"?: string,"kind"?: string,"question_id"?: string,"reason"?: string | null,"status"?: string,"summary"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_action_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "assistant_action_tenant_id_conversation_id_fkey"
      columns: ["tenant_id","conversation_id"]
isOneToOne: false
      referencedRelation: "assistant_conversation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "assistant_action_tenant_id_diary_entry_id_fkey"
      columns: ["tenant_id","diary_entry_id"]
isOneToOne: false
      referencedRelation: "diary_entry"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "assistant_action_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assistant_action_tenant_id_question_id_fkey"
      columns: ["tenant_id","question_id"]
isOneToOne: false
      referencedRelation: "assistant_question"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"assistant_conversation": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"tenant_id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"tenant_id": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"tenant_id"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_conversation_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_question": {
                  Row: {
                    "answer": string | null,"conversation_id": string | null,"created_at": string,"created_by": string | null,"duration_ms": number | null,"id": string,"input_tokens": number | null,"model": string | null,"outcome": string,"output_tokens": number | null,"question": string,"tenant_id": string,"tools": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_ms"?: number | null,"id"?: string,"input_tokens"?: number | null,"model"?: string | null,"outcome": string,"output_tokens"?: number | null,"question": string,"tenant_id": string,"tools"?: NonNullable<Json>
                  }
                  Update: {
                    "answer"?: string | null,"conversation_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_ms"?: number | null,"id"?: string,"input_tokens"?: number | null,"model"?: string | null,"outcome"?: string,"output_tokens"?: number | null,"question"?: string,"tenant_id"?: string,"tools"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_question_tenant_id_conversation_id_fkey"
      columns: ["tenant_id","conversation_id"]
isOneToOne: false
      referencedRelation: "assistant_conversation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "assistant_question_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_event": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"created_at": string,"created_by": string | null,"entity_id": string,"entity_type": string,"id": string,"occurred_at": string,"reason": string | null,"source": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"created_by"?: string | null,"entity_id": string,"entity_type": string,"id"?: string,"occurred_at"?: string,"reason"?: string | null,"source": string,"tenant_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"created_at"?: string,"created_by"?: string | null,"entity_id"?: string,"entity_type"?: string,"id"?: string,"occurred_at"?: string,"reason"?: string | null,"source"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_event_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"books_setting": {
                  Row: {
                    "accounting_system": string,"address": string | null,"bank_account_name": string | null,"bank_account_number": string | null,"bank_name": string | null,"bank_sort_code": string | null,"company_number": string | null,"created_at": string,"created_by": string | null,"credits_account_code": string,"email": string | null,"id": string,"invoice_note": string | null,"legal_name": string,"payment_terms_days": number,"quote_valid_days": number,"sales_account_code": string,"tenant_id": string,"updated_at": string,"updated_by": string | null,"vat_number": string | null,"vat_registered": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "accounting_system"?: string,"address"?: string | null,"bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"bank_sort_code"?: string | null,"company_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits_account_code"?: string,"email"?: string | null,"id"?: string,"invoice_note"?: string | null,"legal_name"?: string,"payment_terms_days"?: number,"quote_valid_days"?: number,"sales_account_code"?: string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"vat_number"?: string | null,"vat_registered"?: boolean
                  }
                  Update: {
                    "accounting_system"?: string,"address"?: string | null,"bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"bank_sort_code"?: string | null,"company_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits_account_code"?: string,"email"?: string | null,"id"?: string,"invoice_note"?: string | null,"legal_name"?: string,"payment_terms_days"?: number,"quote_valid_days"?: number,"sales_account_code"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"vat_number"?: string | null,"vat_registered"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "books_setting_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"books_sync": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"external_id": string | null,"id": string,"method": string,"record_id": string,"record_type": string,"system": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"external_id"?: string | null,"id"?: string,"method": string,"record_id": string,"record_type": string,"system": string,"tenant_id": string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"external_id"?: string | null,"id"?: string,"method"?: string,"record_id"?: string,"record_type"?: string,"system"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "books_sync_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"build_type": {
                  Row: {
                    "active": boolean,"ai": boolean,"base_ingots": number,"client_wording": string,"created_at": string,"created_by": string | null,"id": string,"key": string,"min_score": number,"min_systems": number,"name": string,"per_step_ingots": number,"per_system_ingots": number,"saving_share": number | null,"sort": number,"tenant_id": string,"updated_at": string,"updated_by": string | null,"work_types": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"ai"?: boolean,"base_ingots": number,"client_wording": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"key": string,"min_score"?: number,"min_systems"?: number,"name": string,"per_step_ingots"?: number,"per_system_ingots"?: number,"saving_share"?: number | null,"sort": number,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"work_types"?: (string)[]
                  }
                  Update: {
                    "active"?: boolean,"ai"?: boolean,"base_ingots"?: number,"client_wording"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"key"?: string,"min_score"?: number,"min_systems"?: number,"name"?: string,"per_step_ingots"?: number,"per_system_ingots"?: number,"saving_share"?: number | null,"sort"?: number,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"work_types"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "build_type_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign": {
                  Row: {
                    "body": string,"consent_only": boolean,"created_at": string,"created_by": string | null,"finished_at": string | null,"id": string,"list_id": string | null,"name": string,"preheader": string | null,"queued_at": string | null,"queued_by": string | null,"status": string,"subject": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"consent_only"?: boolean,"created_at"?: string,"created_by"?: string | null,"finished_at"?: string | null,"id"?: string,"list_id"?: string | null,"name": string,"preheader"?: string | null,"queued_at"?: string | null,"queued_by"?: string | null,"status"?: string,"subject": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"consent_only"?: boolean,"created_at"?: string,"created_by"?: string | null,"finished_at"?: string | null,"id"?: string,"list_id"?: string | null,"name"?: string,"preheader"?: string | null,"queued_at"?: string | null,"queued_by"?: string | null,"status"?: string,"subject"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_tenant_id_list_id_fkey"
      columns: ["tenant_id","list_id"]
isOneToOne: false
      referencedRelation: "mailing_list"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"campaign_message": {
                  Row: {
                    "campaign_id": string,"claimed_at": string | null,"click_count": number,"contact_id": string,"created_at": string,"created_by": string | null,"delivered_at": string | null,"email": string,"error": string | null,"first_clicked_at": string | null,"first_opened_at": string | null,"id": string,"open_count": number,"provider_id": string | null,"replied_at": string | null,"sent_at": string | null,"status": string,"tenant_id": string,"token": string,"unsubscribed_at": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"claimed_at"?: string | null,"click_count"?: number,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"email": string,"error"?: string | null,"first_clicked_at"?: string | null,"first_opened_at"?: string | null,"id"?: string,"open_count"?: number,"provider_id"?: string | null,"replied_at"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id": string,"token": string,"unsubscribed_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"claimed_at"?: string | null,"click_count"?: number,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"delivered_at"?: string | null,"email"?: string,"error"?: string | null,"first_clicked_at"?: string | null,"first_opened_at"?: string | null,"id"?: string,"open_count"?: number,"provider_id"?: string | null,"replied_at"?: string | null,"sent_at"?: string | null,"status"?: string,"tenant_id"?: string,"token"?: string,"unsubscribed_at"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_message_tenant_id_campaign_id_fkey"
      columns: ["tenant_id","campaign_id"]
isOneToOne: false
      referencedRelation: "campaign"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "campaign_message_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "campaign_message_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"client_compliance_item": {
                  Row: {
                    "area": string | null,"created_at": string,"created_by": string | null,"due_on": string | null,"engagement_id": string | null,"id": string,"note": string | null,"organisation_id": string,"owner_name": string | null,"rag": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "area"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"engagement_id"?: string | null,"id"?: string,"note"?: string | null,"organisation_id": string,"owner_name"?: string | null,"rag"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "area"?: string | null,"created_at"?: string,"created_by"?: string | null,"due_on"?: string | null,"engagement_id"?: string | null,"id"?: string,"note"?: string | null,"organisation_id"?: string,"owner_name"?: string | null,"rag"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_compliance_item_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "client_compliance_item_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_compliance_item_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"client_process": {
                  Row: {
                    "cost_per_hour_gbp": number | null,"created_at": string,"created_by": string | null,"description": string | null,"document_url": string | null,"engagement_id": string | null,"hours_per_month": number | null,"id": string,"map_saving_gbp_year": number | null,"map_saving_hours_month": number | null,"map_waste_gbp_year": number | null,"name": string,"organisation_id": string,"owner_name": string | null,"status": string,"tenant_id": string,"updated_at": string,"updated_by": string | null,"waste_percent": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_per_hour_gbp"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"document_url"?: string | null,"engagement_id"?: string | null,"hours_per_month"?: number | null,"id"?: string,"map_saving_gbp_year"?: number | null,"map_saving_hours_month"?: number | null,"map_waste_gbp_year"?: number | null,"name": string,"organisation_id": string,"owner_name"?: string | null,"status"?: string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"waste_percent"?: number | null
                  }
                  Update: {
                    "cost_per_hour_gbp"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"document_url"?: string | null,"engagement_id"?: string | null,"hours_per_month"?: number | null,"id"?: string,"map_saving_gbp_year"?: number | null,"map_saving_hours_month"?: number | null,"map_waste_gbp_year"?: number | null,"name"?: string,"organisation_id"?: string,"owner_name"?: string | null,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"waste_percent"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_process_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "client_process_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_process_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"contact": {
                  Row: {
                    "archived_at": string | null,"consent_note": string | null,"created_at": string,"created_by": string | null,"do_not_contact": boolean,"email": string | null,"email_bounced_at": string | null,"email_opt_out_at": string | null,"first_name": string,"id": string,"job_title": string | null,"last_name": string,"lawful_basis": string,"linkedin_url": string | null,"mobile": string | null,"organisation_id": string | null,"phone": string | null,"source": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"consent_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"do_not_contact"?: boolean,"email"?: string | null,"email_bounced_at"?: string | null,"email_opt_out_at"?: string | null,"first_name": string,"id"?: string,"job_title"?: string | null,"last_name": string,"lawful_basis"?: string,"linkedin_url"?: string | null,"mobile"?: string | null,"organisation_id"?: string | null,"phone"?: string | null,"source"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"consent_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"do_not_contact"?: boolean,"email"?: string | null,"email_bounced_at"?: string | null,"email_opt_out_at"?: string | null,"first_name"?: string,"id"?: string,"job_title"?: string | null,"last_name"?: string,"lawful_basis"?: string,"linkedin_url"?: string | null,"mobile"?: string | null,"organisation_id"?: string | null,"phone"?: string | null,"source"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contact_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"credit_ledger": {
                  Row: {
                    "amount_gbp": number | null,"created_at": string,"created_by": string | null,"credits": number,"engagement_id": string | null,"expires_on": string | null,"id": string,"invoice_id": string | null,"kind": string,"note": string | null,"occurred_on": string,"organisation_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_gbp"?: number | null,"created_at"?: string,"created_by"?: string | null,"credits": number,"engagement_id"?: string | null,"expires_on"?: string | null,"id"?: string,"invoice_id"?: string | null,"kind": string,"note"?: string | null,"occurred_on": string,"organisation_id": string,"tenant_id": string
                  }
                  Update: {
                    "amount_gbp"?: number | null,"created_at"?: string,"created_by"?: string | null,"credits"?: number,"engagement_id"?: string | null,"expires_on"?: string | null,"id"?: string,"invoice_id"?: string | null,"kind"?: string,"note"?: string | null,"occurred_on"?: string,"organisation_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_ledger_invoice_fkey"
      columns: ["tenant_id","invoice_id"]
isOneToOne: false
      referencedRelation: "sales_document"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "credit_ledger_invoice_fkey"
      columns: ["tenant_id","invoice_id"]
isOneToOne: false
      referencedRelation: "sales_document_total"
      referencedColumns: ["tenant_id","document_id"]
    },{
      foreignKeyName: "credit_ledger_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "credit_ledger_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_ledger_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"deal": {
                  Row: {
                    "archived_at": string | null,"closed_on": string | null,"contact_id": string | null,"created_at": string,"created_by": string | null,"engagement_id": string | null,"enquiry_id": string | null,"expected_close": string | null,"id": string,"lost_reason": string | null,"next_step": string | null,"next_step_on": string | null,"notes": string | null,"organisation_id": string,"owner_id": string | null,"probability": number | null,"stage": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null,"value_gbp": number
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"closed_on"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"engagement_id"?: string | null,"enquiry_id"?: string | null,"expected_close"?: string | null,"id"?: string,"lost_reason"?: string | null,"next_step"?: string | null,"next_step_on"?: string | null,"notes"?: string | null,"organisation_id": string,"owner_id"?: string | null,"probability"?: number | null,"stage"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp"?: number
                  }
                  Update: {
                    "archived_at"?: string | null,"closed_on"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"engagement_id"?: string | null,"enquiry_id"?: string | null,"expected_close"?: string | null,"id"?: string,"lost_reason"?: string | null,"next_step"?: string | null,"next_step_on"?: string | null,"notes"?: string | null,"organisation_id"?: string,"owner_id"?: string | null,"probability"?: number | null,"stage"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "deal_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "deal_tenant_id_enquiry_id_fkey"
      columns: ["tenant_id","enquiry_id"]
isOneToOne: false
      referencedRelation: "enquiry"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "deal_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deal_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "deal_tenant_id_owner_id_fkey"
      columns: ["tenant_id","owner_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"diary_entry": {
                  Row: {
                    "all_day": boolean,"contact_id": string | null,"created_at": string,"created_by": string | null,"details": string | null,"done_at": string | null,"ends_at": string | null,"engagement_id": string | null,"id": string,"kind": string,"location": string | null,"organisation_id": string | null,"starts_at": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"details"?: string | null,"done_at"?: string | null,"ends_at"?: string | null,"engagement_id"?: string | null,"id"?: string,"kind": string,"location"?: string | null,"organisation_id"?: string | null,"starts_at": string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "all_day"?: boolean,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"details"?: string | null,"done_at"?: string | null,"ends_at"?: string | null,"engagement_id"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"organisation_id"?: string | null,"starts_at"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "diary_entry_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "diary_entry_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "diary_entry_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "diary_entry_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"discovery_answer": {
                  Row: {
                    "body": string,"category": string,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"question_id": string | null,"score": number | null,"session_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"category": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"question_id"?: string | null,"score"?: number | null,"session_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"question_id"?: string | null,"score"?: number | null,"session_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_answer_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_answer_tenant_id_question_id_fkey"
      columns: ["tenant_id","question_id"]
isOneToOne: false
      referencedRelation: "discovery_question"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "discovery_answer_tenant_id_session_id_fkey"
      columns: ["tenant_id","session_id"]
isOneToOne: false
      referencedRelation: "discovery_session"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"discovery_question": {
                  Row: {
                    "active": boolean,"body": string,"category": string,"created_at": string,"created_by": string | null,"guidance": string | null,"id": string,"sort_order": number,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"body": string,"category": string,"created_at"?: string,"created_by"?: string | null,"guidance"?: string | null,"id"?: string,"sort_order"?: number,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "active"?: boolean,"body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"guidance"?: string | null,"id"?: string,"sort_order"?: number,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_question_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"discovery_session": {
                  Row: {
                    "created_at": string,"created_by": string | null,"engagement_id": string | null,"held_on": string,"id": string,"notes": string | null,"organisation_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id"?: string | null,"held_on": string,"id"?: string,"notes"?: string | null,"organisation_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id"?: string | null,"held_on"?: string,"id"?: string,"notes"?: string | null,"organisation_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_session_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "discovery_session_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_session_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"email_event": {
                  Row: {
                    "campaign_id": string,"contact_id": string,"created_at": string,"created_by": string | null,"detail": string | null,"id": string,"kind": string,"message_id": string,"occurred_at": string,"provider_event_id": string | null,"tenant_id": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"detail"?: string | null,"id"?: string,"kind": string,"message_id": string,"occurred_at"?: string,"provider_event_id"?: string | null,"tenant_id": string,"url"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"detail"?: string | null,"id"?: string,"kind"?: string,"message_id"?: string,"occurred_at"?: string,"provider_event_id"?: string | null,"tenant_id"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_event_tenant_id_campaign_id_fkey"
      columns: ["tenant_id","campaign_id"]
isOneToOne: false
      referencedRelation: "campaign"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_event_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_event_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_event_tenant_id_message_id_fkey"
      columns: ["tenant_id","message_id"]
isOneToOne: false
      referencedRelation: "campaign_message"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"email_reply": {
                  Row: {
                    "body_text": string | null,"campaign_id": string,"contact_id": string,"created_at": string,"created_by": string | null,"forward_error": string | null,"forwarded_at": string | null,"from_email": string,"id": string,"message_id": string,"provider_id": string,"received_at": string,"subject": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body_text"?: string | null,"campaign_id": string,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"forward_error"?: string | null,"forwarded_at"?: string | null,"from_email": string,"id"?: string,"message_id": string,"provider_id": string,"received_at"?: string,"subject"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body_text"?: string | null,"campaign_id"?: string,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"forward_error"?: string | null,"forwarded_at"?: string | null,"from_email"?: string,"id"?: string,"message_id"?: string,"provider_id"?: string,"received_at"?: string,"subject"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_reply_tenant_id_campaign_id_fkey"
      columns: ["tenant_id","campaign_id"]
isOneToOne: false
      referencedRelation: "campaign"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_reply_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "email_reply_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "email_reply_tenant_id_message_id_fkey"
      columns: ["tenant_id","message_id"]
isOneToOne: false
      referencedRelation: "campaign_message"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"email_setting": {
                  Row: {
                    "created_at": string,"created_by": string | null,"footer_text": string | null,"forward_replies_to": string | null,"from_email": string | null,"from_name": string,"id": string,"reply_domain": string | null,"sending_on": boolean,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"footer_text"?: string | null,"forward_replies_to"?: string | null,"from_email"?: string | null,"from_name"?: string,"id"?: string,"reply_domain"?: string | null,"sending_on"?: boolean,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"footer_text"?: string | null,"forward_replies_to"?: string | null,"from_email"?: string | null,"from_name"?: string,"id"?: string,"reply_domain"?: string | null,"sending_on"?: boolean,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_setting_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"engagement": {
                  Row: {
                    "archived_at": string | null,"billing_mode": string,"created_at": string,"created_by": string | null,"end_date": string | null,"folder_url": string | null,"id": string,"lead_contact_id": string | null,"organisation_id": string,"ref": string,"start_date": string | null,"status": string,"summary": string | null,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null,"value_gbp": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"billing_mode"?: string,"created_at"?: string,"created_by"?: string | null,"end_date"?: string | null,"folder_url"?: string | null,"id"?: string,"lead_contact_id"?: string | null,"organisation_id": string,"ref": string,"start_date"?: string | null,"status"?: string,"summary"?: string | null,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp"?: number | null
                  }
                  Update: {
                    "archived_at"?: string | null,"billing_mode"?: string,"created_at"?: string,"created_by"?: string | null,"end_date"?: string | null,"folder_url"?: string | null,"id"?: string,"lead_contact_id"?: string | null,"organisation_id"?: string,"ref"?: string,"start_date"?: string | null,"status"?: string,"summary"?: string | null,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"value_gbp"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "engagement_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagement_tenant_id_lead_contact_id_fkey"
      columns: ["tenant_id","lead_contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "engagement_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"engagement_contact": {
                  Row: {
                    "contact_id": string,"created_at": string,"created_by": string | null,"engagement_id": string,"id": string,"role": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id": string,"created_at"?: string,"created_by"?: string | null,"engagement_id": string,"id"?: string,"role"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"engagement_id"?: string,"id"?: string,"role"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "engagement_contact_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "engagement_contact_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "engagement_contact_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"engagement_gate_check": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"engagement_id": string,"gate_item_id": string | null,"id": string,"note": string | null,"stage_id": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"engagement_id": string,"gate_item_id"?: string | null,"id"?: string,"note"?: string | null,"stage_id"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"engagement_id"?: string,"gate_item_id"?: string | null,"id"?: string,"note"?: string | null,"stage_id"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "engagement_gate_check_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "engagement_gate_check_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "engagement_gate_check_tenant_id_gate_item_id_fkey"
      columns: ["tenant_id","gate_item_id"]
isOneToOne: false
      referencedRelation: "framework_gate_item"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "engagement_gate_check_tenant_id_stage_id_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "framework_stage"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"enquiry": {
                  Row: {
                    "alert_error": string | null,"alerted_email_at": string | null,"alerted_whatsapp_at": string | null,"business_size": string | null,"company": string | null,"contact_id": string | null,"created_at": string,"created_by": string | null,"email": string,"id": string,"message": string,"name": string,"received_at": string,"source": string,"status": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_error"?: string | null,"alerted_email_at"?: string | null,"alerted_whatsapp_at"?: string | null,"business_size"?: string | null,"company"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"id"?: string,"message": string,"name": string,"received_at"?: string,"source"?: string,"status"?: string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "alert_error"?: string | null,"alerted_email_at"?: string | null,"alerted_whatsapp_at"?: string | null,"business_size"?: string | null,"company"?: string | null,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"id"?: string,"message"?: string,"name"?: string,"received_at"?: string,"source"?: string,"status"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "enquiry_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "enquiry_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"expense": {
                  Row: {
                    "category_id": string,"created_at": string,"created_by": string | null,"description": string,"engagement_id": string | null,"id": string,"net": number,"paid_by": string,"receipt_url": string | null,"rechargeable": boolean,"spent_on": string,"supplier": string,"tenant_id": string,"total": number | null,"updated_at": string,"updated_by": string | null,"vat": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"created_by"?: string | null,"description": string,"engagement_id"?: string | null,"id"?: string,"net": number,"paid_by"?: string,"receipt_url"?: string | null,"rechargeable"?: boolean,"spent_on": string,"supplier": string,"tenant_id": string,"total"?: never,"updated_at"?: string,"updated_by"?: string | null,"vat"?: number
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string,"engagement_id"?: string | null,"id"?: string,"net"?: number,"paid_by"?: string,"receipt_url"?: string | null,"rechargeable"?: boolean,"spent_on"?: string,"supplier"?: string,"tenant_id"?: string,"total"?: never,"updated_at"?: string,"updated_by"?: string | null,"vat"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_tenant_id_category_id_fkey"
      columns: ["tenant_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_category"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "expense_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "expense_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"expense_category": {
                  Row: {
                    "account_code": string,"archived": boolean,"created_at": string,"created_by": string | null,"id": string,"name": string,"pl_group": string,"sort_order": number,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_code": string,"archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"pl_group"?: string,"sort_order"?: number,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account_code"?: string,"archived"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"pl_group"?: string,"sort_order"?: number,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expense_category_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"framework_gate_item": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"credits": number,"duration_days": number,"id": string,"sort_order": number,"stage_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"id"?: string,"sort_order"?: number,"stage_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"id"?: string,"sort_order"?: number,"stage_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "framework_gate_item_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "framework_gate_item_tenant_id_stage_id_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "framework_stage"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"framework_setting": {
                  Row: {
                    "created_at": string,"created_by": string | null,"credit_expiry_months": number,"credit_name": string,"credit_value_gbp": number,"credits_per_hour": number,"default_credit_unit": number,"id": string,"low_balance_percent": number,"map_shortlist_threshold": number,"name": string,"rec_bigger_build_months": number,"rec_quick_win_months": number,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"credit_expiry_months"?: number,"credit_name"?: string,"credit_value_gbp"?: number,"credits_per_hour"?: number,"default_credit_unit"?: number,"id"?: string,"low_balance_percent"?: number,"map_shortlist_threshold"?: number,"name"?: string,"rec_bigger_build_months"?: number,"rec_quick_win_months"?: number,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"credit_expiry_months"?: number,"credit_name"?: string,"credit_value_gbp"?: number,"credits_per_hour"?: number,"default_credit_unit"?: number,"id"?: string,"low_balance_percent"?: number,"map_shortlist_threshold"?: number,"name"?: string,"rec_bigger_build_months"?: number,"rec_quick_win_months"?: number,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "framework_setting_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"framework_stage": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"position": number,"starts_with_previous": boolean,"summary": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"position": number,"starts_with_previous"?: boolean,"summary"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"position"?: number,"starts_with_previous"?: boolean,"summary"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "framework_stage_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"framework_task_template": {
                  Row: {
                    "created_at": string,"created_by": string | null,"credits": number,"duration_days": number,"id": string,"name": string,"sort_order": number,"stage_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"id"?: string,"name": string,"sort_order"?: number,"stage_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"id"?: string,"name"?: string,"sort_order"?: number,"stage_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "framework_task_template_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "framework_task_template_tenant_id_stage_id_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "framework_stage"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"gate_signoff": {
                  Row: {
                    "created_at": string,"created_by": string | null,"engagement_id": string,"id": string,"kind": string,"note": string | null,"portal_access_id": string,"seq": number,"signed_name": string,"stage_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id": string,"id"?: string,"kind": string,"note"?: string | null,"portal_access_id": string,"seq"?: never,"signed_name": string,"stage_id": string,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"portal_access_id"?: string,"seq"?: never,"signed_name"?: string,"stage_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gate_signoff_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "gate_signoff_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gate_signoff_tenant_id_portal_access_id_fkey"
      columns: ["tenant_id","portal_access_id"]
isOneToOne: false
      referencedRelation: "portal_access"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "gate_signoff_tenant_id_stage_id_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "framework_stage"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"mailing_list": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "mailing_list_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"mailing_list_member": {
                  Row: {
                    "contact_id": string,"created_at": string,"created_by": string | null,"id": string,"list_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"list_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"list_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "mailing_list_member_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "mailing_list_member_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mailing_list_member_tenant_id_list_id_fkey"
      columns: ["tenant_id","list_id"]
isOneToOne: false
      referencedRelation: "mailing_list"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"map_branch": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"label": string,"map_id": string,"share": number,"sort": number,"step_id": string,"tenant_id": string,"to_step_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"label": string,"map_id": string,"share": number,"sort"?: number,"step_id": string,"tenant_id": string,"to_step_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"label"?: string,"map_id"?: string,"share"?: number,"sort"?: number,"step_id"?: string,"tenant_id"?: string,"to_step_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_branch_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_branch_tenant_id_map_id_step_id_fkey"
      columns: ["tenant_id","map_id","step_id"]
isOneToOne: false
      referencedRelation: "map_step"
      referencedColumns: ["tenant_id","map_id","id"]
    },{
      foreignKeyName: "map_branch_tenant_id_map_id_to_step_id_fkey"
      columns: ["tenant_id","map_id","to_step_id"]
isOneToOne: false
      referencedRelation: "map_step"
      referencedColumns: ["tenant_id","map_id","id"]
    }
                  ]
                },"map_comment": {
                  Row: {
                    "body": string,"by_email": string,"created_at": string,"created_by": string | null,"id": string,"map_id": string,"step_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"by_email": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"map_id": string,"step_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "body"?: string,"by_email"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"map_id"?: string,"step_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_comment_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_comment_tenant_id_map_id_fkey"
      columns: ["tenant_id","map_id"]
isOneToOne: false
      referencedRelation: "process_map"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "map_comment_tenant_id_map_id_step_id_fkey"
      columns: ["tenant_id","map_id","step_id"]
isOneToOne: false
      referencedRelation: "map_step"
      referencedColumns: ["tenant_id","map_id","id"]
    }
                  ]
                },"map_lane": {
                  Row: {
                    "created_at": string,"created_by": string | null,"hourly_cost": number,"id": string,"kind": string,"map_id": string,"name": string,"sort": number,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"hourly_cost"?: number,"id"?: string,"kind"?: string,"map_id": string,"name": string,"sort": number,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"hourly_cost"?: number,"id"?: string,"kind"?: string,"map_id"?: string,"name"?: string,"sort"?: number,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_lane_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_lane_tenant_id_map_id_fkey"
      columns: ["tenant_id","map_id"]
isOneToOne: false
      referencedRelation: "process_map"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"map_signoff": {
                  Row: {
                    "by_email": string,"created_at": string,"created_by": string | null,"id": string,"map_id": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "by_email": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"map_id": string,"tenant_id": string
                  }
                  Update: {
                    "by_email"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"map_id"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_signoff_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_signoff_tenant_id_map_id_fkey"
      columns: ["tenant_id","map_id"]
isOneToOne: false
      referencedRelation: "process_map"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"map_step": {
                  Row: {
                    "auto_digital": number | null,"auto_repetitive": number | null,"auto_rules": number | null,"auto_volume": number | null,"copied_from_step": string | null,"created_at": string,"created_by": string | null,"hourly_cost": number | null,"id": string,"kind": string,"lane_id": string,"map_id": string,"measured": boolean,"name": string,"pain": string | null,"per_month": number,"personal_data": boolean,"sort": number,"source_quote": string | null,"systems": (string)[],"tenant_id": string,"touch_minutes": number,"updated_at": string,"updated_by": string | null,"value": string,"wait_minutes": number,"waste_share": number | null,"wastes": (string)[],"work_type": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_digital"?: number | null,"auto_repetitive"?: number | null,"auto_rules"?: number | null,"auto_volume"?: number | null,"copied_from_step"?: string | null,"created_at"?: string,"created_by"?: string | null,"hourly_cost"?: number | null,"id"?: string,"kind": string,"lane_id": string,"map_id": string,"measured"?: boolean,"name": string,"pain"?: string | null,"per_month"?: number,"personal_data"?: boolean,"sort": number,"source_quote"?: string | null,"systems"?: (string)[],"tenant_id": string,"touch_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null,"value"?: string,"wait_minutes"?: number,"waste_share"?: number | null,"wastes"?: (string)[],"work_type"?: string | null
                  }
                  Update: {
                    "auto_digital"?: number | null,"auto_repetitive"?: number | null,"auto_rules"?: number | null,"auto_volume"?: number | null,"copied_from_step"?: string | null,"created_at"?: string,"created_by"?: string | null,"hourly_cost"?: number | null,"id"?: string,"kind"?: string,"lane_id"?: string,"map_id"?: string,"measured"?: boolean,"name"?: string,"pain"?: string | null,"per_month"?: number,"personal_data"?: boolean,"sort"?: number,"source_quote"?: string | null,"systems"?: (string)[],"tenant_id"?: string,"touch_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null,"value"?: string,"wait_minutes"?: number,"waste_share"?: number | null,"wastes"?: (string)[],"work_type"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "map_step_tenant_id_copied_from_step_fkey"
      columns: ["tenant_id","copied_from_step"]
isOneToOne: false
      referencedRelation: "map_step"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "map_step_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "map_step_tenant_id_map_id_fkey"
      columns: ["tenant_id","map_id"]
isOneToOne: false
      referencedRelation: "process_map"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "map_step_tenant_id_map_id_lane_id_fkey"
      columns: ["tenant_id","map_id","lane_id"]
isOneToOne: false
      referencedRelation: "map_lane"
      referencedColumns: ["tenant_id","map_id","id"]
    }
                  ]
                },"marketing_item": {
                  Row: {
                    "campaign_id": string | null,"channel": string | null,"created_at": string,"created_by": string | null,"depends_on": (string)[],"done_on": string | null,"due_on": string | null,"id": string,"kind": string,"link_url": string | null,"notes": string | null,"owner_id": string | null,"owner_name": string | null,"plan_id": string,"ref": string,"start_on": string | null,"status": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null,"workstream": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id"?: string | null,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"depends_on"?: (string)[],"done_on"?: string | null,"due_on"?: string | null,"id"?: string,"kind"?: string,"link_url"?: string | null,"notes"?: string | null,"owner_id"?: string | null,"owner_name"?: string | null,"plan_id": string,"ref": string,"start_on"?: string | null,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null,"workstream"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string | null,"channel"?: string | null,"created_at"?: string,"created_by"?: string | null,"depends_on"?: (string)[],"done_on"?: string | null,"due_on"?: string | null,"id"?: string,"kind"?: string,"link_url"?: string | null,"notes"?: string | null,"owner_id"?: string | null,"owner_name"?: string | null,"plan_id"?: string,"ref"?: string,"start_on"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"workstream"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "marketing_item_tenant_id_campaign_id_fkey"
      columns: ["tenant_id","campaign_id"]
isOneToOne: false
      referencedRelation: "campaign"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "marketing_item_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "marketing_item_tenant_id_owner_id_fkey"
      columns: ["tenant_id","owner_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "marketing_item_tenant_id_plan_id_fkey"
      columns: ["tenant_id","plan_id"]
isOneToOne: false
      referencedRelation: "marketing_plan"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"marketing_plan": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"ends_on": string | null,"id": string,"name": string,"starts_on": string | null,"summary": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on"?: string | null,"id"?: string,"name": string,"starts_on"?: string | null,"summary"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on"?: string | null,"id"?: string,"name"?: string,"starts_on"?: string | null,"summary"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "marketing_plan_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"module_access": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"level": string,"module": string,"reason": string | null,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"level": string,"module": string,"reason"?: string | null,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"level"?: string,"module"?: string,"reason"?: string | null,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "module_access_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "module_access_tenant_id_user_id_fkey"
      columns: ["tenant_id","user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"non_working_day": {
                  Row: {
                    "created_at": string,"created_by": string | null,"day": string,"id": string,"name": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"day": string,"id"?: string,"name": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"day"?: string,"id"?: string,"name"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "non_working_day_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"note": {
                  Row: {
                    "body": string,"contact_id": string | null,"created_at": string,"created_by": string | null,"diary_entry_id": string | null,"engagement_id": string | null,"id": string,"organisation_id": string | null,"programme_task_id": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"diary_entry_id"?: string | null,"engagement_id"?: string | null,"id"?: string,"organisation_id"?: string | null,"programme_task_id"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"diary_entry_id"?: string | null,"engagement_id"?: string | null,"id"?: string,"organisation_id"?: string | null,"programme_task_id"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_diary_entry_fkey"
      columns: ["tenant_id","diary_entry_id"]
isOneToOne: false
      referencedRelation: "diary_entry"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "note_programme_task_fkey"
      columns: ["tenant_id","programme_task_id"]
isOneToOne: false
      referencedRelation: "programme_task"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "note_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "note_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "note_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "note_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"organisation": {
                  Row: {
                    "address": string | null,"archived_at": string | null,"company_number": string | null,"created_at": string,"created_by": string | null,"credit_unit": number | null,"email": string | null,"folder_url": string | null,"id": string,"kind": string,"name": string,"phone": string | null,"postcode": string | null,"sector": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"archived_at"?: string | null,"company_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_unit"?: number | null,"email"?: string | null,"folder_url"?: string | null,"id"?: string,"kind"?: string,"name": string,"phone"?: string | null,"postcode"?: string | null,"sector"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"archived_at"?: string | null,"company_number"?: string | null,"created_at"?: string,"created_by"?: string | null,"credit_unit"?: number | null,"email"?: string | null,"folder_url"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"phone"?: string | null,"postcode"?: string | null,"sector"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_document": {
                  Row: {
                    "content_type": string,"created_at": string,"created_by": string | null,"file_name": string,"id": string,"programme_task_id": string,"size_bytes": number,"storage_path": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content_type": string,"created_at"?: string,"created_by"?: string | null,"file_name": string,"id"?: string,"programme_task_id": string,"size_bytes": number,"storage_path": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "content_type"?: string,"created_at"?: string,"created_by"?: string | null,"file_name"?: string,"id"?: string,"programme_task_id"?: string,"size_bytes"?: number,"storage_path"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_document_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "plan_document_tenant_id_programme_task_id_fkey"
      columns: ["tenant_id","programme_task_id"]
isOneToOne: false
      referencedRelation: "programme_task"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"portal_access": {
                  Row: {
                    "account_ready_at": string | null,"contact_id": string,"created_at": string,"created_by": string | null,"email": string,"id": string,"organisation_id": string,"revoked_at": string | null,"revoked_by": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_ready_at"?: string | null,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"email": string,"id"?: string,"organisation_id": string,"revoked_at"?: string | null,"revoked_by"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account_ready_at"?: string | null,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"email"?: string,"id"?: string,"organisation_id"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "portal_access_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "portal_access_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "portal_access_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"process_map": {
                  Row: {
                    "copied_from": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": string,"process_id": string,"published_on": string | null,"status": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "copied_from"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"process_id": string,"published_on"?: string | null,"status"?: string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "copied_from"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"process_id"?: string,"published_on"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "process_map_tenant_id_copied_from_fkey"
      columns: ["tenant_id","copied_from"]
isOneToOne: false
      referencedRelation: "process_map"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "process_map_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "process_map_tenant_id_process_id_fkey"
      columns: ["tenant_id","process_id"]
isOneToOne: false
      referencedRelation: "client_process"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"programme_link": {
                  Row: {
                    "created_at": string,"created_by": string | null,"engagement_id": string,"id": string,"lag_days": number,"predecessor_id": string,"successor_id": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id": string,"id"?: string,"lag_days"?: number,"predecessor_id": string,"successor_id": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"engagement_id"?: string,"id"?: string,"lag_days"?: number,"predecessor_id"?: string,"successor_id"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "programme_link_tenant_id_engagement_id_predecessor_id_fkey"
      columns: ["tenant_id","engagement_id","predecessor_id"]
isOneToOne: false
      referencedRelation: "programme_task"
      referencedColumns: ["tenant_id","engagement_id","id"]
    },{
      foreignKeyName: "programme_link_tenant_id_engagement_id_successor_id_fkey"
      columns: ["tenant_id","engagement_id","successor_id"]
isOneToOne: false
      referencedRelation: "programme_task"
      referencedColumns: ["tenant_id","engagement_id","id"]
    },{
      foreignKeyName: "programme_link_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"programme_task": {
                  Row: {
                    "completed_on": string | null,"created_at": string,"created_by": string | null,"credits": number,"duration_days": number,"engagement_id": string,"gate_item_id": string | null,"id": string,"name": string,"notes": string | null,"owner_id": string | null,"percent_complete": number,"sort_order": number,"stage_id": string | null,"start_no_earlier_than": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"engagement_id": string,"gate_item_id"?: string | null,"id"?: string,"name": string,"notes"?: string | null,"owner_id"?: string | null,"percent_complete"?: number,"sort_order"?: number,"stage_id"?: string | null,"start_no_earlier_than"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "completed_on"?: string | null,"created_at"?: string,"created_by"?: string | null,"credits"?: number,"duration_days"?: number,"engagement_id"?: string,"gate_item_id"?: string | null,"id"?: string,"name"?: string,"notes"?: string | null,"owner_id"?: string | null,"percent_complete"?: number,"sort_order"?: number,"stage_id"?: string | null,"start_no_earlier_than"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "programme_task_gate_item_fkey"
      columns: ["tenant_id","gate_item_id"]
isOneToOne: false
      referencedRelation: "framework_gate_item"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "programme_task_stage_fkey"
      columns: ["tenant_id","stage_id"]
isOneToOne: false
      referencedRelation: "framework_stage"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "programme_task_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "programme_task_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "programme_task_tenant_id_owner_id_fkey"
      columns: ["tenant_id","owner_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"rec_dismissal": {
                  Row: {
                    "build_type": string,"created_at": string,"created_by": string | null,"id": string,"process_id": string,"reason": string,"signature": string,"step_ids": (string)[],"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "build_type": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"process_id": string,"reason": string,"signature": string,"step_ids"?: (string)[],"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "build_type"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"process_id"?: string,"reason"?: string,"signature"?: string,"step_ids"?: (string)[],"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "rec_dismissal_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rec_dismissal_tenant_id_process_id_fkey"
      columns: ["tenant_id","process_id"]
isOneToOne: false
      referencedRelation: "client_process"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"rec_snapshot": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"organisation_id": string,"signature": string,"summary": string | null,"summary_draft_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organisation_id": string,"signature": string,"summary"?: string | null,"summary_draft_id"?: string | null,"tenant_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"organisation_id"?: string,"signature"?: string,"summary"?: string | null,"summary_draft_id"?: string | null,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rec_snapshot_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rec_snapshot_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "rec_snapshot_tenant_id_summary_draft_id_fkey"
      columns: ["tenant_id","summary_draft_id"]
isOneToOne: false
      referencedRelation: "rec_summary_draft"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"rec_summary_draft": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"model": string,"organisation_id": string,"sent": NonNullable<Json>,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model": string,"organisation_id": string,"sent": NonNullable<Json>,"tenant_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model"?: string,"organisation_id"?: string,"sent"?: NonNullable<Json>,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rec_summary_draft_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "rec_summary_draft_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"role_assignment": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": string,"reason": string | null,"revokes_id": string | null,"role": string | null,"tenant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"reason"?: string | null,"revokes_id"?: string | null,"role"?: string | null,"tenant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"reason"?: string | null,"revokes_id"?: string | null,"role"?: string | null,"tenant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_assignment_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "role_assignment_tenant_id_revokes_id_fkey"
      columns: ["tenant_id","revokes_id"]
isOneToOne: false
      referencedRelation: "role_assignment"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "role_assignment_tenant_id_user_id_fkey"
      columns: ["tenant_id","user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"sales_document": {
                  Row: {
                    "contact_id": string | null,"created_at": string,"created_by": string | null,"customer_reference": string | null,"due_date": string | null,"engagement_id": string | null,"follow_up_on": string | null,"id": string,"issue_date": string | null,"kind": string,"notes": string | null,"organisation_id": string,"paid_on": string | null,"ref": string | null,"source_id": string | null,"status": string,"tenant_id": string,"title": string | null,"updated_at": string,"updated_by": string | null,"valid_until": string | null,"void_reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_reference"?: string | null,"due_date"?: string | null,"engagement_id"?: string | null,"follow_up_on"?: string | null,"id"?: string,"issue_date"?: string | null,"kind": string,"notes"?: string | null,"organisation_id": string,"paid_on"?: string | null,"ref"?: string | null,"source_id"?: string | null,"status"?: string,"tenant_id": string,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"void_reason"?: string | null
                  }
                  Update: {
                    "contact_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_reference"?: string | null,"due_date"?: string | null,"engagement_id"?: string | null,"follow_up_on"?: string | null,"id"?: string,"issue_date"?: string | null,"kind"?: string,"notes"?: string | null,"organisation_id"?: string,"paid_on"?: string | null,"ref"?: string | null,"source_id"?: string | null,"status"?: string,"tenant_id"?: string,"title"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string | null,"void_reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_document_tenant_id_contact_id_fkey"
      columns: ["tenant_id","contact_id"]
isOneToOne: false
      referencedRelation: "contact"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_document_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_document_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_document_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_document_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "sales_document"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_document_tenant_id_source_id_fkey"
      columns: ["tenant_id","source_id"]
isOneToOne: false
      referencedRelation: "sales_document_total"
      referencedColumns: ["tenant_id","document_id"]
    }
                  ]
                },"sales_line": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by": string | null,"description": string,"document_id": string,"id": string,"is_credits": boolean,"net": number | null,"position": number,"quantity": number,"service_item_id": string | null,"tenant_id": string,"unit_price": number,"updated_at": string,"updated_by": string | null,"vat": number | null,"vat_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description": string,"document_id": string,"id"?: string,"is_credits"?: boolean,"net"?: never,"position"?: number,"quantity"?: number,"service_item_id"?: string | null,"tenant_id": string,"unit_price": number,"updated_at"?: string,"updated_by"?: string | null,"vat"?: never,"vat_code"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"document_id"?: string,"id"?: string,"is_credits"?: boolean,"net"?: never,"position"?: number,"quantity"?: number,"service_item_id"?: string | null,"tenant_id"?: string,"unit_price"?: number,"updated_at"?: string,"updated_by"?: string | null,"vat"?: never,"vat_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_line_category_fkey"
      columns: ["tenant_id","category_id"]
isOneToOne: false
      referencedRelation: "expense_category"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_line_service_item_fkey"
      columns: ["tenant_id","service_item_id"]
isOneToOne: false
      referencedRelation: "service_item"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_line_tenant_id_document_id_fkey"
      columns: ["tenant_id","document_id"]
isOneToOne: false
      referencedRelation: "sales_document"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "sales_line_tenant_id_document_id_fkey"
      columns: ["tenant_id","document_id"]
isOneToOne: false
      referencedRelation: "sales_document_total"
      referencedColumns: ["tenant_id","document_id"]
    },{
      foreignKeyName: "sales_line_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"service_item": {
                  Row: {
                    "archived": boolean,"code": string,"created_at": string,"created_by": string | null,"description": string | null,"id": string,"name": string,"sort_order": number,"tenant_id": string,"unit": string | null,"unit_price": number,"updated_at": string,"updated_by": string | null,"vat_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"code": string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name": string,"sort_order"?: number,"tenant_id": string,"unit"?: string | null,"unit_price": number,"updated_at"?: string,"updated_by"?: string | null,"vat_code"?: string
                  }
                  Update: {
                    "archived"?: boolean,"code"?: string,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"name"?: string,"sort_order"?: number,"tenant_id"?: string,"unit"?: string | null,"unit_price"?: number,"updated_at"?: string,"updated_by"?: string | null,"vat_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_item_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"name": string,"slug": string,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string,"slug": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string,"slug"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                },"time_entry": {
                  Row: {
                    "billable": boolean,"created_at": string,"created_by": string | null,"engagement_id": string,"id": string,"minutes": number,"note": string | null,"task_id": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billable"?: boolean,"created_at"?: string,"created_by"?: string | null,"engagement_id": string,"id"?: string,"minutes": number,"note"?: string | null,"task_id"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"work_date": string
                  }
                  Update: {
                    "billable"?: boolean,"created_at"?: string,"created_by"?: string | null,"engagement_id"?: string,"id"?: string,"minutes"?: number,"note"?: string | null,"task_id"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "time_entry_tenant_id_engagement_id_fkey"
      columns: ["tenant_id","engagement_id"]
isOneToOne: false
      referencedRelation: "engagement"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "time_entry_tenant_id_engagement_id_task_id_fkey"
      columns: ["tenant_id","engagement_id","task_id"]
isOneToOne: false
      referencedRelation: "programme_task"
      referencedColumns: ["tenant_id","engagement_id","id"]
    },{
      foreignKeyName: "time_entry_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "time_entry_tenant_id_user_id_fkey"
      columns: ["tenant_id","user_id"]
isOneToOne: false
      referencedRelation: "app_user"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"trial_result": {
                  Row: {
                    "created_at": string,"created_by": string | null,"decision": string,"gbp_saved_month": number | null,"hours_saved_month": number | null,"id": string,"measured_on": string,"note": string | null,"opportunity_id": string | null,"organisation_id": string,"tenant_id": string,"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"decision"?: string,"gbp_saved_month"?: number | null,"hours_saved_month"?: number | null,"id"?: string,"measured_on": string,"note"?: string | null,"opportunity_id"?: string | null,"organisation_id": string,"tenant_id": string,"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"decision"?: string,"gbp_saved_month"?: number | null,"hours_saved_month"?: number | null,"id"?: string,"measured_on"?: string,"note"?: string | null,"opportunity_id"?: string | null,"organisation_id"?: string,"tenant_id"?: string,"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "trial_result_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "trial_result_tenant_id_opportunity_id_fkey"
      columns: ["tenant_id","opportunity_id"]
isOneToOne: false
      referencedRelation: "ai_opportunity"
      referencedColumns: ["tenant_id","id"]
    },{
      foreignKeyName: "trial_result_tenant_id_organisation_id_fkey"
      columns: ["tenant_id","organisation_id"]
isOneToOne: false
      referencedRelation: "organisation"
      referencedColumns: ["tenant_id","id"]
    }
                  ]
                },"weekly_report": {
                  Row: {
                    "amber": number,"created_at": string,"created_by": string | null,"email_error": string | null,"emailed_at": string | null,"emailed_to": string | null,"green": number,"id": string,"red": number,"report": NonNullable<Json>,"report_date": string,"tenant_id": string,"updated_at": string,"updated_by": string | null,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amber"?: number,"created_at"?: string,"created_by"?: string | null,"email_error"?: string | null,"emailed_at"?: string | null,"emailed_to"?: string | null,"green"?: number,"id"?: string,"red"?: number,"report": NonNullable<Json>,"report_date": string,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null,"week_start": string
                  }
                  Update: {
                    "amber"?: number,"created_at"?: string,"created_by"?: string | null,"email_error"?: string | null,"emailed_at"?: string | null,"emailed_to"?: string | null,"green"?: number,"id"?: string,"red"?: number,"report"?: NonNullable<Json>,"report_date"?: string,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "weekly_report_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "sales_document_total": {
                  Row: {
                    "credits": number | null,"document_id": string,"net": number | null,"tenant_id": string,"total": number | null,"vat": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_document_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenant"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "add_recommendation_opportunity":
{ Args: { "p_build_type": string,"p_effort": number,"p_idea": string,"p_process": string,"p_risk": number,"p_value": number }; Returns: string
                           },
"add_step_opportunity":
{ Args: { "p_step": string }; Returns: string
                           },
"assistant_apply":
{ Args: { "p_action": string }; Returns: string
                           },
"campaign_audience":
{ Args: { "p_consent_only"?: boolean,"p_list": string }; Returns: {
              "blocked": string,"contact_id": string,"email": string,"first_name": string,"last_name": string,"organisation": string
            }[]
                           },
"check_campaign_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"check_enquiry_alert_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"check_morning_digest_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"check_portal_invite_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"check_weekly_report_secret":
{ Args: { "p_secret": string }; Returns: boolean
                           },
"claim_campaign_messages":
{ Args: { "p_limit": number }; Returns: {
              "body": string,"campaign_id": string,"email": string,"first_name": string,"footer_text": string,"from_email": string,"from_name": string,"last_name": string,"message_id": string,"organisation": string,"preheader": string,"reply_domain": string,"subject": string,"tenant_id": string,"token": string
            }[]
                           },
"copy_process_map":
{ Args: { "p_map": string,"p_title": string }; Returns: string
                           },
"draft_to_be_from_recommendation":
{ Args: { "p_map": string,"p_share": number,"p_steps": (string)[],"p_title": string }; Returns: string
                           },
"map_figures":
{ Args: { "p_map": string }; Returns: Json
                           },
"my_access":
{ Args: Record<PropertyKey, never>; Returns: {
              "role": string,"tenant_id": string,"user_id": string
            }[]
                           },
"my_modules":
{ Args: Record<PropertyKey, never>; Returns: {
              "level": string,"module": string
            }[]
                           },
"portal_map_comment":
{ Args: { "p_body": string,"p_map": string,"p_step": string }; Returns: undefined
                           },
"portal_map_signoff":
{ Args: { "p_map": string }; Returns: undefined
                           },
"portal_maps":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_me":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"portal_recommendations":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_sign_gate":
{ Args: { "p_engagement": string,"p_name": string,"p_note"?: string,"p_stage": string }; Returns: undefined
                           },
"portal_view":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"portal_withdraw_gate":
{ Args: { "p_engagement": string,"p_name": string,"p_note"?: string,"p_stage": string }; Returns: undefined
                           },
"queue_campaign":
{ Args: { "p_campaign": string }; Returns: number
                           },
"record_campaign_sends":
{ Args: { "p_results": Json }; Returns: undefined
                           },
"record_email_event":
{ Args: { "p_at": string,"p_detail"?: string,"p_event_id": string,"p_kind": string,"p_provider_id": string,"p_url"?: string }; Returns: boolean
                           },
"record_email_reply":
{ Args: { "p_at": string,"p_body": string,"p_from": string,"p_provider_id": string,"p_subject": string,"p_token": string }; Returns: {
              "campaign_name": string,"contact_id": string,"contact_name": string,"forward_to": string,"from_email": string,"from_name": string,"reply_id": string
            }[]
                           },
"record_enquiry_alert":
{ Args: { "p_email_at": string,"p_error": string,"p_id": string,"p_whatsapp_at": string }; Returns: undefined
                           },
"record_reply_forward":
{ Args: { "p_error": string,"p_ok": boolean,"p_reply": string }; Returns: undefined
                           },
"record_weekly_report":
{ Args: { "p_amber": number,"p_green": number,"p_red": number,"p_report": Json,"p_report_date": string,"p_tenant": string,"p_week_start": string }; Returns: string
                           },
"record_weekly_report_email":
{ Args: { "p_emailed_at": string,"p_emailed_to": string,"p_error": string,"p_id": string }; Returns: undefined
                           },
"save_map_steps":
{ Args: { "p_lanes": Json,"p_map": string,"p_steps": Json }; Returns: undefined
                           },
"sign_in_throttle":
{ Args: { "p_keys": (string)[],"p_kind": string,"p_outcome": string,"p_token": string }; Returns: Json
                           },
"stop_campaign":
{ Args: { "p_campaign": string }; Returns: number
                           },
"submit_enquiry":
{ Args: { "p_business_size"?: string,"p_company"?: string,"p_email": string,"p_honeypot"?: string,"p_message": string,"p_name": string }; Returns: boolean
                           },
"team_access":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"email": string,"level": string,"module": string,"role": string,"user_id": string
            }[]
                           },
"unsubscribe_email":
{ Args: { "p_token": string }; Returns: boolean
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
  "public": {
          Enums: {
            
          }
        }
} as const
