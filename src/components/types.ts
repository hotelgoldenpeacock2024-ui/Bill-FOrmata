export type ActiveView =
  | 'dashboard'
  | 'tape_chart'
  | 'availability'
  | 'bookings'
  | 'profiles'
  | 'settings'
  | 'inventory'
  | 'billing'
  | 'all_bills'
  | 'ai_chatbot';

export interface PmsRoom {
  id: number;
  room_number: string;
  type: string;
  price: number;
  plan: string;
  description: string;
  ac_type?: string;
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

export type StaffRole =
  | 'GENERAL_MANAGER'
  | 'MANAGER'
  | 'FRONT_OFFICE'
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

export const ROLE_ALLOWED_VIEWS: Record<StaffRole, ActiveView[]> = {
  GENERAL_MANAGER: [
    'dashboard',
    'tape_chart',
    'availability',
    'bookings',
    'ai_chatbot',
    'profiles',
    'inventory',
    'billing',
    'all_bills',
    'settings',
  ],
  MANAGER: [
    'dashboard',
    'tape_chart',
    'availability',
    'bookings',
    'ai_chatbot',
    'profiles',
    'inventory',
    'billing',
    'all_bills',
    'settings',
  ],
  FRONT_OFFICE: [
    'dashboard',
    'tape_chart',
    'availability',
    'bookings',
    'ai_chatbot',
    'profiles',
    'billing',
    'all_bills',
  ],
  HOUSE_KEEPING: ['dashboard'],
};

