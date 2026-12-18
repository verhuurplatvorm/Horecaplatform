/**
 * Handmatig geschreven types voor de fase 1-tabellen, zodat de app
 * type-veilig is zonder een live Supabase-project nodig te hebben.
 *
 * Zodra er een echt Supabase-project is gekoppeld, vervang dit bestand
 * door de gegenereerde types:
 *
 *   npx supabase gen types typescript --project-id <id> > src/lib/types/database.ts
 */

export type CompanyKind =
  | "restaurant"
  | "strandpaviljoen"
  | "beachclub"
  | "hotel"
  | "verblijfsaccommodatie"
  | "brouwerij"
  | "catering"
  | "verhuur"
  | "evenementenlocatie"
  | "centrale_beheermaatschappij"
  | "holding"
  | "overig";

export type RecipeStatus = "concept" | "goedgekeurd" | "vervallen";
export type RecipeKind = "gerecht" | "halfproduct";

export type Group = {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  price_alert_threshold_pct: number;
  foodcost_norm_pct: number;
  auto_apply_max_change_pct: number;
  default_basics_pct?: number;
}

export type LegalEntity = {
  id: string;
  group_id: string;
  name: string;
  legal_type: string | null;
  kvk_number: string | null;
  vat_number: string | null;
  is_active: boolean;
}

export type Company = {
  id: string;
  group_id: string;
  legal_entity_id: string;
  name: string;
  trade_name: string | null;
  kind: CompanyKind;
  is_seasonal: boolean;
  season_start: string | null;
  season_end: string | null;
  timezone: string;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type Location = {
  id: string;
  group_id: string;
  company_id: string;
  name: string;
  address: Record<string, unknown> | null;
  is_active: boolean;
}

export type UnitDimension = "gewicht" | "inhoud" | "aantal";

export type Unit = {
  id: string;
  key: string;
  name: string;
  dimension: UnitDimension;
  factor_to_base: number;
  is_base_unit: boolean;
  sort_order: number;
}

export type ProductPackaging = {
  id: string;
  product_id: string;
  name: string;
  quantity_in_base_unit: number;
  is_purchase_unit: boolean;
  is_default: boolean;
  sort_order: number;
}

export type Product = {
  id: string;
  group_id: string;
  name: string;
  custom_name: string | null;
  brand: string | null;
  description: string | null;
  kind: "inkoopartikel" | "verkoopartikel" | "beide";
  product_group: string | null;
  base_unit: string;
  base_unit_id: string | null;
  ean_code: string | null;
  article_number: string | null;
  allergens: string[];
  allergens_checked: boolean;
  contains_traces: string[];
  dietary_flags: Record<string, boolean>;
  nutrition_per_100: Record<string, number> | null;
  tax_rate: number | null;
  default_loss_percentage: number | null;
  preferred_supplier_id: string | null;
  /** Basisvoorraad: altijd in huis, niet op de bestellijst. */
  always_in_stock?: boolean;
  manual_price_per_base_unit: number | null;
  is_provisional: boolean;
  item_category: "food" | "verpakking" | "schoonmaak" | "keukenmateriaal" | "overig" | "onbekend";
  avg_unit_quantity: number | null;
  avg_unit_id: string | null;
  net_unit_quantity: number | null;
  product_number: number | null;
  storage_location: string | null;
  image_url: string | null;
  synonyms: string[];
  min_stock_quantity: number | null;
  reorder_quantity: number | null;
  is_active: boolean;
  /** Favoriet ingrediënt: bovenaan in de zoekvensters (migratie 0141). */
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export type Supplier = {
  id: string;
  group_id: string;
  company_id: string | null;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: { street?: string; zip?: string; city?: string } | null;
  payment_terms_days: number | null;
  delivery_days: string[] | null;
  minimum_order_amount: number | null;
  reliability_score: number | null;
  vat_number: string | null;
  kvk_number: string | null;
  iban: string | null;
  iban_verified_at: string | null;
  is_active: boolean;
  /** dag = dagprijzen, vast = vaste prijzen per periode; null = niet ingesteld (migratie 0142). */
  price_type?: "dag" | "vast" | null;
}

export type SupplierProduct = {
  id: string;
  supplier_id: string;
  product_id: string;
  company_id: string | null;
  supplier_article_code: string | null;
  packaging_description: string | null;
  packaging_unit_count: number;
  purchase_price: number;
  price_per_base_unit: number | null;
  is_contract_price: boolean;
  change_reason: string | null;
  flagged_for_review: boolean;
  valid_from: string;
  valid_to: string | null;
}

export type HalfproductFolder = {
  id: string;
  group_id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export type RecipeFolder = {
  id: string;
  group_id: string;
  name: string;
  parent_id: string | null;
  is_main: boolean;
  sort_order: number;
  created_at: string;
  /** Gearchiveerd: verborgen in het overzicht (0106). */
  is_archived?: boolean;
}

export type PackagingCorrection = {
  id: string;
  group_id: string;
  batch_id: string;
  product_id: string;
  supplier_product_id: string | null;
  supplier_id: string | null;
  kind: "technisch";
  old_packaging_unit_count: number | null;
  new_packaging_unit_count: number | null;
  old_packaging_description: string | null;
  new_packaging_description: string | null;
  old_price_per_base_unit: number | null;
  new_price_per_base_unit: number | null;
  reason: string;
  applied_by: string | null;
  applied_at: string;
};

export type WasteReason = {
  id: string;
  group_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export type ConsumptionType = "afval" | "personeelsmaaltijd";

export type WasteRegistration = {
  registration_type: ConsumptionType;
  id: string;
  group_id: string;
  company_id: string | null;
  product_id: string | null;
  recipe_id: string | null;
  quantity: number;
  unit_id: string | null;
  reason_id: string | null;
  note: string | null;
  photo_url: string | null;
  unit_cost: number | null;
  waste_value: number | null;
  registered_by: string | null;
  registered_at: string;
  corrected_at: string | null;
  corrected_by: string | null;
  is_cancelled: boolean;
}

export type RecipeImportStatus = "voorbereid" | "uitgevoerd" | "teruggedraaid";

export type RecipeImportBatch = {
  id: string;
  group_id: string;
  company_id: string | null;
  file_name: string;
  file_size: number | null;
  status: RecipeImportStatus;
  rows_total: number;
  rows_imported: number;
  rows_skipped: number;
  rows_failed: number;
  errors: unknown[];
  mappings: unknown[];
  imported_by: string | null;
  imported_at: string;
  rolled_back_at: string | null;
  rolled_back_by: string | null;
}

export type RecipeImportRecord = {
  id: string;
  batch_id: string;
  recipe_id: string | null;
  source_row: number | null;
  source_external_id: string | null;
  source_name: string | null;
  action: "aangemaakt" | "bijgewerkt" | "overgeslagen";
  source_data: Record<string, unknown> | null;
}

export type EventMenuStatus = "concept" | "definitief" | "uitgevoerd" | "vervallen";

export type EventMenuFolder = {
  id: string;
  group_id: string;
  name: string;
  sort_order: number;
  created_at: string;
};

export type EventParty = {
  id: string;
  group_id: string;
  company_id: string | null;
  name: string;
  service_date: string | null;
  notes: string | null;
  status: string;
  archived_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type EventMenu = {
  id: string;
  group_id: string;
  company_id: string | null;
  name: string;
  /** Map in het overzicht; null = "Actueel". */
  folder_id?: string | null;
  /** Gearchiveerd: niet meer in Actueel/mappen, wel in Archief. */
  archived_at?: string | null;
  /** Onderdeel van een samengestelde partij. */
  party_id?: string | null;
  party_sort?: number;
  description: string | null;
  category: string | null;
  menu_type: string | null;
  service_date: string | null;
  status: EventMenuStatus;
  pos_reference: string | null;
  notes: string | null;
  person_count: number;
  fixed_costs: number;
  desired_foodcost_pct: number | null;
  sales_price_per_person: number | null;
  vat_rate: number;
  is_template: boolean;
  /** Verkoop rekent met minimaal dit aantal personen. */
  min_persons?: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  actual_person_count?: number | null;
  actual_notes?: string | null;
  actual_recorded_at?: string | null;
  actual_recorded_by?: string | null;
}

export type EventMenuSection = {
  id: string;
  menu_id: string;
  name: string;
  sort_order: number;
  /** Gevuld = optie met eigen verkoopprijs p.p. (incl. btw). */
  option_price_pp?: number | null;
  /** Optie gekozen (niet gekozen telt nergens mee). */
  is_selected?: boolean;
}

export type EventMenuOrderMark = {
  menu_id: string;
  item_id: string;
  kind: "besteld" | "niet_in_huis" | "in_huis";
  packages: number | null;
  marked_by: string | null;
  marked_at: string;
};

export type EventMenuCharge = {
  id: string;
  menu_id: string;
  name: string;
  kind: "per_persoon" | "vast" | "staffel";
  amount: number;
  tiers: { tot: number | null; bedrag: number }[];
  vat_rate: number;
  is_selected: boolean;
  sort_order: number;
  created_at: string;
}

export type EventMenuLine = {
  id: string;
  menu_id: string;
  section_id: string | null;
  recipe_id: string | null;
  product_id: string | null;
  quantity_per_person: number;
  unit_id: string | null;
  is_fixed: boolean;
  note: string | null;
  sort_order: number;
  participation_pct?: number;
  full_containers?: boolean | null;
}

/** Rij uit get_event_menu_party_plan (migratie 0122). */
export type EventMenuPartyPlanRow = {
  line_id: string;
  recipe_id: string;
  recipe_name: string;
  section_name: string;
  container: string;
  capacity: number;
  capacity_unit: string | null;
  portion: number | null;
  quantity_per_person: number;
  participation_pct: number;
  needed: number;
  containers_exact: number;
  containers: number;
  full_containers: boolean;
  produced: number;
  last_container: number;
  difference: number;
  cost_per_container: number | null;
  total_cost: number | null;
  overproduction_cost: number | null;
  per_container: number;
  recipe_factor: number;
};

export type RecipeRevision = {
  id: string;
  recipe_id: string;
  version: number;
  snapshot: Record<string, unknown>;
  changed_by: string | null;
  changed_at: string;
  change_note: string | null;
}

export type AuditLogEntry = {
  id: number;
  group_id: string | null;
  company_id: string | null;
  table_name: string;
  record_id: string | null;
  action: "insert" | "update" | "delete";
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  changed_by: string | null;
  changed_at: string;
}

export type Recipe = {
  id: string;
  group_id: string;
  company_id: string | null;
  parent_recipe_id: string | null;
  name: string;
  category: string | null;
  halfproduct_folder_id: string | null;
  is_current_menu: boolean;
  labour_minutes_kitchen: number | null;
  labour_minutes_other: number | null;
  labour_cost_per_hour: number | null;
  production_location: string | null;
  synonyms: string[];
  preparation: string | null;
  plating_instructions: string | null;
  photo_url: string | null;
  status: RecipeStatus;
  recipe_kind: RecipeKind;
  version: number;
  is_central: boolean;
  is_mandatory: boolean;
  sales_price: number | null;
  vat_rate: number;
  portion_size: number | null;
  portion_unit: string | null;
  yield_quantity: number | null;
  allergen_overrides: Record<string, "bevat" | "sporen" | "bevat_niet"> | null;
  yield_is_manual: boolean;
  yield_unit: string | null;
  piece_quantity: number | null;
  piece_unit_id: string | null;
  base_unit_id: string | null;
  storage_method: string | null;
  shelf_life_days: number | null;
  shelf_life_rule?: string | null;
  station_id?: string | null;
  party_container?: string | null;
  party_capacity?: number | null;
  party_capacity_unit_id?: string | null;
  party_portion?: number | null;
  party_full_containers?: boolean;
  waste_percentage: number;
  margin_free_costs: number;
  contribution_margin?: number | null;
  target_foodcost_pct?: number | null;
  /** Favoriet halfproduct: bovenaan in het zoekvenster (migratie 0166). */
  is_favorite?: boolean;
  basics_pct?: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type RecipeIngredient = {
  id: string;
  recipe_id: string;
  product_id: string | null;
  sub_recipe_id: string | null;
  unmatched_name: string | null;
  unmatched_article_number: string | null;
  quantity: number;
  unit: string;
  unit_id: string | null;
  loss_percentage: number | null;
  is_optional: boolean;
  sort_order: number;
  note: string | null;
  /** Bewerking van het ingrediënt, bv. "sap" of "zeste" (alleen weergave). */
  preparation: string | null;
}

export type ProductMissingUnitBridge = {
  product_id: string;
  group_id: string;
  product_name: string;
  base_dimension: UnitDimension;
  recipe_count: number;
  recipe_names: string | null;
  price_count: number;
}

export type CurrentProductCost = {
  product_id: string;
  company_id: string;
  // null bij een eigen kostprijs op het ingrediënt (zonder leverancier)
  supplier_id: string | null;
  price_per_base_unit: number;
  is_contract_price: boolean;
  valid_from: string | null;
}

export type SalesProduct = {
  id: string;
  group_id: string;
  company_id: string;
  name: string;
  category: string | null;
  sales_price_incl_vat: number;
  vat_rate: number;
  pos_reference: string | null;
  is_active: boolean;
  auto_generated_from_recipe_id: string | null;
}

export type SalesProductComponent = {
  id: string;
  sales_product_id: string;
  recipe_id: string;
  quantity: number;
  sort_order: number;
}

export type StockMovementType =
  | "ontvangst"
  | "verbruik"
  | "productie"
  | "correctie"
  | "derving"
  | "overboeking_uit"
  | "overboeking_in"
  | "telling";

export type StockMovement = {
  id: string;
  group_id: string;
  company_id: string;
  location_id: string | null;
  product_id: string | null;
  recipe_id: string | null;
  movement_type: StockMovementType;
  quantity_change: number;
  batch_number: string | null;
  produced_by: string | null;
  recipe_version: number | null;
  cost_at_production: number | null;
  expiry_date: string | null;
  note: string | null;
  related_movement_id: string | null;
  created_by: string | null;
  created_at: string;
}

export type CurrentStock = {
  company_id: string;
  product_id: string | null;
  recipe_id: string | null;
  on_hand_quantity: number;
}

export type RecipeFavorite = {
  user_id: string;
  recipe_id: string;
}

export type LabelSettings = {
  group_id: string;
  default_format: string;
  font_scale: number;
  show_logo: boolean;
  show_qr: boolean;
  visible_fields: string[];
}

export type ProductionLabel = {
  id: string;
  stock_movement_id: string;
  produced_by_user_ids: string[];
  produced_by_manual_names: string[];
  production_at: string;
  expiry_at: string | null;
  expiry_manually_set: boolean;
  extra_text: string | null;
  sticker_format: string;
  sticker_count: number;
  printed_by: string | null;
  printed_at: string;
  reprint_of: string | null;
  reprint_reason: string | null;
  created_at: string;
}

export type PriceChangeHistory = {
  id: string;
  product_id: string;
  supplier_id: string;
  company_id: string | null;
  new_purchase_price: number;
  new_packaging_description: string | null;
  new_packaging_unit_count: number | null;
  new_price_per_base_unit: number | null;
  valid_from: string;
  change_reason: string | null;
  is_contract_price: boolean;
  old_purchase_price: number | null;
  old_packaging_description: string | null;
  old_packaging_unit_count: number | null;
  old_price_per_base_unit: number | null;
  /** Wijziging is afgehandeld (prijslijst geaccepteerd of alarm weggehaald). */
  is_acknowledged: boolean;
}

export type UserProfile = {
  id: string;
  group_id: string;
  full_name: string;
  email: string;
  is_group_admin: boolean;
  is_active: boolean;
  is_shared_account?: boolean;
}

export type Role = {
  id: string;
  group_id: string;
  key: string;
  name: string;
  description: string | null;
  is_system: boolean;
}

export type UserCompanyAccess = {
  user_id: string;
  company_id: string;
  role_id: string;
  granted_at?: string;
  granted_by?: string | null;
}

export type RolePermission = {
  role_id: string;
  module_key: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_view_financial: boolean;
}

export type MenuCardStatus =
  | "concept"
  | "in_voorbereiding"
  | "actief"
  | "gepland"
  | "verlopen"
  | "gearchiveerd";

export type MenuCard = {
  id: string;
  group_id: string;
  company_id: string | null;
  name: string;
  menu_type: string | null;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  status: MenuCardStatus;
  version: number;
  language: string;
  duplicated_from_id: string | null;
  source_file_path: string | null;
  /** Korte naam voor de keuken (Keukenlijsten); leeg = name. */
  kitchen_name?: string | null;
  /** Oorspronkelijke bestandsnaam van het geïmporteerde document. */
  source_file_name?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type MenuFolder = {
  id: string;
  menu_card_id: string;
  parent_folder_id: string | null;
  name: string;
  sort_order: number;
  is_hidden: boolean;
}

export type MenuItem = {
  id: string;
  folder_id: string;
  recipe_id: string;
  display_name: string | null;
  short_description: string | null;
  price: number | null;
  sort_order: number;
  is_visible: boolean;
  available_from: string | null;
  available_to: string | null;
  is_new: boolean;
  is_popular: boolean;
  is_chefs_special: boolean;
  is_vegetarian: boolean;
  is_vegan: boolean;
  is_gluten_free: boolean;
  supplement_price: number | null;
  paired_drink: string | null;
  created_at: string;
  updated_at: string;
}

export type IgnoredInvoiceItem = {
  id: string;
  group_id: string;
  supplier_id: string;
  article_number: string | null;
  description: string;
  description_key: string;
  created_by: string | null;
  created_at: string;
};

export type InvoiceMailbox = {
  id: string;
  group_id: string;
  company_id: string | null;
  label: string;
  webhook_token: string;
  is_active: boolean;
  /** Afzenders (adres, domein of naamdeel) waarvan mail niet wordt ingelezen. */
  ignored_senders: string[];
  /** E-mailadres waarop deze mailbox facturen ontvangt (alleen ter weergave). */
  email_address: string | null;
  created_at: string;
}

/** Koppeling met Google Drive voor back-ups (alleen via service role). */
export type GoogleDriveConnection = {
  group_id: string;
  refresh_token: string;
  google_email: string | null;
  folder_id: string | null;
  connected_by: string | null;
  connected_at: string;
  last_upload_at: string | null;
  last_upload_name: string | null;
  last_error: string | null;
};

export type InboundInvoiceQueueItem = {
  id: string;
  group_id: string;
  mailbox_id: string | null;
  company_id: string | null;
  sender_email: string | null;
  original_filename: string;
  storage_path: string;
  file_kind: "ubl" | "pdf" | "onbekend";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parsed_header: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  parsed_lines: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supplier_candidates: any;
  status:
    | "nieuw_ontvangen"
    | "wordt_verwerkt"
    | "verwerkt"
    | "wacht_op_leverancier"
    | "wacht_op_claude"
    | "fout"
    | "dubbele_factuur"
    | "afgewezen";
  ocr_attempts: number;
  next_retry_at: string | null;
  resulting_batch_id: string | null;
  received_at: string;
  attachment_hash: string | null;
  invoice_number: string | null;
  total_incl_vat: number | null;
  error_message: string | null;
  matched_supplier_id: string | null;
  duplicate_of_queue_id: string | null;
  processed_at: string | null;
}

export type PriceSourceType = "manual_upload" | "api_sync";
export type PriceImportStatus =
  | "wordt_verwerkt"
  | "wacht_op_controle"
  | "toegepast"
  | "mislukt";
export type PriceImportRowStatus =
  | "gematcht"
  | "niet_gematcht"
  | "toegepast"
  | "ongewijzigd"
  | "overgeslagen"
  | "fout";
export type PriceMatchMethod = "ean" | "artikelnummer" | "handmatig" | "automatisch_aangemaakt";

export type SupplierImportTemplate = {
  supplier_id: string;
  column_mapping: Record<string, string>;
  decimal_separator: string;
  updated_at: string;
}

export type SupplierInvoiceTemplate = {
  supplier_id: string;
  field_notes: string;
  updated_at: string;
}

export type SupplierPriceSource = {
  id: string;
  supplier_id: string;
  source_type: PriceSourceType;
  connector_key: string | null;
  config: Record<string, unknown>;
  is_active: boolean;
  last_synced_at: string | null;
};

export type PriceImportBatch = {
  id: string;
  group_id: string;
  supplier_id: string;
  price_source_id: string;
  company_id: string | null;
  status: PriceImportStatus;
  original_filename: string | null;
  total_rows: number;
  matched_rows: number;
  unmatched_rows: number;
  applied_rows: number;
  error_message: string | null;
  imported_by: string | null;
  created_at: string;
  completed_at: string | null;
  source_kind: "prijslijst" | "factuur";
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  supplier_vat_number_on_invoice: string | null;
  supplier_kvk_number_on_invoice: string | null;
  supplier_iban_on_invoice: string | null;
  iban_mismatch: boolean;
  total_incl_vat: number | null;
  original_file_path: string | null;
  /** Datum vanaf wanneer een prijslijst geldt (leeg = importdatum). */
  price_date?: string | null;
  /** Vaste prijzen: laatste dag dat de prijslijst geldt. */
  price_valid_to?: string | null;
  /** Geaccepteerd als nieuwe standaard (geen waarschuwingen meer). */
  accepted_at?: string | null;
  accepted_by?: string | null;
};

export type PriceImportRow = {
  id: string;
  batch_id: string;
  row_number: number;
  raw: Record<string, unknown>;
  ean_code: string | null;
  article_number: string | null;
  description: string | null;
  brand: string | null;
  packaging_description: string | null;
  packaging_unit_count: number | null;
  packaging_unit_key: string | null;
  purchase_price: number | null;
  matched_product_id: string | null;
  match_method: PriceMatchMethod | null;
  status: PriceImportRowStatus;
  error_message: string | null;
  resulting_supplier_product_id: string | null;
  reopened_supplier_product_id: string | null;
  match_confidence: string | null;
  vat_rate: number | null;
  quality_mark: string | null;
  delivery_date: string | null;
  delivery_note: string | null;
  item_category: "food" | "verpakking" | "schoonmaak" | "keukenmateriaal" | "overig" | "onbekend" | null;
  suggested_product_ids: string[];
}

/**
 * Minimale Database-typedefinitie in het formaat dat @supabase/ssr en
 * @supabase/supabase-js verwachten. Alleen de fase 1-tabellen zijn
 * uitgewerkt; overige tabellen komen erbij zodra ze in de UI nodig zijn
 * (voorkomt dat dit bestand honderden regels boilerplate wordt voordat
 * er echte generated types zijn).
 *
 * Let op: per tabel bewust een los objectliteral i.p.v. een generieke
 * `TableDef<Row>`-helper met een intersection-type — supabase-js'
 * GenericTable-check matcht een intersection niet betrouwbaar, waardoor
 * elke query stilzwijgend op `never` uitkomt.
 *
 * Vervang dit bestand zodra er een echt Supabase-project is:
 *   npx supabase gen types typescript --project-id <id> > src/lib/types/database.ts
 */
export type Database = {
  public: {
    Tables: {
      groups: {
        Row: Group;
        Insert: Partial<Group>;
        Update: Partial<Group>;
        Relationships: [];
      };
      legal_entities: {
        Row: LegalEntity;
        Insert: Partial<LegalEntity>;
        Update: Partial<LegalEntity>;
        Relationships: [];
      };
      companies: {
        Row: Company;
        Insert: Partial<Company>;
        Update: Partial<Company>;
        Relationships: [];
      };
      locations: {
        Row: Location;
        Insert: Partial<Location>;
        Update: Partial<Location>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: Partial<Product>;
        Update: Partial<Product>;
        Relationships: [];
      };
      suppliers: {
        Row: Supplier;
        Insert: Partial<Supplier>;
        Update: Partial<Supplier>;
        Relationships: [];
      };
      supplier_products: {
        Row: SupplierProduct;
        Insert: Partial<SupplierProduct>;
        Update: Partial<SupplierProduct>;
        Relationships: [];
      };
      recipes: {
        Row: Recipe;
        Insert: Partial<Recipe>;
        Update: Partial<Recipe>;
        Relationships: [];
      };
      halfproduct_folders: {
        Row: HalfproductFolder;
        Insert: Partial<HalfproductFolder>;
        Update: Partial<HalfproductFolder>;
        Relationships: [];
      };
      recipe_folders: {
        Row: RecipeFolder;
        Insert: Partial<RecipeFolder>;
        Update: Partial<RecipeFolder>;
        Relationships: [];
      };
      packaging_corrections: {
        Row: PackagingCorrection;
        Insert: Partial<PackagingCorrection>;
        Update: Partial<PackagingCorrection>;
        Relationships: [];
      };
      supplier_contract_prices: {
        Row: SupplierContractPrice;
        Insert: Partial<SupplierContractPrice> & { supplier_id: string; price: number };
        Update: Partial<SupplierContractPrice>;
        Relationships: [];
      };
      price_comparison_reviews: {
        Row: PriceComparisonReview;
        Insert: Partial<PriceComparisonReview> & { row_id: string; status: PriceComparisonReview["status"] };
        Update: Partial<PriceComparisonReview>;
        Relationships: [];
      };
      price_comparison_settings: {
        Row: PriceComparisonSettings;
        Insert: Partial<PriceComparisonSettings>;
        Update: Partial<PriceComparisonSettings>;
        Relationships: [];
      };
      dismissed_price_alerts: {
        Row: DismissedPriceAlert;
        Insert: Partial<DismissedPriceAlert>;
        Update: Partial<DismissedPriceAlert>;
        Relationships: [];
      };
      waste_reasons: {
        Row: WasteReason;
        Insert: Partial<WasteReason>;
        Update: Partial<WasteReason>;
        Relationships: [];
      };
      waste_registrations: {
        Row: WasteRegistration;
        Insert: Partial<WasteRegistration>;
        Update: Partial<WasteRegistration>;
        Relationships: [];
      };
      recipe_import_batches: {
        Row: RecipeImportBatch;
        Insert: Partial<RecipeImportBatch>;
        Update: Partial<RecipeImportBatch>;
        Relationships: [];
      };
      recipe_import_records: {
        Row: RecipeImportRecord;
        Insert: Partial<RecipeImportRecord>;
        Update: Partial<RecipeImportRecord>;
        Relationships: [];
      };
      event_menu_folders: {
        Row: EventMenuFolder;
        Insert: Partial<EventMenuFolder> & { group_id: string; name: string };
        Update: Partial<EventMenuFolder>;
        Relationships: [];
      };
      event_parties: {
        Row: EventParty;
        Insert: Partial<EventParty> & { group_id: string; name: string };
        Update: Partial<EventParty>;
        Relationships: [];
      };
      event_menus: {
        Row: EventMenu;
        Insert: Partial<EventMenu>;
        Update: Partial<EventMenu>;
        Relationships: [];
      };
      event_menu_order_marks: {
        Row: EventMenuOrderMark;
        Insert: Partial<EventMenuOrderMark> & { menu_id: string; item_id: string; kind: EventMenuOrderMark["kind"] };
        Update: Partial<EventMenuOrderMark>;
        Relationships: [];
      };
      event_menu_charges: {
        Row: EventMenuCharge;
        Insert: Partial<EventMenuCharge> & { menu_id: string; name: string };
        Update: Partial<EventMenuCharge>;
        Relationships: [];
      };
      event_menu_sections: {
        Row: EventMenuSection;
        Insert: Partial<EventMenuSection>;
        Update: Partial<EventMenuSection>;
        Relationships: [];
      };
      event_menu_lines: {
        Row: EventMenuLine;
        Insert: Partial<EventMenuLine>;
        Update: Partial<EventMenuLine>;
        Relationships: [];
      };
      recipe_revisions: {
        Row: RecipeRevision;
        Insert: Partial<RecipeRevision>;
        Update: Partial<RecipeRevision>;
        Relationships: [];
      };
      audit_log: {
        Row: AuditLogEntry;
        Insert: Partial<AuditLogEntry>;
        Update: Partial<AuditLogEntry>;
        Relationships: [];
      };
      user_profiles: {
        Row: UserProfile;
        Insert: Partial<UserProfile>;
        Update: Partial<UserProfile>;
        Relationships: [];
      };
      roles: {
        Row: Role;
        Insert: Partial<Role>;
        Update: Partial<Role>;
        Relationships: [];
      };
      role_permissions: {
        Row: RolePermission;
        Insert: Partial<RolePermission>;
        Update: Partial<RolePermission>;
        Relationships: [];
      };
      user_company_access: {
        Row: UserCompanyAccess;
        Insert: Partial<UserCompanyAccess>;
        Update: Partial<UserCompanyAccess>;
        Relationships: [];
      };
      supplier_price_sources: {
        Row: SupplierPriceSource;
        Insert: Partial<SupplierPriceSource>;
        Update: Partial<SupplierPriceSource>;
        Relationships: [];
      };
      price_import_batches: {
        Row: PriceImportBatch;
        Insert: Partial<PriceImportBatch>;
        Update: Partial<PriceImportBatch>;
        Relationships: [];
      };
      price_import_rows: {
        Row: PriceImportRow;
        Insert: Partial<PriceImportRow>;
        Update: Partial<PriceImportRow>;
        Relationships: [];
      };
      supplier_import_templates: {
        Row: SupplierImportTemplate;
        Insert: Partial<SupplierImportTemplate>;
        Update: Partial<SupplierImportTemplate>;
        Relationships: [];
      };
      supplier_invoice_templates: {
        Row: SupplierInvoiceTemplate;
        Insert: Partial<SupplierInvoiceTemplate>;
        Update: Partial<SupplierInvoiceTemplate>;
        Relationships: [];
      };
      units: {
        Row: Unit;
        Insert: Partial<Unit>;
        Update: Partial<Unit>;
        Relationships: [];
      };
      product_packagings: {
        Row: ProductPackaging;
        Insert: Partial<ProductPackaging>;
        Update: Partial<ProductPackaging>;
        Relationships: [];
      };
      recipe_ingredients: {
        Row: RecipeIngredient;
        Insert: Partial<RecipeIngredient>;
        Update: Partial<RecipeIngredient>;
        Relationships: [];
      };
      sales_products: {
        Row: SalesProduct;
        Insert: Partial<SalesProduct>;
        Update: Partial<SalesProduct>;
        Relationships: [];
      };
      sales_product_components: {
        Row: SalesProductComponent;
        Insert: Partial<SalesProductComponent>;
        Update: Partial<SalesProductComponent>;
        Relationships: [];
      };
      stock_movements: {
        Row: StockMovement;
        Insert: Partial<StockMovement>;
        Update: Partial<StockMovement>;
        Relationships: [];
      };
      recipe_favorites: {
        Row: RecipeFavorite;
        Insert: Partial<RecipeFavorite>;
        Update: Partial<RecipeFavorite>;
        Relationships: [];
      };
      label_settings: {
        Row: LabelSettings;
        Insert: Partial<LabelSettings>;
        Update: Partial<LabelSettings>;
        Relationships: [];
      };
      production_labels: {
        Row: ProductionLabel;
        Insert: Partial<ProductionLabel>;
        Update: Partial<ProductionLabel>;
        Relationships: [];
      };
      menu_cards: {
        Row: MenuCard;
        Insert: Partial<MenuCard>;
        Update: Partial<MenuCard>;
        Relationships: [];
      };
      menu_folders: {
        Row: MenuFolder;
        Insert: Partial<MenuFolder>;
        Update: Partial<MenuFolder>;
        Relationships: [];
      };
      menu_items: {
        Row: MenuItem;
        Insert: Partial<MenuItem>;
        Update: Partial<MenuItem>;
        Relationships: [];
      };
      invoice_mailboxes: {
        Row: InvoiceMailbox;
        Insert: Partial<InvoiceMailbox>;
        Update: Partial<InvoiceMailbox>;
        Relationships: [];
      };
      ignored_invoice_items: {
        Row: IgnoredInvoiceItem;
        Insert: Partial<IgnoredInvoiceItem>;
        Update: Partial<IgnoredInvoiceItem>;
        Relationships: [];
      };
      supplier_description_matches: {
        Row: SupplierDescriptionMatch;
        Insert: Partial<SupplierDescriptionMatch>;
        Update: Partial<SupplierDescriptionMatch>;
        Relationships: [];
      };
      inbound_invoice_queue: {
        Row: InboundInvoiceQueueItem;
        Insert: Partial<InboundInvoiceQueueItem>;
        Update: Partial<InboundInvoiceQueueItem>;
        Relationships: [];
      };
      departments: {
        Row: Department;
        Insert: Partial<Department> & { company_id: string; location_id: string; group_id: string; name: string };
        Update: Partial<Department>;
        Relationships: [];
      };
      event_menu_actuals: {
        Row: EventMenuActual;
        Insert: Partial<EventMenuActual> & { menu_id: string; quantity_total: number };
        Update: Partial<EventMenuActual>;
        Relationships: [];
      };
      kitchen_stations: {
        Row: KitchenStation;
        Insert: Partial<KitchenStation> & { name: string };
        Update: Partial<KitchenStation>;
        Relationships: [];
      };
      party_capacity_adjustments: {
        Row: PartyCapacityAdjustment;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      event_menu_work_done: {
        Row: EventMenuWorkDone;
        Insert: Partial<EventMenuWorkDone> & { menu_id: string; item_key: string };
        Update: Partial<EventMenuWorkDone>;
        Relationships: [];
      };
      recent_items: {
        Row: RecentItemRow;
        Insert: Partial<RecentItemRow> & { item_type: "recipe" | "product"; item_id: string };
        Update: Partial<RecentItemRow>;
        Relationships: [];
      };
      order_app_checks: {
        Row: OrderAppCheck;
        Insert: Partial<OrderAppCheck> & { company_id: string; product_id: string; status: string };
        Update: Partial<OrderAppCheck>;
        Relationships: [];
      };
      sticker_freezer_categories: {
        Row: StickerFreezerCategory;
        Insert: Partial<StickerFreezerCategory> & { name: string };
        Update: Partial<StickerFreezerCategory>;
        Relationships: [];
      };
      sticker_product_settings: {
        Row: StickerProductSettings;
        Insert: Partial<StickerProductSettings>;
        Update: Partial<StickerProductSettings>;
        Relationships: [];
      };
      sticker_prints: {
        Row: StickerPrint;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      haccp_areas: {
        Row: HaccpArea;
        Insert: Partial<HaccpArea> & { company_id: string; name: string };
        Update: Partial<HaccpArea>;
        Relationships: [];
      };
      haccp_closed_days: {
        Row: HaccpClosedDay;
        Insert: Partial<HaccpClosedDay>;
        Update: Partial<HaccpClosedDay>;
        Relationships: [];
      };
      haccp_settings: {
        Row: HaccpSettings;
        Insert: Partial<HaccpSettings> & { company_id: string };
        Update: Partial<HaccpSettings>;
        Relationships: [];
      };
      haccp_tasks: {
        Row: HaccpTask;
        Insert: Partial<HaccpTask> & { company_id: string; area_id: string; title: string };
        Update: Partial<HaccpTask>;
        Relationships: [];
      };
      google_drive_connections: {
        Row: GoogleDriveConnection;
        Insert: Partial<GoogleDriveConnection> & { group_id: string; refresh_token: string };
        Update: Partial<GoogleDriveConnection>;
        Relationships: [];
      };
    };
    Views: {
      dashboard_unmatched_ingredients: {
        Row: {
          line_id: string;
          unmatched_name: string;
          quantity: number;
          unit_name: string | null;
          recipe_id: string;
          recipe_name: string;
          recipe_kind: string;
          changed_at: string;
        };
        Relationships: [];
      };
      products_missing_unit_bridge: {
        Row: ProductMissingUnitBridge;
        Relationships: [];
      };
      current_product_cost: {
        Row: CurrentProductCost;
        Relationships: [];
      };
      current_stock: {
        Row: CurrentStock;
        Relationships: [];
      };
      price_change_history: {
        Row: PriceChangeHistory;
        Relationships: [];
      };
    };
    Functions: {
      match_menu_items: {
        Args: { p_names: string[] };
        Returns: {
          name_index: number;
          item_kind: "gerecht" | "halfproduct" | "ingrediënt";
          item_id: string;
          item_name: string;
          company_id: string | null;
          status: string | null;
          category: string | null;
          similarity_score: number;
          is_exact: boolean;
        }[];
      };
      get_event_menu_actuals: {
        Args: { p_menu_id: string; p_company_id: string };
        Returns: EventMenuActualRow[];
      };
      get_event_menu_order_needs: {
        Args: { p_menu_id: string };
        Returns: {
          halfproduct_id: string | null;
          product_id: string | null;
          quantity_in_base: number;
        }[];
      };
      get_event_menu_production: {
        Args: { p_menu_id: string };
        Returns: { recipe_id: string; quantity: number; unit_id: string | null }[];
      };
      get_event_menu_party_plan: {
        Args: { p_menu_id: string; p_company_id: string };
        Returns: EventMenuPartyPlanRow[];
      };
      set_party_actual_containers: {
        Args: { p_line_id: string; p_actual: number };
        Returns: { old_capacity: number; new_capacity: number; capacity_unit: string | null }[];
      };
      kitchen_list: {
        Args: { p_card_ids: string[]; p_portions?: Record<string, number> | null };
        Returns: KitchenListRow[];
      };
      set_recipe_station: {
        Args: { p_recipe_ids: string[]; p_station_id: string | null };
        Returns: number;
      };
      set_recipe_line_station: {
        Args: { p_line_id: string; p_station_id: string | null };
        Returns: undefined;
      };
      sticker_staff: {
        Args: { p_company_id: string };
        Returns: StickerStaff[];
      };
      sticker_print: {
        Args: { p: Record<string, unknown> };
        Returns: { status: string; id: string; employee_name?: string };
      };
      sticker_reprint: {
        Args: {
          p_id: string;
          p_original_id: string;
          p_session_id?: string | null;
          p_count?: number;
          p_reason?: string | null;
          p_format?: string | null;
        };
        Returns: { status: string; id: string; original_id?: string };
      };
      sticker_can_manage: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      haccp_today: {
        Args: { p_company_id: string };
        Returns: HaccpTodayRow[];
      };
      event_menus_overview: {
        Args: { p_company_id: string };
        Returns: { menu_id: string; total_cost: number | null; is_complete: boolean; issues: unknown }[];
      };
      event_menu_copy: {
        Args: {
          p_source_id: string;
          p_name: string;
          p_person_count: number;
          p_service_date?: string | null;
          p_company_id?: string | null;
          p_as_template?: boolean;
        };
        Returns: string;
      };
      haccp_board: {
        Args: { p_company_id: string };
        Returns: HaccpBoardRow[];
      };
      haccp_overdue: {
        Args: { p_company_id: string; p_days?: number };
        Returns: HaccpOverdueRow[];
      };
      waste_overview: {
        Args: { p_company_ids: string[] | null; p_from: string; p_to: string; p_type?: string };
        Returns: WasteOverviewRow[];
      };
      haccp_staff: {
        Args: { p_company_id: string };
        Returns: { id: string; full_name: string; has_pin: boolean }[];
      };
      haccp_set_pin: {
        Args: { p_company_id: string; p_user_id: string; p_pin: string | null };
        Returns: undefined;
      };
      haccp_start_staff_session: {
        Args: { p_company_id: string; p_staff_id: string; p_pin: string };
        Returns: string;
      };
      haccp_complete: {
        Args: {
          p_event_id: string;
          p_occurrence_id: string | null;
          p_task_id: string | null;
          p_session_id?: string | null;
          p_client_at?: string | null;
          p_note?: string | null;
        };
        Returns: { status: string; event_id?: string; occurrence_id?: string; recorded_at?: string };
      };
      haccp_set_closed_day: {
        Args: { p_company_id: string; p_day: string; p_closed: boolean; p_reason?: string | null };
        Returns: undefined;
      };
      haccp_mark_not_done: {
        Args: { p_event_id: string; p_occurrence_id: string; p_reason: string };
        Returns: undefined;
      };
      haccp_correct: {
        Args: {
          p_event_id: string;
          p_occurrence_id: string;
          p_kind: "ongeldig" | "andere_medewerker" | "heropenen";
          p_reason: string;
          p_new_performer?: string | null;
        };
        Returns: undefined;
      };
      haccp_history: {
        Args: { p_company_id: string; p_from: string; p_to: string };
        Returns: HaccpHistoryRow[];
      };
      haccp_occurrence_events: {
        Args: { p_occurrence_id: string };
        Returns: HaccpEventRow[];
      };
      haccp_check: {
        Args: { p_event_id: string; p_occurrence_id: string; p_result: "akkoord" | "afgekeurd"; p_note?: string | null };
        Returns: string | null;
      };
      haccp_check_many: {
        Args: { p_occurrence_ids: string[] };
        Returns: number;
      };
      haccp_to_check: {
        Args: { p_company_id: string };
        Returns: HaccpToCheckRow[];
      };
      haccp_report_problem: {
        Args: {
          p_deviation_id: string;
          p_company_id: string;
          p_description: string;
          p_occurrence_id?: string | null;
          p_task_id?: string | null;
          p_area_id?: string | null;
          p_session_id?: string | null;
        };
        Returns: string;
      };
      haccp_deviation_action: {
        Args: {
          p_event_id: string;
          p_deviation_id: string;
          p_action: "maatregel" | "opgelost" | "afgesloten" | "heropend" | "opmerking";
          p_note?: string | null;
          p_responsible?: string | null;
          p_session_id?: string | null;
        };
        Returns: undefined;
      };
      haccp_deviation_list: {
        Args: { p_company_id: string; p_include_closed?: boolean };
        Returns: HaccpDeviationRow[];
      };
      haccp_deviation_events_list: {
        Args: { p_deviation_id: string };
        Returns: HaccpDeviationEventRow[];
      };
      haccp_add_photo: {
        Args: {
          p_photo_id: string;
          p_company_id: string;
          p_storage_path: string;
          p_occurrence_id?: string | null;
          p_deviation_id?: string | null;
          p_session_id?: string | null;
          p_note?: string | null;
        };
        Returns: undefined;
      };
      haccp_photo_list: {
        Args: { p_occurrence_id?: string | null; p_deviation_id?: string | null };
        Returns: HaccpPhotoRow[];
      };
      haccp_dashboard: {
        Args: { p_company_ids: string[] };
        Returns: HaccpDashboardRow[];
      };
      haccp_report: {
        Args: { p_company_id: string; p_from: string; p_to: string };
        Returns: HaccpReportRow[];
      };
      haccp_report_events: {
        Args: { p_company_id: string; p_from: string; p_to: string };
        Returns: HaccpReportEventRow[];
      };
      haccp_plan_versions: {
        Args: { p_company_id: string; p_from: string; p_to: string };
        Returns: HaccpPlanVersionRow[];
      };
      haccp_copy_plan: {
        Args: { p_from_company: string; p_to_company: string };
        Returns: { ruimtes: number; taken: number; overgeslagen: number };
      };
      has_module_permission: {
        Args: { p_company_id: string; p_module_key: string; p_action: "view" | "create" | "edit" | "delete" };
        Returns: boolean;
      };
      haccp_undo: {
        Args: { p_event_id: string; p_undo_event_id: string };
        Returns: undefined;
      };
      apply_price_import_row: {
        Args: { p_row_id: string };
        Returns: void;
      };
      price_import_batch_changes: {
        Args: { p_batch_id: string };
        Returns: {
          row_id: string;
          product_id: string;
          product_name: string;
          article_number: string | null;
          old_price: number | null;
          new_price: number | null;
          diff: number | null;
          diff_pct: number | null;
          change_kind: "hoger" | "lager" | "gelijk" | "nieuw";
          valid_from: string | null;
          applied: boolean;
          acknowledged: boolean;
        }[];
      };
      agreed_price_deviations: {
        Args: { p_days?: number; p_company_ids?: string[] | null };
        Returns: {
          row_id: string;
          batch_id: string;
          invoice_number: string | null;
          invoice_date: string;
          supplier_name: string;
          product_id: string | null;
          product_name: string | null;
          description: string | null;
          invoice_price: number;
          ref_price: number;
          ref_source: "contract" | "prijslijst";
          diff_pct: number | null;
          impact: number | null;
          reasons: string[];
        }[];
      };
      accept_price_import_batch: {
        Args: { p_batch_id: string };
        Returns: number;
      };
      rollback_price_import_batch: {
        Args: { p_batch_id: string };
        Returns: void;
      };
      duplicate_menu_card: {
        Args: {
          p_menu_card_id: string;
          p_new_name: string;
          p_new_company_id?: string;
          p_new_start_date?: string;
        };
        Returns: string;
      };
      match_supplier_from_invoice: {
        Args: {
          p_group_id: string;
          p_vat_number: string | null;
          p_kvk_number: string | null;
          p_iban: string | null;
          p_name: string | null;
        };
        Returns: {
          supplier_id: string;
          supplier_name: string;
          match_method: string;
          iban_mismatch: boolean;
        }[];
      };
      match_recipe_by_name: {
        Args: { p_group_id: string; p_name: string };
        Returns: { recipe_id: string; recipe_name: string; similarity_score: number }[];
      };
      match_menu_dishes: {
        Args: { p_group_id: string; p_names: string[]; p_created_before?: string | null };
        Returns: {
          name_index: number;
          recipe_id: string;
          recipe_name: string;
          company_id: string | null;
          status: string | null;
          sales_price: number | null;
          similarity_score: number;
          is_exact: boolean;
        }[];
      };
      match_menu_dishes_v2: {
        Args: { p_group_id: string; p_names: string[]; p_created_before?: string | null };
        Returns: {
          name_index: number;
          recipe_id: string;
          recipe_name: string;
          company_id: string | null;
          status: string | null;
          sales_price: number | null;
          category: string | null;
          similarity_score: number;
          is_exact: boolean;
        }[];
      };
      price_comparison: {
        Args: {
          p_from: string;
          p_to: string;
          p_company_ids?: string[] | null;
          /** Ook regels zonder referentieprijs (ref_source "geen"). */
          p_include_unreferenced?: boolean;
        };
        Returns: PriceComparisonRow[];
      };
      dashboard_counts: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean; p_days?: number };
        Returns: {
          price_alerts: number;
          agreed_deviations: number;
          margin_problems: number;
          unmatched_lines: number;
          unmatched_names: number;
          flagged_prices: number;
          invoices_to_check: number;
          mail_to_process: number;
        }[];
      };
      dashboard_margin_problem_rows: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean; p_category?: string | null };
        Returns: DashboardMarginProblemRow[];
      };
      dashboard_price_alert_rows: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean; p_days?: number };
        Returns: DashboardPriceAlertRow[];
      };
      dashboard_agreed_deviation_rows: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean; p_days?: number };
        Returns: DashboardAgreedDeviationRow[];
      };
      dashboard_unmatched_lines: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean };
        Returns: {
          line_id: string;
          recipe_id: string;
          recipe_name: string;
          recipe_kind: string;
          kind: "koppeling";
          name: string | null;
          product_id: null;
          sub_recipe_id: null;
          unit_name: string | null;
          active_sources: string[];
        }[];
      };
      dashboard_flagged_price_ids: {
        Args: { p_company_ids: string[] | null; p_only_current?: boolean };
        Returns: { id: string }[];
      };
      dashboard_invoice_ids: {
        Args: { p_company_ids: string[] | null };
        Returns: { id: string }[];
      };
      dashboard_mail_ids: {
        Args: { p_company_ids: string[] | null };
        Returns: { id: string }[];
      };
      current_recipe_ids_scoped: {
        Args: { p_company_ids: string[] | null };
        Returns: { recipe_id: string }[];
      };
      search_products_page: {
        Args: {
          p_company_id: string | null;
          p_search?: string | null;
          p_filters?: Record<string, string>;
          p_sort_key?: string | null;
          p_sort_desc?: boolean;
          p_limit?: number;
          p_offset?: number;
          p_only_favorites?: boolean;
          p_only_current?: boolean;
          p_supplier?: string | null;
        };
        Returns: {
          id: string;
          product_number: number | null;
          name: string;
          custom_name: string | null;
          brand: string | null;
          product_group: string | null;
          base_unit: string;
          base_unit_id: string | null;
          avg_unit_quantity: number | null;
          avg_unit_key: string | null;
          net_unit_quantity: number | null;
          article_number: string | null;
          ean_code: string | null;
          description: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          manual_price_per_base_unit: number | null;
          price_row_id: string | null;
          purchase_price: number | null;
          price_per_base_unit: number | null;
          packaging_unit_count: number | null;
          packaging_description: string | null;
          supplier_article_code: string | null;
          supplier_name: string | null;
          valid_from: string | null;
          flagged_for_review: boolean;
          previous_purchase_price: number | null;
          is_favorite: boolean;
          total_count: number;
        }[];
      };
      company_price_changes: {
        Args: { p_company_id: string; p_from: string; p_product_id?: string | null };
        Returns: {
          product_id: string;
          product_name: string;
          supplier_name: string | null;
          changed_on: string;
          old_price: number;
          new_price: number;
          delta_pct: number;
          change_count: number;
        }[];
      };
      price_change_impact: {
        Args: { p_company_id: string; p_from: string; p_product_id?: string | null };
        Returns: import("@/lib/price-impact").ImpactRow[];
      };
      contract_price_overlaps: {
        Args: Record<string, never>;
        Returns: { id: string; other_id: string }[];
      };
      match_product_by_name: {
        Args: { p_group_id: string; p_name: string };
        Returns: { product_id: string; product_name: string; similarity_score: number }[];
      };
      match_supplier_by_name: {
        Args: { p_group_id: string; p_name: string };
        Returns: { supplier_id: string; supplier_name: string; similarity_score: number }[];
      };
      calculate_waste_value: {
        Args: {
          p_product_id: string | null;
          p_recipe_id: string | null;
          p_quantity: number;
          p_unit_id: string | null;
          p_company_id: string | null;
        };
        Returns: { unit_cost: number | null; waste_value: number | null }[];
      };
      waste_summary: {
        Args: {
          p_company_id?: string | null;
          p_from?: string | null;
          p_to?: string | null;
          p_type?: ConsumptionType;
        };
        Returns: {
          total_value: number;
          registration_count: number;
          total_kg: number;
          total_liter: number;
          total_pieces: number;
          previous_value: number;
          ingredient_value: number;
          halfproduct_value: number;
        }[];
      };
      dashboard_summary: {
        Args: { p_company_id?: string | null };
        Returns: {
          price_alerts: number;
          cost_problems: number;
          unmatched_ingredients: number;
          invoices_to_check: number;
          upcoming_menus: number;
          flagged_prices: number;
          recipe_count: number;
          halfproduct_count: number;
          product_count: number;
          supplier_count: number;
          menu_count: number;
          menu_card_count: number;
        }[];
      };
      dashboard_price_changes: {
        Args: { p_days?: number; p_limit?: number; p_direction?: string };
        Returns: {
          product_id: string;
          product_name: string;
          supplier_name: string | null;
          old_price: number;
          new_price: number;
          difference_eur: number;
          difference_pct: number;
          changed_on: string;
          above_alert: boolean;
          price_row_id: string;
        }[];
      };
      dashboard_margin_problems: {
        Args: { p_company_id: string | null; p_foodcost_norm?: number; p_limit?: number };
        Returns: {
          recipe_id: string;
          recipe_name: string;
          category: string | null;
          cost_price: number;
          sales_price: number;
          foodcost_pct: number;
          margin_pct: number;
        }[];
      };
      dashboard_summary_scoped: {
        Args: { p_company_id?: string | null; p_only_current?: boolean };
        Returns: {
          price_alerts: number;
          cost_problems: number;
          unmatched_ingredients: number;
          invoices_to_check: number;
          upcoming_menus: number;
          flagged_prices: number;
        }[];
      };
      dashboard_price_changes_scoped: {
        Args: { p_days?: number; p_limit?: number; p_direction?: string; p_only_current?: boolean };
        Returns: {
          product_id: string;
          product_name: string;
          supplier_name: string | null;
          old_price: number;
          new_price: number;
          difference_eur: number;
          difference_pct: number;
          changed_on: string;
          above_alert: boolean;
          price_row_id: string;
        }[];
      };
      dashboard_margin_problems_scoped: {
        Args: {
          p_company_id: string | null;
          p_foodcost_norm?: number;
          p_limit?: number;
          p_only_current?: boolean;
        };
        Returns: {
          recipe_id: string;
          recipe_name: string;
          category: string | null;
          cost_price: number;
          sales_price: number;
          foodcost_pct: number;
          margin_pct: number;
        }[];
      };
      current_recipe_ids: {
        Args: Record<string, never>;
        Returns: { recipe_id: string }[];
      };
      rollback_recipe_import: {
        Args: { p_batch_id: string };
        Returns: number;
      };
      find_duplicate_invoice_email: {
        Args: {
          p_group_id: string;
          p_attachment_hash: string | null;
          p_supplier_id: string | null;
          p_invoice_number: string | null;
          p_total_incl_vat: number | null;
        };
        Returns: string | null;
      };
      mailbox_status_summary: {
        Args: { p_group_id: string; p_company_id?: string | null; p_days?: number };
        Returns: { status: string; aantal: number }[];
      };
      search_ingredients_picker: {
        Args: {
          p_search: string;
          p_company_id?: string | null;
          p_limit?: number;
        };
        Returns: {
          kind: "ingrediënt" | "halfproduct";
          id: string;
          name: string;
          custom_name: string | null;
          brand: string | null;
          article_number: string | null;
          base_unit: string | null;
          base_unit_id: string | null;
          supplier_name: string | null;
          supplier_article_code: string | null;
          purchase_price: number | null;
          packaging_description: string | null;
          packaging_unit_count: number | null;
          price_per_base_unit: number | null;
          yield_quantity: number | null;
          yield_unit: string | null;
          match_rank: number;
          is_favorite: boolean;
        }[];
      };
      search_products_overview: {
        Args: {
          p_company_id: string | null;
          p_search?: string | null;
          p_limit?: number;
          p_offset?: number;
          p_only_active?: boolean;
        };
        Returns: {
          id: string;
          product_number: number | null;
          name: string;
          custom_name: string | null;
          brand: string | null;
          product_group: string | null;
          base_unit: string;
          base_unit_id: string | null;
          avg_unit_quantity: number | null;
          net_unit_quantity: number | null;
          article_number: string | null;
          ean_code: string | null;
          description: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
          manual_price_per_base_unit: number | null;
          price_row_id: string | null;
          purchase_price: number | null;
          price_per_base_unit: number | null;
          packaging_unit_count: number | null;
          packaging_description: string | null;
          supplier_article_code: string | null;
          supplier_name: string | null;
          valid_from: string | null;
          flagged_for_review: boolean;
          previous_purchase_price: number | null;
          total_count: number;
          is_favorite: boolean;
        }[];
      };
      get_event_menu_breakdown: {
        Args: { p_menu_id: string; p_company_id: string };
        Returns: {
          line_id: string;
          section_name: string;
          section_sort: number;
          display_name: string;
          line_type: string;
          quantity_per_person: number;
          unit_name: string | null;
          is_fixed: boolean;
          total_quantity: number;
          unit_price: number | null;
          unit_price_label: string | null;
          cost_per_person: number | null;
          total_cost: number | null;
          note: string | null;
          sort_order: number;
        }[];
      };
      calculate_event_menu_cost: {
        Args: { p_menu_id: string; p_company_id: string };
        Returns: number;
      };
      explode_menu_to_products: {
        Args: { p_menu_id: string };
        Returns: { product_id: string; quantity_in_base: number }[];
      };
      current_menu_halfproduct_ids: {
        Args: Record<string, never>;
        Returns: { recipe_id: string }[];
      };
      get_current_products: {
        Args: { p_company_id: string | null };
        Returns: {
          product_id: string;
          name: string;
          custom_name: string | null;
          base_unit: string;
          is_provisional: boolean;
          price_per_base_unit: number | null;
          supplier_name: string | null;
          purchase_price: number | null;
          packaging_description: string | null;
          usage_count: number;
          used_in: string | null;
        }[];
      };
      get_halfproduct_overview: {
        Args: { p_company_id: string | null; p_only_current?: boolean };
        Returns: { recipe_id: string; cost_price: number | null; usage_count: number }[];
      };
      calculate_recipe_cost: {
        Args: { p_recipe_id: string; p_company_id: string; p_depth?: number };
        Returns: number;
      };
      calculate_recipe_costs: {
        Args: { p_company_id: string; p_recipe_ids: string[] };
        Returns: { recipe_id: string; cost: number | null }[];
      };
      recipe_cost_status: {
        Args: { p_company_id: string; p_recipe_ids: string[] };
        Returns: { recipe_id: string; is_complete: boolean; issues: unknown }[];
      };
      event_menu_cost_status: {
        Args: { p_menu_id: string; p_company_id: string };
        Returns: { is_complete: boolean; issues: unknown }[];
      };
      cost_attention_items: {
        Args: { p_company_id: string };
        Returns: {
          line_id: string;
          recipe_id: string | null;
          recipe_name: string;
          recipe_kind: string;
          kind: "koppeling" | "prijs" | "omrekening" | "opbrengst";
          name: string | null;
          product_id: string | null;
          sub_recipe_id: string | null;
          unit_name: string | null;
          active_sources: string[];
        }[];
      };
      link_unmatched_lines: {
        Args: { p_line_ids: string[]; p_product_id: string | null; p_sub_recipe_id: string | null };
        Returns: number;
      };
      calculate_sales_product_cost: {
        Args: { p_sales_product_id: string; p_company_id: string };
        Returns: number;
      };
      current_user_is_operator: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      calculate_recipe_allergens: {
        Args: { p_recipe_id: string; p_depth?: number };
        Returns: { bevat: string[]; sporen: string[] };
      };
      calculate_recipe_nutrition: {
        Args: { p_recipe_id: string; p_depth?: number };
        Returns: Record<string, number>;
      };
      register_recipe_production: {
        Args: {
          p_recipe_id: string;
          p_company_id: string;
          p_quantity: number;
          p_produced_by: string;
          p_note?: string;
        };
        Returns: string;
      };
      get_recipe_cost_breakdown: {
        Args: { p_recipe_id: string; p_company_id: string };
        Returns: {
          sort_order: number;
          ingredient_name: string | null;
          quantity: number;
          unit_name: string | null;
          line_cost: number | null;
          quantity_in_recipe_unit: number | null;
        }[];
      };
      get_recipe_usage: {
        Args: { p_recipe_id: string; p_company_id: string };
        Returns: {
          using_recipe_id: string;
          using_recipe_name: string;
          using_recipe_kind: RecipeKind;
          company_name: string | null;
          quantity: number;
          unit_name: string | null;
          cost_contribution: number | null;
        }[];
      };
      calculate_recipe_cost_override: {
        Args: {
          p_recipe_id: string;
          p_company_id: string;
          p_override_product_id: string;
          p_override_price_per_base_unit: number;
          p_depth?: number;
        };
        Returns: number;
      };
      get_price_change_impact: {
        Args: {
          p_product_id: string;
          p_company_id: string;
          p_new_price_per_base_unit: number;
        };
        Returns: {
          recipe_id: string;
          recipe_name: string;
          recipe_kind: RecipeKind;
          old_cost: number;
          new_cost: number;
          delta: number;
          sales_price: number | null;
          old_foodcost_pct: number | null;
          new_foodcost_pct: number | null;
        }[];
      };
      calculate_recipe_cost_asof: {
        Args: {
          p_recipe_id: string;
          p_company_id: string;
          p_asof_date: string;
          p_depth?: number;
        };
        Returns: number;
      };
      item_usage: {
        Args: { p_kind: string; p_id: string };
        Returns: {
          place: string;
          owner_id: string;
          owner_name: string;
          owner_kind: string;
          quantity: number | null;
          unit_name: string | null;
          unit_dimension: string | null;
        }[];
      };
      replace_item_usage: {
        Args: { p_kind: string; p_old: string; p_new: string };
        Returns: Record<string, number>;
      };
      recipe_piece_weight_g: {
        Args: { p_recipe_id: string; p_depth?: number };
        Returns: number | null;
      };
    };
  };
}

export type DismissedPriceAlert = {
  supplier_product_id: string;
  group_id: string;
  dismissed_by: string | null;
  dismissed_at: string;
};

export type SupplierDescriptionMatch = {
  id: string;
  group_id: string;
  supplier_id: string;
  normalized_description: string;
  product_id: string;
  updated_at: string;
};

export type SupplierContractPrice = {
  id: string;
  group_id: string;
  supplier_id: string;
  product_id: string | null;
  company_id: string | null;
  article_number: string | null;
  description: string | null;
  packaging_description: string | null;
  price: number;
  valid_from: string;
  valid_to: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PriceComparisonReview = {
  row_id: string;
  group_id: string;
  status: "geaccepteerd" | "betwist";
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string;
};

export type PriceComparisonSettings = {
  group_id: string;
  p1_amount: number;
  p2_amount: number;
  p3_amount: number;
  p1_pct: number;
  p2_pct: number;
  p3_pct: number;
  repeat_count: number;
  updated_at: string;
};

/** Eén factuurregel vergeleken met de referentieprijs (rpc price_comparison). */
export type PriceComparisonRow = {
  row_id: string;
  batch_id: string;
  invoice_number: string | null;
  invoice_date: string;
  supplier_id: string;
  supplier_name: string;
  company_id: string | null;
  product_id: string | null;
  product_name: string | null;
  article_number: string | null;
  description: string | null;
  packaging: string | null;
  quantity: number | null;
  invoice_price: number;
  /** null = geen bruikbare referentieprijs (ref_source "geen"). */
  ref_price: number | null;
  ref_source: "contract" | "prijslijst" | "geen";
  ref_date: string | null;
  ref_after_invoice: boolean;
  compare_basis: "verpakking" | "basiseenheid" | null;
  diff_per_unit: number | null;
  diff_pct: number | null;
  impact: number | null;
  priority: 1 | 2 | 3 | 4 | 5;
  reasons: string[];
  needs_check: boolean;
  review_status: "geaccepteerd" | "betwist" | null;
  review_note: string | null;
  /** T/m wanneer de referentie geldt (contract valid_to of prijslijst geldig t/m). */
  ref_valid_to?: string | null;
  /** Verpakking van de referentieprijs. */
  ref_packaging?: string | null;
  /** Genormaliseerd artikelnummer (zoals de vergelijking het matcht). */
  article_key?: string | null;
};

// ---------------------------------------------------------------------
// HACCP → Schoonmaak & Controle (migratie 0112)
// ---------------------------------------------------------------------

export type Department = {
  id: string;
  group_id: string;
  company_id: string;
  location_id: string;
  name: string;
  department_type: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type HaccpFrequency =
  | "na_gebruik"
  | "meerdere_per_dag"
  | "dagelijks"
  | "wekelijks"
  | "maandelijks"
  | "kwartaal"
  | "jaarlijks"
  | "handmatig";

export type HaccpArea = {
  id: string;
  group_id: string;
  company_id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type HaccpTask = {
  id: string;
  group_id: string;
  company_id: string;
  area_id: string;
  department_id: string | null;
  title: string;
  instruction: string | null;
  cleaning_agent: string | null;
  frequency: HaccpFrequency;
  times_per_day: number;
  weekday: number | null;
  month_day: number | null;
  month: number | null;
  requires_check: boolean;
  is_active: boolean;
  sort_order: number;
  version_no: number;
  current_version_id: string | null;
  created_at: string;
  updated_at: string;
};

/** Eén regel voor het scherm Vandaag (rpc haccp_today). */
export type HaccpTodayRow = {
  kind: "gepland" | "op_aanvraag";
  occurrence_id: string | null;
  task_id: string;
  title: string;
  instruction: string | null;
  cleaning_agent: string | null;
  frequency: HaccpFrequency;
  area_id: string;
  area_name: string;
  area_sort: number;
  task_sort: number;
  department_id: string | null;
  department_name: string | null;
  due_date: string;
  slot: number | null;
  slots_total: number | null;
  status: "open" | "uitgevoerd" | "niet_uitgevoerd" | "vervallen";
  is_late: boolean;
  completed_at: string | null;
  completed_by: string | null;
  last_event_id: string | null;
  done_today: number | null;
};

/** Taak van vandaag met de stand van de controle (rpc haccp_board). */
export type HaccpBoardRow = HaccpTodayRow & {
  requires_check: boolean;
  check_status: "akkoord" | "afgekeurd" | null;
  checked_at: string | null;
  checked_by: string | null;
};

/** Achterstallige taak met opvolging (rpc haccp_overdue). */
export type HaccpOverdueRow = {
  occurrence_id: string;
  task_id: string;
  title: string;
  area_id: string;
  area_name: string;
  area_sort: number;
  department_id: string | null;
  department_name: string | null;
  due_date: string;
  slot: number | null;
  slots_total: number | null;
  status: "open" | "uitgevoerd" | "niet_uitgevoerd";
  completed_at: string | null;
  completed_by: string | null;
  requires_check: boolean;
  check_status: "akkoord" | "afgekeurd" | null;
  checked_by: string | null;
  not_done_reason: string | null;
  not_done_by: string | null;
  not_done_at: string | null;
  deviation_count: number;
  open_deviation_count: number;
  last_deviation_status: string | null;
  last_corrective_action: string | null;
};

/** Afval/personeelsmaaltijd met namen (rpc waste_overview). */
export type WasteOverviewRow = {
  id: string;
  registered_at: string;
  local_date: string;
  company_id: string | null;
  company_name: string | null;
  registration_type: "afval" | "personeelsmaaltijd";
  product_id: string | null;
  recipe_id: string | null;
  item_name: string | null;
  item_kind: "ingrediënt" | "halfproduct";
  quantity: number;
  unit_name: string | null;
  unit_dimension: string | null;
  factor_to_base: number | null;
  reason_id: string | null;
  reason_name: string | null;
  note: string | null;
  waste_value: number | null;
  registered_by: string | null;
  staff_name: string | null;
};

export type HaccpClosedDay = {
  id: string;
  company_id: string;
  day: string;
  reason: string | null;
  created_by: string | null;
  created_at: string;
};

export type HaccpSettings = {
  company_id: string;
  retention_months: number;
  updated_by: string | null;
  updated_at: string;
};

export type HaccpOccurrenceStatus = "open" | "uitgevoerd" | "niet_uitgevoerd" | "vervallen";

/** Eén gepland/afgemeld moment in de historie (rpc haccp_history). */
export type HaccpHistoryRow = {
  occurrence_id: string;
  due_date: string;
  slot: number;
  slots_total: number;
  is_on_demand: boolean;
  task_id: string;
  title: string;
  version_no: number;
  frequency: HaccpFrequency;
  area_id: string;
  area_name: string;
  department_name: string | null;
  status: HaccpOccurrenceStatus;
  void_reason: string | null;
  completed_at: string | null;
  completed_by_id: string | null;
  completed_by: string | null;
  clicked_by: string | null;
  done_late: boolean;
  has_corrections: boolean;
};

/** Eén registratie in de tijdlijn van een moment (rpc haccp_occurrence_events). */
export type HaccpEventRow = {
  id: string;
  event_type:
    | "uitgevoerd"
    | "ingetrokken"
    | "correctie"
    | "niet_uitgevoerd"
    | "gecontroleerd_akkoord"
    | "gecontroleerd_afgekeurd"
    | "probleem";
  performed_by: string | null;
  recorded_by: string | null;
  recorded_at: string;
  client_at: string | null;
  note: string | null;
  details: { soort?: string } | null;
  corrects_event_id: string | null;
  version_no: number | null;
};

export type HaccpToCheckRow = {
  occurrence_id: string;
  due_date: string;
  slot: number;
  slots_total: number;
  title: string;
  area_id: string;
  area_name: string;
  area_sort: number;
  completed_at: string | null;
  completed_by: string | null;
  photo_count: number;
};

export type HaccpDeviationStatus = "open" | "in_behandeling" | "opgelost" | "afgesloten";

export type HaccpDeviationRow = {
  id: string;
  description: string;
  status: HaccpDeviationStatus;
  area_name: string | null;
  task_title: string | null;
  due_date: string | null;
  occurrence_id: string | null;
  reported_by: string | null;
  reported_at: string;
  corrective_action: string | null;
  responsible_id: string | null;
  responsible: string | null;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  closed_by: string | null;
  closed_at: string | null;
  photo_count: number;
};

export type HaccpDeviationEventRow = {
  id: string;
  event_type: "gemeld" | "maatregel" | "opgelost" | "afgesloten" | "heropend" | "opmerking";
  performed_by: string | null;
  recorded_by: string | null;
  recorded_at: string;
  note: string | null;
  responsible: string | null;
};

export type HaccpPhotoRow = {
  id: string;
  storage_path: string;
  taken_by: string | null;
  recorded_at: string;
  note: string | null;
};

export type HaccpDashboardRow = {
  company_id: string;
  company_name: string;
  area_id: string | null;
  area_name: string | null;
  area_sort: number;
  planned: number;
  done: number;
  late: number;
  to_check: number;
  deviations_open: number;
};

export type HaccpReportRow = {
  occurrence_id: string;
  due_date: string;
  slot: number;
  slots_total: number;
  is_on_demand: boolean;
  title: string;
  version_no: number;
  area_name: string;
  area_sort: number;
  department_name: string | null;
  status: HaccpOccurrenceStatus;
  void_reason: string | null;
  completed_at: string | null;
  completed_by: string | null;
  clicked_by: string | null;
  done_late: boolean;
  check_status: "akkoord" | "afgekeurd" | null;
  checked_by: string | null;
  checked_at: string | null;
  has_corrections: boolean;
  problem_count: number;
  photo_count: number;
};

export type HaccpReportEventRow = {
  due_date: string;
  title: string;
  area_name: string;
  event_type: string;
  kind: string | null;
  performed_by: string | null;
  recorded_by: string | null;
  recorded_at: string;
  note: string | null;
};

export type HaccpPlanVersionRow = {
  task_id: string;
  version_no: number;
  title: string;
  area_name: string;
  area_sort: number;
  department_name: string | null;
  frequency: HaccpFrequency;
  times_per_day: number;
  weekday: number | null;
  month_day: number | null;
  month: number | null;
  instruction: string | null;
  cleaning_agent: string | null;
  valid_from: string;
  valid_to: string | null;
  task_active: boolean;
  requires_check: boolean;
};

// ---------------------------------------------------------------------
// Stickers (migratie 0117)
// ---------------------------------------------------------------------
export type StickerFreezerCategory = {
  id: string;
  group_id: string;
  key: string | null;
  name: string;
  months: number | null;
  storage_temp: string;
  sort_order: number;
  is_active: boolean;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
};

export type StickerProductSettings = {
  id: string;
  group_id: string;
  recipe_id: string | null;
  product_id: string | null;
  freezer_category_id: string | null;
  freezer_months: number | null;
  fresh_days: number | null;
  note: string | null;
  category_set_by: string | null;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
};

export type StickerPrint = {
  id: string;
  group_id: string;
  company_id: string;
  company_name: string;
  recipe_id: string | null;
  product_id: string | null;
  product_name: string;
  sticker_type: "productie" | "vers" | "diepvries";
  freezer_category_id: string | null;
  product_group: string | null;
  production_date: string;
  production_time: string | null;
  original_expiry: string | null;
  original_expiry_kind: "TGT" | "THT" | null;
  original_source: "batch" | "handmatig" | null;
  source_label_id: string | null;
  standard_term: number | null;
  term_unit: "dagen" | "maanden" | null;
  applied_term: number | null;
  expiry_date: string | null;
  term_source: string | null;
  term_changed: boolean;
  change_reason: string | null;
  approved_by: string | null;
  approved_by_name: string | null;
  storage_temp: string | null;
  batch_number: string | null;
  quantity: string | null;
  note: string | null;
  employee_id: string;
  employee_name: string;
  printed_by_id: string;
  printed_by_name: string;
  recorded_by: string | null;
  staff_session_id: string | null;
  sticker_count: number;
  sticker_format: string | null;
  reprint_of: string | null;
  reprint_reason: string | null;
  printed_at: string;
};

export type StickerStaff = {
  id: string;
  full_name: string;
  has_pin: boolean;
  can_approve: boolean;
};

// ---------------------------------------------------------------------
// Keukenlijsten (migratie 0119)
// ---------------------------------------------------------------------
export type KitchenStation = {
  id: string;
  group_id: string;
  name: string;
  short_name: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

/** Laatst geopende items per gebruiker (migratie 0128). */
export type PartyCapacityAdjustment = {
  id: string;
  menu_id: string | null;
  line_id: string | null;
  recipe_id: string;
  planned_containers: number;
  actual_containers: number;
  produced: number;
  old_capacity: number;
  new_capacity: number;
  capacity_unit_id: string | null;
  adjusted_by: string | null;
  adjusted_at: string;
};

export type EventMenuWorkDone = {
  menu_id: string;
  item_key: string;
  done_by: string | null;
  done_at: string;
};

export type RecentItemRow = {
  user_id: string;
  item_type: "recipe" | "product";
  item_id: string;
  opened_at: string;
};

export type OrderAppCheck = {
  id: string;
  company_id: string;
  product_id: string;
  supplier_id: string | null;
  status: "ja" | "nee" | "onbekend";
  updated_by: string | null;
  updated_at: string;
};

export type KitchenListRow = {
  dish_id: string;
  line_id: string | null;
  recipe_id: string;
  path: string[];
  depth: number;
  kind: "product" | "halfproduct" | "ongekoppeld" | "geen_receptuur" | "lus";
  product_id: string | null;
  sub_recipe_id: string | null;
  unmatched_name: string | null;
  line_quantity: number | null;
  line_unit: string | null;
  station_id: string | null;
  station_source: string | null;
  using_station_id: string | null;
  quantity_base: number | null;
  problem: string | null;
};

// ---------------------------------------------------------------------
// Menu's & buffetten: nacalculatie (migratie 0120)
// ---------------------------------------------------------------------
export type EventMenuActual = {
  id: string;
  menu_id: string;
  line_id: string | null;
  recipe_id: string | null;
  product_id: string | null;
  quantity_total: number;
  unit_id: string | null;
  note: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type EventMenuActualRow = {
  actual_id: string;
  line_id: string | null;
  recipe_id: string | null;
  product_id: string | null;
  display_name: string;
  line_type: string;
  quantity_total: number;
  unit_id: string | null;
  unit_name: string | null;
  unit_price: number | null;
  total_cost: number | null;
  note: string | null;
  sort_order: number;
};

// ---------------------------------------------------------------------
// Dashboard: één definitie per teller (migratie 0148)
// ---------------------------------------------------------------------

export type DashboardMarginProblemRow = {
  recipe_id: string;
  recipe_name: string;
  category: string | null;
  company_id: string;
  company_name: string;
  cost_price: number;
  sales_price: number;
  foodcost_pct: number;
  margin_pct: number;
  norm_pct: number;
};

export type DashboardPriceAlertRow = {
  price_row_id: string;
  product_id: string;
  product_name: string;
  supplier_name: string | null;
  company_id: string | null;
  old_price: number;
  new_price: number;
  difference_eur: number;
  difference_pct: number;
  changed_on: string;
};

export type DashboardAgreedDeviationRow = {
  row_id: string;
  batch_id: string;
  invoice_number: string | null;
  invoice_date: string;
  supplier_name: string;
  product_id: string | null;
  product_name: string | null;
  description: string | null;
  invoice_price: number;
  ref_price: number;
  ref_source: "contract" | "prijslijst";
  diff_pct: number | null;
  impact: number | null;
  reasons: string[];
};
