export type ActiveView =
  | 'dashboard'
  | 'housekeeping'
  | 'tape_chart'
  | 'grid_download'
  | 'availability'
  | 'bookings'
  | 'profiles'
  | 'ask_review'
  | 'settings'
  | 'inventory'
  | 'billing'
  | 'package_bill'
  | 'all_bills'
  | 'payment_ledgers'
  | 'expenses'
  | 'ai_chatbot';

export interface PmsRoom {
  id: number;
  room_number: string;
  type: string;
  price: number;
  plan: string;
  description: string;
  ac_type?: string;
  geyser_type?: string;
  image_url?: string;
  is_available?: boolean;
}

export interface PmsBooking {
  id: number;
  booking_id: string;
  room_id: number;
  check_in: string;
  check_out: string;
  check_in_time: string;
  check_out_time: string;
  departure_time: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  plan: string;
  status: 'confirmed' | 'cancelled';
  adults: number;
  children: number;
  room_number: string;
  room_type: string;
  room_price: number;
  ac_type?: string;
  geyser_type?: string;
  dsda_charge?: number;
  advance_payment: number;
  guest_gst?: string;
  guest_address?: string;
  is_billed?: boolean;
  company_name?: string;
  company_address?: string;
}

export interface PmsBill {
  id: number;
  invoice_id: string;
  booking_id?: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  guest_address: string;
  guest_gst: string;
  check_in: string;
  check_out: string;
  rooms_data: string;
  base_price: number;
  gst_amount: number;
  dsda_charge?: number;
  total_amount: number;
  bill_type: 'GST' | 'Normal';
  created_at: string;
  company_name?: string;
  company_address?: string;
}

export type ChargeCategory =
  | 'Room Service'
  | 'Laundry'
  | 'Extra Bed'
  | 'Early Check-in'
  | 'Late Check-out'
  | 'Parking'
  | 'Transport'
  | 'Other';

export interface FolioCharge {
  id: string;
  category: ChargeCategory;
  description: string;
  qty: number;
  unit_price: number;
  gst_rate: 0 | 5 | 12 | 18;
  date: string;
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';

export interface FolioPayment {
  id: string;
  date: string;
  amount: number;
  method: PaymentMethod;
  reference?: string;
  note?: string;
}

export interface StayFolio {
  booking_id: string;
  charges: FolioCharge[];
  payments: FolioPayment[];
  updated_at?: string;
}

export type FolioLedgerMap = Record<string, StayFolio>;

export interface RoomMaintenanceBlock {
  id: string;
  room_id: number;
  room_number: string;
  start_date: string; // YYYY-MM-DD (inclusive)
  end_date: string; // YYYY-MM-DD (exclusive)
  reason: string;
  created_at: string;
}

export type StaffRole =
  | 'MANAGING_DIRECTOR'
  | 'FRONT_OFFICE_MANAGER'
  | 'HOUSE_KEEPING';

export interface StaffUser {
  role: StaffRole;
  label: string;
}

export interface StaffRoleInfo {
  id: StaffRole;
  label: string;
  description: string;
  hasPassword: boolean;
  managedByEnv?: boolean;
}

export type ExpenseCategory =
  | 'Electricity Bill'
  | 'Laundry'
  | 'Groceries & Kitchen'
  | 'Vegetables & Milk'
  | 'Gas Cylinder / LPG'
  | 'Housekeeping & Cleaning'
  | 'Guest Toiletries & Amenities'
  | 'Water & Drinking Water'
  | 'Staff Salary & Advance'
  | 'Maintenance & Repairs'
  | 'Internet / Wi-Fi & Cable'
  | 'Diesel / Generator Fuel'
  | 'Stationery & Printing'
  | 'Transport & Conveyance'
  | 'Marketing & OTA Commission'
  | 'Taxes, License & Insurance'
  | 'Other';

export type ExpensePaymentMethod =
  | 'Cash'
  | 'UPI'
  | 'Bank Transfer'
  | 'Card'
  | 'Credit (Due)';

export interface ExpenseItem {
  id: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  item_name: string;
  vendor: string;
  quantity?: string;
  amount: number;
  payment_method: ExpensePaymentMethod;
  payment_status: 'Paid' | 'Pending';
  bill_number?: string;
  notes?: string;
  created_at: string;
  created_by?: string;
  updated_at?: string;
}

export const ROLE_ALLOWED_VIEWS: Record<StaffRole, ActiveView[]> = {
  MANAGING_DIRECTOR: [
    'dashboard',
    'housekeeping',
    'tape_chart',
    'grid_download',
    'availability',
    'bookings',
    'ai_chatbot',
    'profiles',
    'ask_review',
    'inventory',
    'billing',
    'package_bill',
    'all_bills',
    'payment_ledgers',
    'expenses',
    'settings',
  ],
  FRONT_OFFICE_MANAGER: [
    'dashboard',
    'housekeeping',
    'tape_chart',
    'grid_download',
    'availability',
    'bookings',
    'ai_chatbot',
    'profiles',
    'ask_review',
    'inventory',
    'billing',
    'package_bill',
    'all_bills',
    'payment_ledgers',
    'expenses',
    'settings',
  ],
  HOUSE_KEEPING: ['housekeeping'],
};

