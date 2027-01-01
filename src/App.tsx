import React, { useState, useEffect, useCallback } from 'react';
import { 
  Calendar, 
  Clock, 
  DoorOpen, 
  Search, 
  CheckCircle2, 
  XCircle, 
  Hotel,
  ArrowRight,
  User,
  Info,
  Printer,
  List,
  Filter,
  History,
  CalendarDays,
  Settings,
  Plus,
  Coffee,
  Package as PackageIcon,
  Bed,
  Users,
  Share2,
  Download,
  FileText,
  CreditCard,
  Trash2,
  Phone,
  Mail,
  MapPin,
  X,
  ShieldCheck,
  ExternalLink,
  Sparkles,
  Bot,
  Send,
  MessageSquare,
  RefreshCw,
  TrendingUp,
  ArrowUpRight,
  Activity,
  Save,
  HelpCircle,
  Mic,
  Cloud,
  FolderOpen,
  Archive,
  Star,
  FolderArchive,
  Menu,
  Pencil,
  Wallet,
  LogOut,
  Receipt,
  Wrench
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { Sidebar } from './components/Sidebar';
import { OverviewDashboard } from './components/OverviewDashboard';
import { RoomImage } from './components/RoomImage';
import { TapeChart } from './components/TapeChart';
import { GridDownloadView } from './components/GridDownloadView';
import { StayFolioDrawer } from './components/StayFolioDrawer';
import { InvoiceEditorModal } from './components/InvoiceEditorModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { HousekeepingStatusMap, HousekeepingView } from './components/HousekeepingView';
import { ExpensesView } from './components/ExpensesView';
import { PackageBillView } from './components/PackageBillView';
import { PaymentLedgersView } from './components/PaymentLedgersView';
import {
  AskForReviewView,
  DEFAULT_GOOGLE_REVIEW_URL,
  DEFAULT_REVIEW_TEMPLATE,
  ReviewStatusMap,
} from './components/AskForReviewView';
import { StaffAuthGate } from './components/StaffAuthGate';
import { StaffAccessPanel } from './components/StaffAccessPanel';
import {
  ActiveView,
  ExpenseItem,
  FolioLedgerMap,
  ROLE_ALLOWED_VIEWS,
  RoomMaintenanceBlock,
  StaffUser,
  StayFolio,
} from './components/types';
import {
  computeGroupFolioSummary,
  formatINR,
  getFloorLabelFromRoomNumber,
  getGroupAdvancePayment,
} from './utils/gst';
import { generateMoneyReceiptPDF } from './utils/moneyReceiptPdf';
import {
  computePackageBillTotals,
  generatePackageBillPDF,
  PackageBillLineItem,
  PackageBillRecord,
} from './utils/packageBillPdf';
import {
  BookingConfirmationSlipData,
  buildSlipDataFromBookings,
  downloadBookingSlipPng,
  formatTime12Hour,
  shareBookingSlipOnWhatsApp,
} from './utils/bookingConfirmationSlip';
import {
  appendHotelPoliciesPageToPdf,
  downloadHotelPoliciesPdf,
  ensurePolicyFontsLoaded,
} from './utils/hotelPolicies';
import { apiFetch, setApiAuthToken, setApiUnauthorizedHandler } from './utils/apiFetch';

const getBase64ImageFromURL = (url: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.setAttribute('crossOrigin', 'anonymous');
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      const dataURL = canvas.toDataURL('image/png');
      resolve(dataURL);
    };
    img.onerror = error => reject(error);
    img.src = url;
  });
};

const formatDateDDMMYYYY = (dateInput: string | Date) => {
  if (!dateInput) return '';
  
  // If it's a string, extract the YYYY-MM-DD part to avoid timezone shifts
  if (typeof dateInput === 'string') {
    const datePart = dateInput.split('T')[0];
    if (datePart.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const [year, month, day] = datePart.split('-');
      return `${day}-${month}-${year}`;
    }
  }
  
  // For Date objects
  const date = new Date(dateInput);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

const getLocalDateString = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

interface Room {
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

interface Booking {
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

interface Bill {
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
  rooms_data: string; // JSON string of rooms
  base_price: number;
  gst_amount: number;
  dsda_charge?: number;
  total_amount: number;
  bill_type: 'GST' | 'Normal';
  created_at: string;
  company_name?: string;
  company_address?: string;
}

interface AvailabilityResult {
  available: boolean;
  rooms: Room[];
}

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [departureTime, setDepartureTime] = useState('09:30');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestGST, setGuestGST] = useState('');
  const [guestAddress, setGuestAddress] = useState('');
  const [advancePayment, setAdvancePayment] = useState('0');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [roomAcTypes, setRoomAcTypes] = useState<Record<number, 'AC' | 'Non-AC'>>({});
  const [roomGeyserTypes, setRoomGeyserTypes] = useState<Record<number, 'Geyser' | 'Non Geyser'>>({});
  const [roomGuests, setRoomGuests] = useState<Record<number, { adults: number; children: number }>>({});
  const [sameRateEnabled, setSameRateEnabled] = useState(false);
  const [sameRateValue, setSameRateValue] = useState('');
  const [result, setResult] = useState<AvailabilityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [lastBookedRooms, setLastBookedRooms] = useState<Room[]>([]);
  const [lastBookingDetails, setLastBookingDetails] = useState<{
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    checkIn: string;
    checkOut: string;
    departureTime: string;
    selectedPlan: string;
    adults: number;
    children: number;
    advancePayment: number;
    bookingId: string;
    bookedPrices: Record<number, number>;
    bookedGuests?: Record<number, { adults: number; children: number }>;
    whatsappStatus?: {
      attempted: boolean;
      sent: boolean;
      configured: boolean;
      to: string;
      error?: string;
      whatsapp_link: string;
      message_preview: string;
    };
    packageBill?: PackageBillRecord;
  } | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [billingTab, setBillingTab] = useState<'generate' | 'guest_bills'>('generate');
  const [manualBillScope, setManualBillScope] = useState<'normal' | 'gst' | 'both'>('both');
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [justLoggedOut, setJustLoggedOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const authTokenRef = React.useRef<string | null>(null);
  authTokenRef.current = authToken;
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [folioLedger, setFolioLedger] = useState<FolioLedgerMap>({});
  const [savingFolio, setSavingFolio] = useState(false);
  const [hkStatus, setHkStatus] = useState<HousekeepingStatusMap>({});
  const [maintenanceBlocks, setMaintenanceBlocks] = useState<RoomMaintenanceBlock[]>([]);
  const [savingHkStatus, setSavingHkStatus] = useState(false);
  const [reviewUrl, setReviewUrl] = useState<string>(DEFAULT_GOOGLE_REVIEW_URL);
  const [reviewTemplate, setReviewTemplate] = useState<string>(DEFAULT_REVIEW_TEMPLATE);
  const [reviewStatus, setReviewStatus] = useState<ReviewStatusMap>({});
  const [savingReviewSettings, setSavingReviewSettings] = useState(false);
  const [folioBookingKey, setFolioBookingKey] = useState<string | null>(null);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);

  // Guest CRM Marketing & Check-in Wizard State
  const [showMarketingModal, setShowMarketingModal] = useState(false);
  const [campaignTemplateType, setCampaignTemplateType] = useState<'review' | 'festive' | 'loyalty'>('review');
  const [showCheckInWizard, setShowCheckInWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardData, setWizardData] = useState({
    guest_name: '',
    guest_phone: '',
    guest_email: '',
    room_number: '101',
    check_in: getLocalDateString(),
    check_out: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return getLocalDateString(d);
    })(),
    rate: '2000',
    advance: '500'
  });

  // AI Assistant Chatbot State
  const [aiMessages, setAiMessages] = useState<{
    id: string;
    sender: 'user' | 'ai';
    text: string;
    timestamp: string;
    bookingDetails?: any;
    billDetails?: any;
    bookingsList?: any[];
    roomsList?: any[];
  }[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: "Welcome to the Quick Booking Desk.\n\nShare stay details in plain text (guest name, check-in date, check-out date, room number or type, and nightly rate) to create a reservation and generate the invoice automatically.",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [aiInputText, setAiInputText] = useState('');
  
  // Reminders Selection Tab State
  const [activeRemindersTab, setActiveRemindersTab] = useState<'telegram' | 'whatsapp' | 'whatsapp_bill'>('whatsapp');
  
  // 1) Daily Cron / Morning Summary WhatsApp Configuration (Existing — kept completely separate)
  const [waPhone, setWaPhone] = useState(localStorage.getItem('wa_phone') || '8777264725');
  const [waProvider, setWaProvider] = useState<'twilio' | 'meta'>((localStorage.getItem('wa_provider') as 'twilio' | 'meta') || 'meta');
  
  const [waTwilioSid, setWaTwilioSid] = useState(localStorage.getItem('wa_twilio_sid') || '');
  const [waTwilioToken, setWaTwilioToken] = useState(localStorage.getItem('wa_twilio_token') || '');
  const [waTwilioNumber, setWaTwilioNumber] = useState(localStorage.getItem('wa_twilio_number') || 'whatsapp:+14155238886');
  
  const [waMetaPhoneId, setWaMetaPhoneId] = useState(localStorage.getItem('wa_meta_phone_id') || '');
  const [waMetaToken, setWaMetaToken] = useState(localStorage.getItem('wa_meta_token') || '');

  // 2) Guest Booking Bill Auto-Send WhatsApp Configuration (Completely separate API & sender number)
  const [waBillProvider, setWaBillProvider] = useState<'twilio' | 'meta'>('meta');
  const [waBillTestPhone, setWaBillTestPhone] = useState('');
  const [waBillTwilioSid, setWaBillTwilioSid] = useState('');
  const [waBillTwilioToken, setWaBillTwilioToken] = useState('');
  const [waBillTwilioNumber, setWaBillTwilioNumber] = useState('whatsapp:+14155238886');
  const [waBillMetaPhoneId, setWaBillMetaPhoneId] = useState('');
  const [waBillMetaToken, setWaBillMetaToken] = useState('');
  const [waBillSendingTest, setWaBillSendingTest] = useState(false);
  const [waBillStatusMessage, setWaBillStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [waAutoSendBill, setWaAutoSendBill] = useState(true);
  const [sendBillOnWhatsApp, setSendBillOnWhatsApp] = useState(true);
  const [waResending, setWaResending] = useState(false);
  const [waResendFeedback, setWaResendFeedback] = useState<{ type: 'success' | 'error'; text: string; whatsappLink?: string; bookingId?: string } | null>(null);
  
  const [waSendingTest, setWaSendingTest] = useState(false);
  const [waSendingDaily, setWaSendingDaily] = useState(false);
  const [waStatusMessage, setWaStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveWaSettings = async () => {
    localStorage.setItem('wa_phone', waPhone);
    localStorage.setItem('wa_provider', waProvider);
    localStorage.setItem('wa_twilio_sid', waTwilioSid);
    localStorage.setItem('wa_twilio_token', waTwilioToken);
    localStorage.setItem('wa_twilio_number', waTwilioNumber);
    localStorage.setItem('wa_meta_phone_id', waMetaPhoneId);
    localStorage.setItem('wa_meta_token', waMetaToken);
    
    setWaStatusMessage({ type: 'success', text: 'Saving Daily Summary WhatsApp settings to database...' });
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wa_phone: waPhone,
          wa_provider: waProvider,
          wa_twilio_sid: waTwilioSid,
          wa_twilio_token: waTwilioToken,
          wa_twilio_number: waTwilioNumber,
          wa_meta_phone_id: waMetaPhoneId,
          wa_meta_token: waMetaToken
        })
      });
      const data = await res.json();
      if (data.success) {
        setWaStatusMessage({ type: 'success', text: 'Daily Summary WhatsApp settings saved successfully!' });
      } else {
        setWaStatusMessage({ type: 'error', text: `Saved to browser only. DB error: ${data.error || 'Check server logs.'}` });
      }
    } catch (err: any) {
      setWaStatusMessage({ type: 'error', text: `Saved to browser only. network error: ${err.message}` });
    }
    setTimeout(() => setWaStatusMessage(null), 4000);
  };

  const handleSaveWaBillSettings = async () => {
    const cleanPhone = waBillTestPhone.trim();
    const cleanSid = waBillTwilioSid.trim();
    const cleanTwilioToken = waBillTwilioToken.trim();
    const cleanTwilioNumber = waBillTwilioNumber.trim();
    const cleanMetaPhoneId = waBillMetaPhoneId.trim();
    const cleanMetaToken = waBillMetaToken.trim().replace(/^Bearer\s+/i, '').trim();

    setWaBillTestPhone(cleanPhone);
    setWaBillTwilioSid(cleanSid);
    setWaBillTwilioToken(cleanTwilioToken);
    setWaBillTwilioNumber(cleanTwilioNumber);
    setWaBillMetaPhoneId(cleanMetaPhoneId);
    setWaBillMetaToken(cleanMetaToken);

    setWaBillStatusMessage({ type: 'success', text: 'Saving Guest Booking Bill WhatsApp API settings...' });
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wa_bill_provider: waBillProvider,
          wa_bill_test_phone: cleanPhone,
          wa_bill_twilio_sid: cleanSid,
          wa_bill_twilio_token: cleanTwilioToken,
          wa_bill_twilio_number: cleanTwilioNumber,
          wa_bill_meta_phone_id: cleanMetaPhoneId,
          wa_bill_meta_token: cleanMetaToken,
          wa_auto_send_bill: String(waAutoSendBill)
        })
      });
      const data = await res.json();
      if (data.success) {
        setWaBillStatusMessage({ type: 'success', text: 'Guest Booking Bill WhatsApp API saved separately in database!' });
      } else {
        setWaBillStatusMessage({ type: 'error', text: `Failed to save: ${data.error || 'Check server logs.'}` });
      }
    } catch (err: any) {
      setWaBillStatusMessage({ type: 'error', text: `Network error: ${err.message}` });
    }
    setTimeout(() => setWaBillStatusMessage(null), 5000);
  };

  const handleTestWhatsAppBill = async () => {
    setWaBillSendingTest(true);
    setWaBillStatusMessage(null);
    const cleanPhone = waBillTestPhone.trim();
    const cleanMetaToken = waBillMetaToken.trim().replace(/^Bearer\s+/i, '').trim();
    try {
      const res = await apiFetch('/api/whatsapp/test-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          provider: waBillProvider,
          twilioSid: waBillTwilioSid.trim(),
          twilioToken: waBillTwilioToken.trim(),
          twilioNumber: waBillTwilioNumber.trim(),
          metaPhoneId: waBillMetaPhoneId.trim(),
          metaToken: cleanMetaToken
        })
      });
      const data = await res.json().catch(() => ({ success: false, error: `Request failed (HTTP ${res.status})` }));
      if (data.success) {
        setWaBillStatusMessage({ type: 'success', text: data.message || `Booking Bill API test sent to ${cleanPhone}!` });
      } else {
        setWaBillStatusMessage({ type: 'error', text: data.error || 'Connection failed. Check your WhatsApp API credentials in Settings.' });
      }
    } catch (err: any) {
      setWaBillStatusMessage({ type: 'error', text: `Error: ${err.message || 'Check network connection.'}` });
    } finally {
      setWaBillSendingTest(false);
    }
  };

  const handleTestWhatsApp = async () => {
    setWaSendingTest(true);
    setWaStatusMessage(null);
    const cleanPhone = waPhone.trim();
    const cleanMetaToken = waMetaToken.trim().replace(/^Bearer\s+/i, '').trim();
    try {
      const res = await apiFetch('/api/whatsapp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          provider: waProvider,
          twilioSid: waTwilioSid.trim(),
          twilioToken: waTwilioToken.trim(),
          twilioNumber: waTwilioNumber.trim(),
          metaPhoneId: waMetaPhoneId.trim(),
          metaToken: cleanMetaToken
        })
      });
      const data = await res.json().catch(() => ({ success: false, error: `Request failed (HTTP ${res.status})` }));
      if (data.success) {
        setWaStatusMessage({ type: 'success', text: `Test connection successful! Welcome message sent to ${cleanPhone}.` });
      } else {
        setWaStatusMessage({ type: 'error', text: data.error || 'Connection failed. Check your WhatsApp API credentials in Settings.' });
      }
    } catch (err: any) {
      setWaStatusMessage({ type: 'error', text: `Error: ${err.message || 'Check network connection.'}` });
    } finally {
      setWaSendingTest(false);
    }
  };

  const handleSendDailyStaysReport = async () => {
    setWaSendingDaily(true);
    setWaStatusMessage(null);
    try {
      const res = await apiFetch('/api/whatsapp/send-daily-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: waPhone,
          provider: waProvider,
          twilioSid: waTwilioSid,
          twilioToken: waTwilioToken,
          twilioNumber: waTwilioNumber,
          metaPhoneId: waMetaPhoneId,
          metaToken: waMetaToken
        })
      });
      const data = await res.json();
      if (data.success) {
        setWaStatusMessage({ type: 'success', text: `Daily stays report successfully sent to ${waPhone}!` });
      } else {
        let errorMsg = `Failed to send report: ${data.error || 'Check details.'}`;
        if (data.details) {
          if (data.details.error && data.details.error.message) {
            errorMsg += ` (Meta API: ${data.details.error.message})`;
          } else if (data.details.message) {
            errorMsg += ` (Details: ${data.details.message})`;
          } else {
            errorMsg += ` (Details: ${JSON.stringify(data.details)})`;
          }
        }
        setWaStatusMessage({ type: 'error', text: errorMsg });
      }
    } catch (err: any) {
      setWaStatusMessage({ type: 'error', text: `Error: ${err.message || 'Check network connection.'}` });
    } finally {
      setWaSendingDaily(false);
    }
  };

  // Telegram Reminders Configuration States
  const [tgToken, setTgToken] = useState(localStorage.getItem('tg_token') || '');
  const [tgChatId, setTgChatId] = useState(localStorage.getItem('tg_chat_id') || '');
  const [tgForwardToWa, setTgForwardToWa] = useState<boolean>(localStorage.getItem('tg_forward_to_wa') !== 'false');
  const [tgSendingTest, setTgSendingTest] = useState(false);
  const [tgSendingDaily, setTgSendingDaily] = useState(false);
  const [tgStatusMessage, setTgStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSaveTgSettings = async () => {
    localStorage.setItem('tg_token', tgToken);
    localStorage.setItem('tg_chat_id', tgChatId);
    localStorage.setItem('tg_forward_to_wa', String(tgForwardToWa));
    
    setTgStatusMessage({ type: 'success', text: 'Saving Telegram keys to database & registering auto-reply webhook...' });
    
    try {
      // Save keys in database
      const settingsRes = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tg_token: tgToken,
          tg_chat_id: tgChatId,
          tg_forward_to_wa: String(tgForwardToWa)
        })
      });
      const settingsData = await settingsRes.json();
      
      if (!settingsData.success) {
        setTgStatusMessage({ type: 'error', text: `Saved locally, but failed to save in Database: ${settingsData.error}` });
        return;
      }
      
      // Auto-register webhook with Telegram
      const webhookRes = await apiFetch('/api/telegram/setup-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tgToken })
      });
      const webhookData = await webhookRes.json();
      
      if (webhookData.success) {
        setTgStatusMessage({ 
          type: 'success', 
          text: 'Success! Telegram configurations saved and automated chat bot auto-reply activated! Send any message to your bot to test it.' 
        });
      } else {
        setTgStatusMessage({ 
          type: 'error', 
          text: 'Saved configurations, but failed to register webhook with Telegram: ' + (webhookData.error || 'Check details.') 
        });
      }
    } catch (err: any) {
      setTgStatusMessage({ type: 'error', text: `Failed to register online: ${err.message || err}` });
    }
    setTimeout(() => setTgStatusMessage(null), 8000);
  };

  const handleTestTelegram = async () => {
    setTgSendingTest(true);
    setTgStatusMessage(null);
    try {
      const res = await apiFetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: tgChatId,
          token: tgToken
        })
      });
      const data = await res.json();
      if (data.success) {
        setTgStatusMessage({ type: 'success', text: `Test connection successful! Verification message sent to Telegram Chat ID: ${tgChatId}.` });
      } else {
        setTgStatusMessage({ type: 'error', text: `Connection failed: ${data.error || 'Check details.'}` });
      }
    } catch (err: any) {
      setTgStatusMessage({ type: 'error', text: `Error: ${err.message || 'Check network connection.'}` });
    } finally {
      setTgSendingTest(false);
    }
  };

  const handleSendDailyTelegramReport = async () => {
    setTgSendingDaily(true);
    setTgStatusMessage(null);
    try {
      const res = await apiFetch('/api/telegram/send-daily-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: tgChatId,
          token: tgToken
        })
      });
      const data = await res.json();
      if (data.success) {
        setTgStatusMessage({ type: 'success', text: `Daily stays report successfully sent to Telegram!` });
      } else {
        setTgStatusMessage({ type: 'error', text: `Failed to send report: ${data.error || 'Check details.'}` });
      }
    } catch (err: any) {
      setTgStatusMessage({ type: 'error', text: `Error: ${err.message || 'Check network connection.'}` });
    } finally {
      setTgSendingDaily(false);
    }
  };

  const [aiLoading, setAiLoading] = useState(false);
  const [showQuickForm, setShowQuickForm] = useState(false);

  const [aiQuickForm, setAiQuickForm] = useState({
    guest_name: '',
    guest_phone: '',
    guest_email: '',
    guest_address: '',
    guest_gst: '',
    check_in: getLocalDateString(),
    check_out: (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return getLocalDateString(d);
    })(),
    room_number: '101',
    room_type: 'Standard',
    price_per_night: '2000',
    bill_type: 'GST' as 'GST' | 'Normal',
    advance_payment: '0'
  });

  const handleSendAiMessage = async (customText?: string, formPayload?: any) => {
    const textToSend = customText || aiInputText;
    if (!textToSend.trim() && !formPayload) return;

    const userMsgId = Date.now().toString();
    const userMsgText = formPayload 
      ? `Auto-Generate Booking & Bill for ${formPayload.guest_name} (Room ${formPayload.room_number}, ${formPayload.check_in} to ${formPayload.check_out}, Rate: Rs. ${formPayload.price_per_night})` 
      : textToSend;

    const newMsg = {
      id: userMsgId,
      sender: 'user' as const,
      text: userMsgText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setAiMessages(prev => [...prev, newMsg]);
    if (!customText && !formPayload) setAiInputText('');
    setAiLoading(true);

    try {
      const res = await apiFetch('/api/ai/booking-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          quickFormData: formPayload
        })
      });

      const data = await res.json();

      if (data.success) {
        const aiReply = {
          id: (Date.now() + 1).toString(),
          sender: 'ai' as const,
          text: data.aiMessage || "Processed successfully!",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          bookingDetails: data.bookingDetails,
          billDetails: data.billDetails,
          bookingsList: data.bookings,
          roomsList: data.rooms
        };
        setAiMessages(prev => [...prev, aiReply]);

        fetchBookings();
        fetchBills();
      } else {
        setAiMessages(prev => [...prev, {
          id: (Date.now() + 1).toString(),
          sender: 'ai' as const,
          text: `Error: ${data.error || 'Failed to process request.'}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      }
    } catch (err: any) {
      setAiMessages(prev => [...prev, {
        id: (Date.now() + 1).toString(),
        sender: 'ai' as const,
        text: `Network Error: ${err.message || 'Failed to connect to AI server.'}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    } finally {
      setAiLoading(false);
    }
  };

  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<string>('');

  const getBillPdfBlob = async (bill: Bill) => {
    const rooms = JSON.parse(bill.rooms_data || '[]');
    const fakeBooking: any = {
      booking_id: bill.booking_id || bill.invoice_id,
      invoice_id: bill.invoice_id,
      guest_name: bill.guest_name,
      guest_phone: bill.guest_phone,
      guest_email: bill.guest_email,
      guest_address: bill.guest_address,
      guest_gst: bill.guest_gst,
      check_in: bill.check_in,
      check_out: bill.check_out,
      dsda_charge: 0,
      room_price: rooms[0]?.room_price || 0,
      room_number: rooms[0]?.room_number || '',
      room_type: rooms[0]?.room_type || '',
      company_name: rooms[0]?.company_name || bill.company_name || '',
      company_address: rooms[0]?.company_address || bill.company_address || '',
      advance_payment: 0
    };

    const fakeGroupBookings: any[] = rooms.map((r: any, idx: number) => ({
      ...fakeBooking,
      id: Date.now() + idx,
      room_number: r.room_number,
      room_type: r.room_type,
      room_price: r.room_price,
      company_name: r.company_name || '',
      company_address: r.company_address || ''
    }));

    let doc: any;
    if (bill.bill_type === 'GST') {
      doc = await generateGSTBillPDF(fakeBooking, true, fakeGroupBookings, true, true, bill.created_at);
    } else {
      doc = await downloadReceiptForBooking(fakeBooking, true, fakeGroupBookings, true, true, bill.created_at);
    }

    const pdfBlob = doc ? (doc.output('blob') as Blob) : null;
    const cleanGuestName = (bill.guest_name || 'Guest').replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = bill.invoice_id ? `${bill.invoice_id}_${cleanGuestName}.pdf` : `${cleanGuestName}_Bill_${bill.id}.pdf`;
    return { fileName, pdfBlob };
  };

  const downloadBillsAsZip = async (billsToExport: Bill[], zipTitleName: string) => {
    if (billsToExport.length === 0) {
      alert("No bills found to download.");
      return;
    }
    setIsZipping(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder(zipTitleName) || zip;

      for (let i = 0; i < billsToExport.length; i++) {
        const bill = billsToExport[i];
        setZipProgress(`Generating PDF ${i + 1} of ${billsToExport.length}...`);
        const { fileName, pdfBlob } = await getBillPdfBlob(bill);
        if (pdfBlob) {
          folder.file(fileName, pdfBlob);
        }
      }

      setZipProgress("Compressing into ZIP archive...");
      const content = await zip.generateAsync({ type: 'blob' });

      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `${zipTitleName}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
    } catch (error: any) {
      console.error("Error creating ZIP:", error);
      alert(`Failed to create ZIP: ${error.message || error}`);
    } finally {
      setIsZipping(false);
      setZipProgress('');
    }
  };

  const [isListening, setIsListening] = useState<boolean>(false);

  const handleVoiceInput = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser. Please use Chrome or Edge.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event: any) => {
      const speechResult = event.results[0][0].transcript;
      setAiInputText(prev => (prev ? prev + ' ' + speechResult : speechResult));
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const [allBookings, setAllBookings] = useState<Booking[]>([]);
  const [allBills, setAllBills] = useState<Bill[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [guests, setGuests] = useState<{
    guest_name: string;
    booking_count: number;
    total_stays?: number;
    last_stay: string;
    last_check_out?: string;
    last_room_rate?: number;
    last_room_type?: string;
    last_plan?: string;
    guest_phone: string;
    guest_email: string;
    guest_gst?: string;
    guest_address?: string;
  }[]>([]);
  const [phoneLookupLoading, setPhoneLookupLoading] = useState(false);
  const [phoneLookupResult, setPhoneLookupResult] = useState<{
    found: boolean;
    guest: any;
    stays: any[];
  } | null>(null);
  const [showPastStays, setShowPastStays] = useState(false);
  const [manualPhoneLookupResult, setManualPhoneLookupResult] = useState<{
    found: boolean;
    guest: any;
    stays: any[];
  } | null>(null);
  const [manualPhoneLookupLoading, setManualPhoneLookupLoading] = useState(false);
  const [selectedGuest, setSelectedGuest] = useState<string | null>(null);
  const [guestBookings, setGuestBookings] = useState<Booking[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'upcoming' | 'past'>('all');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'confirmed' | 'cancelled'>('all');
  const [selectedRoomIds, setSelectedRoomIds] = useState<number[]>([]);
  const [customPrices, setCustomPrices] = useState<Record<number, number>>({});
  const [selectedBillMonth, setSelectedBillMonth] = useState<string>(getLocalDateString().slice(0, 7));
  const [showManualBill, setShowManualBill] = useState(false);
  const [manualBookingId, setManualBookingId] = useState('');
  const [manualInvoiceId, setManualInvoiceId] = useState('');
  const [manualBillData, setManualBillData] = useState({
    guest_name: '',
    guest_phone: '',
    guest_email: '',
    guest_address: '',
    guest_gst: '',
    company_name: '',
    company_address: '',
    show_company: false,
    rooms: [{ room_number: '', room_type: '', room_price: 0, ac_type: 'Non-AC' as 'AC' | 'Non-AC', geyser_type: 'Non Geyser' as 'Geyser' | 'Non Geyser' }],
    check_in: getLocalDateString(),
    check_out: getLocalDateString(new Date(Date.now() + 86400000)),
    bill_date: getLocalDateString()
  });
  const [billDate, setBillDate] = useState(getLocalDateString());
  const [fetchingGST, setFetchingGST] = useState(false);
  const [fetchingAI, setFetchingAI] = useState(false);
  const [gstConfig, setGstConfig] = useState<{configured: boolean, providers: any} | null>(null);
  const [isRetrieving, setIsRetrieving] = useState(false);
  const [connectionInfo, setConnectionInfo] = useState<any>(null);
  const [checkingConnection, setCheckingConnection] = useState(false);

  const runConnectivityTest = async () => {
    setCheckingConnection(true);
    try {
      const res = await apiFetch('/api/health');
      const data = await res.json();
      setConnectionInfo(data);
    } catch (err) {
      setConnectionInfo({ error: "Failed to reach health endpoint. The server might be down or restarting." });
    } finally {
      setCheckingConnection(false);
    }
  };

  const retrieveDeletedBookings = async () => {
    setIsRetrieving(true);
    try {
      const res = await apiFetch('/api/bookings/retrieve', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert(`${data.count} bookings retrieved successfully!`);
        fetchBookings();
        fetchGuests();
      } else {
        alert(data.error || "Failed to retrieve bookings");
      }
    } catch (error) {
      console.error("Error retrieving bookings:", error);
      alert("An error occurred while retrieving bookings");
    } finally {
      setIsRetrieving(false);
    }
  };

  useEffect(() => {
    const checkGstStatus = async () => {
      try {
        const res = await apiFetch('/api/gst-status');
        if (res.status === 429) {
          console.warn("GST status rate limited (429), retrying later.");
          return;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        try {
          const data = JSON.parse(text);
          setGstConfig(data);
        } catch {
          console.warn("GST status response was not valid JSON:", text);
        }
      } catch (error) {
        console.error("Error checking GST status", error);
      }
    };
    const checkHealth = async () => {
      try {
        const res = await apiFetch('/api/health');
        if (res.status === 429) {
          console.warn("Health check rate limited (429), assuming server active.");
          setIsConnected(true);
          return;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        try {
          const data = JSON.parse(text);
          setIsNetlify(!!(data.isNetlify || data.isVercel || data.isServerless));
          setIsConnected(data.status === 'ok');
        } catch {
          if (/rate exceeded/i.test(text)) {
            setIsConnected(true);
            return;
          }
          console.warn("Health check response was not valid JSON:", text);
          setIsConnected(false);
        }
      } catch (error) {
        console.error("Error checking health", error);
        setIsConnected(false);
      }
    };
    if (!authToken) {
      checkHealth();
    } else if (currentUser && currentUser.role !== 'HOUSE_KEEPING') {
      checkGstStatus();
    }
  }, [authToken, currentUser?.role]);

  // Register 401 handler for expired/invalid in-memory staff sessions
  useEffect(() => {
    setApiUnauthorizedHandler(() => {
      authTokenRef.current = null;
      setAuthToken(null);
      setCurrentUser(null);
      setRooms([]);
      setAllBookings([]);
      setAllBills([]);
      setGuests([]);
    });
    return () => {
      setApiUnauthorizedHandler(null);
    };
  }, []);

  // Ensure activeView stays within the signed-in role's allowed pages
  useEffect(() => {
    if (!currentUser) return;
    const allowed = ROLE_ALLOWED_VIEWS[currentUser.role] || [];
    if (allowed.length > 0 && !allowed.includes(activeView)) {
      setActiveView(allowed[0]);
    }
  }, [currentUser, activeView]);

  const fetchGSTDetails = async (gstin: string, target: 'booking' | 'manual' = 'manual') => {
    if (gstin.length !== 15) return;
    
    // Check cache first for "FAST fetch"
    const cacheKey = `gst_cache_${gstin}`;
    const cachedData = localStorage.getItem(cacheKey);
    if (cachedData) {
      try {
        const data = JSON.parse(cachedData);
        if (target === 'booking') {
          setGuestName(data.name);
          setGuestAddress(data.address);
        } else {
          setManualBillData(prev => ({
            ...prev,
            guest_name: data.name,
            guest_address: data.address
          }));
        }
        return; // Instant return from cache
      } catch (e) {
        localStorage.removeItem(cacheKey);
      }
    }

    setFetchingGST(true);
    setFetchingAI(false);
    
    try {
      const res = await apiFetch(`/api/gst-verify/${gstin}`);
      const data = await res.json();

      if (res.ok && data.success) {
        // Cache the successful result
        localStorage.setItem(cacheKey, JSON.stringify({ name: data.name, address: data.address }));
        
        if (target === 'booking') {
          setGuestName(data.name);
          setGuestAddress(data.address);
        } else {
          setManualBillData(prev => ({
            ...prev,
            guest_name: data.name,
            guest_address: data.address
          }));
        }
      } else {
        console.log("Backend GST fetch failed or inactive.", data?.error);
        const errMsg = data?.error || "Could not fetch GST details automatically. Please enter manually or check the GSTIN.";
        alert(errMsg);
      }
    } catch (error) {
      console.error("GST Fetch error", error);
      alert("Could not fetch GST details. Please enter manually or check the GSTIN.");
    } finally {
      setFetchingGST(false);
    }
  };

  const [showReview, setShowReview] = useState(false);
  const [dailyBookingsDate, setDailyBookingsDate] = useState(getLocalDateString());
  const [ws, setWs] = useState<WebSocket | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [isNetlify, setIsNetlify] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  
  // Settings State
  const [hotelSettings, setHotelSettings] = useState({
    hotel_name: 'LuxeStay',
    hotel_address: '',
    contact_info: '',
    logo_url: '',
    theme: 'emerald',
    gst_number: '',
    state_code: '19', // Default to West Bengal or similar
    logo_position: 'left' as 'left' | 'center' | 'right'
  });
  const [updatingSettings, setUpdatingSettings] = useState(false);

  useEffect(() => {
    if (showManualBill) {
      if (!manualBookingId) {
        setManualBookingId(`MANUAL-${Date.now()}`);
      }
      const mockBooking = {
        booking_id: manualBookingId || `MANUAL-${Date.now()}`,
        check_in: manualBillData.check_in,
        check_out: manualBillData.check_out,
      };
      const invId = getInvoiceId(mockBooking, manualBillData.bill_date);
      setManualInvoiceId(invId);
    } else {
      setManualBookingId('');
      setManualInvoiceId('');
    }
  }, [showManualBill, manualBillData.bill_date, manualBillData.check_in, manualBillData.check_out, manualBookingId, allBills]);
  
  const [newRoom, setNewRoom] = useState({
    room_number: '',
    type: 'Double Bed Room',
    price: '',
    plan: 'Only Room',
    description: ''
  });
  const [addingRoom, setAddingRoom] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [editGuestName, setEditGuestName] = useState('');
  const [editGuestEmail, setEditGuestEmail] = useState('');
  const [editGuestPhone, setEditGuestPhone] = useState('');
  const [editCheckIn, setEditCheckIn] = useState('');
  const [editCheckOut, setEditCheckOut] = useState('');
  const [editRoomAmenities, setEditRoomAmenities] = useState<
    Record<number, { ac_type: 'AC' | 'Non-AC'; geyser_type: 'Geyser' | 'Non Geyser' }>
  >({});
  const [editRoomPrices, setEditRoomPrices] = useState<Record<number, number>>({});
  const [editBookingError, setEditBookingError] = useState('');
  const [updatingBooking, setUpdatingBooking] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('Only Room');
  const [bookingPackageRows, setBookingPackageRows] = useState<PackageBillLineItem[]>([
    { id: 'BR-1', label: '', persons: 2, days: 1, ratePerPersonPerDay: 1000 },
  ]);
  const [bookingPackageDetails, setBookingPackageDetails] = useState('Room Stay + Breakfast, Lunch & Dinner');
  const [applyPackageAsRoomRate, setApplyPackageAsRoomRate] = useState(true);

  const calculateNights = (start: string, end: string) => {
    if (!start || !end) return 0;
    const diff = new Date(end).getTime() - new Date(start).getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  const performCheckAvailability = useCallback(async () => {
    if (!checkIn || !checkOut || !authToken || currentUser?.role === 'HOUSE_KEEPING') return;
    
    setLoading(true);
    try {
      const params = new URLSearchParams({
        room_number: roomNumber,
        check_in: checkIn,
        check_out: checkOut
      });
      const res = await apiFetch(`/api/availability?${params}`);
      if (res.status === 429) {
        console.warn("Availability check rate limited (429). Retaining existing results.");
        return;
      }
      const rawText = await res.text();
      if (/rate exceeded/i.test(rawText)) {
        console.warn("Availability check hit proxy rate limit. Retaining existing results.");
        return;
      }
      if (!res.ok) return;
      const data = JSON.parse(rawText);
      setResult(data);
      if (data.available && data.rooms.length > 0) {
        setSelectedPlan(data.rooms[0].plan || 'Only Room');
        const availableIds = data.rooms.map((r: Room) => r.id);
        setSelectedRoomIds(prev => prev.filter(id => availableIds.includes(id)));
      } else {
        setSelectedRoomIds([]);
      }
    } catch (error) {
      console.error("Error checking availability:", error);
    } finally {
      setLoading(false);
    }
  }, [checkIn, checkOut, roomNumber, authToken, currentUser?.role]);

  const safeFetchJson = async (url: string, options?: RequestInit) => {
    try {
      const res = await apiFetch(url, options);
      if (res.status === 429) {
        console.warn(`Rate limit hit (429) on ${url}. Retaining existing state.`);
        return { rateLimited: true };
      }
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok) {
        if (contentType.includes("application/json")) {
          const data = await res.json();
          const msg = data.error || `HTTP ${res.status}`;
          if (/rate exceeded|too many requests/i.test(String(msg))) {
            console.warn(`Rate limit hit on ${url}. Retaining existing state.`);
            return { rateLimited: true };
          }
          throw new Error(msg);
        } else {
          const text = await res.text();
          if (/rate exceeded|too many requests/i.test(text)) {
            console.warn(`Rate limit hit on ${url}. Retaining existing state.`);
            return { rateLimited: true };
          }
          throw new Error(text || `HTTP ${res.status}`);
        }
      }
      if (contentType.includes("application/json")) {
        return await res.json();
      }
      const text = await res.text();
      if (/rate exceeded|too many requests/i.test(text)) {
        console.warn(`Rate limit hit on ${url}. Retaining existing state.`);
        return { rateLimited: true };
      }
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    } catch (e: any) {
      const msg = e.message || String(e);
      if (/rate exceeded|too many requests/i.test(msg)) {
        console.warn(`Rate limit hit on ${url}. Retaining existing state.`);
        return { rateLimited: true };
      }
      throw new Error(msg);
    }
  };

  const fetchRooms = async () => {
    try {
      const data = await safeFetchJson('/api/rooms');
      if (data && data.rateLimited) return;
      if (data && data.error) {
        setDbError(data.error);
        return;
      }
      setRooms(Array.isArray(data) ? data : []);
      setDbError(null);
    } catch (error: any) {
      console.error("Error fetching rooms:", error.message || error);
    }
  };

  const fetchBills = async () => {
    try {
      const data = await safeFetchJson('/api/bills');
      if (data && data.error) {
        console.error("Server error fetching bills:", data.error);
        return;
      }
      setAllBills(Array.isArray(data) ? data : []);
    } catch (error: any) {
      console.error("Network or parsing error fetching bills:", error.message || error);
    }
  };

  const saveBillToDb = async (booking: Booking, billType: 'GST' | 'Normal', totalAmount: number, basePrice: number, gstAmount: number, dsdaCharge: number, groupBookings: Booking[], invoiceId: string, customDate?: string | Date) => {
    try {
      const billData = {
        invoice_id: invoiceId,
        booking_id: booking.booking_id,
        guest_name: booking.guest_name,
        guest_phone: booking.guest_phone,
        guest_email: booking.guest_email,
        guest_address: (booking as any).guest_address || '',
        guest_gst: (booking as any).guest_gst || '',
        check_in: booking.check_in,
        check_out: booking.check_out,
        rooms_data: JSON.stringify(groupBookings.map(b => ({
          room_number: b.room_number,
          room_type: b.room_type,
          room_price: b.room_price,
          ac_type: (b as any).ac_type || roomAcTypes[b.room_id] || (b as any).rooms?.ac_type || 'Non-AC',
          geyser_type: (b as any).geyser_type || roomGeyserTypes[b.room_id] || (b as any).rooms?.geyser_type || 'Non Geyser',
          company_name: b.company_name,
          company_address: b.company_address
        }))),
        base_price: basePrice,
        gst_amount: gstAmount,
        dsda_charge: 0,
        total_amount: totalAmount,
        bill_type: billType,
        created_at: customDate ? (typeof customDate === 'string' ? new Date(customDate).toISOString() : customDate.toISOString()) : undefined
      };

      await apiFetch('/api/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(billData)
      });
      fetchBills();
      fetchBookings();
    } catch (error) {
      console.error("Error saving bill to DB:", error);
    }
  };

  const downloadBillFromHistory = async (bill: Bill) => {
    const rooms = JSON.parse(bill.rooms_data || '[]');
    const fakeBooking: any = {
      booking_id: bill.booking_id || bill.invoice_id,
      invoice_id: bill.invoice_id,
      guest_name: bill.guest_name,
      guest_phone: bill.guest_phone,
      guest_email: bill.guest_email,
      guest_address: bill.guest_address,
      guest_gst: bill.guest_gst,
      check_in: bill.check_in,
      check_out: bill.check_out,
      dsda_charge: 0,
      room_price: rooms[0]?.room_price || 0,
      room_number: rooms[0]?.room_number || '',
      room_type: rooms[0]?.room_type || '',
      company_name: rooms[0]?.company_name || bill.company_name || '',
      company_address: rooms[0]?.company_address || bill.company_address || '',
      advance_payment: 0
    };

    const fakeGroupBookings: any[] = rooms.map((r: any, idx: number) => ({
      ...fakeBooking,
      id: Date.now() + idx,
      room_number: r.room_number,
      room_type: r.room_type,
      room_price: r.room_price,
      ac_type: r.ac_type || 'Non-AC',
      geyser_type: r.geyser_type || 'Non Geyser',
      company_name: r.company_name || '',
      company_address: r.company_address || ''
    }));

    if (bill.bill_type === 'GST') {
      await generateGSTBillPDF(fakeBooking, true, fakeGroupBookings, true, false, bill.created_at);
    } else {
      await downloadReceiptForBooking(fakeBooking, true, fakeGroupBookings, true, false, bill.created_at);
    }
  };

  const saveFolioToDb = async (bookingKey: string, nextFolio: StayFolio) => {
    const updatedLedger: FolioLedgerMap = {
      ...folioLedger,
      [bookingKey]: nextFolio,
    };
    setFolioLedger(updatedLedger);
    setSavingFolio(true);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pms_folio_ledger: JSON.stringify(updatedLedger) }),
      });
      if (!res.ok) throw new Error('Failed to save folio ledger');
    } catch (error) {
      console.error('Error saving folio ledger:', error);
      alert('Could not save folio entry to database. Please try again.');
    } finally {
      setSavingFolio(false);
    }
  };

  const saveReviewSettings = async (nextUrl: string, nextTemplate: string): Promise<boolean> => {
    const cleanUrl = (nextUrl || '').trim() || DEFAULT_GOOGLE_REVIEW_URL;
    setSavingReviewSettings(true);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          review_google_url: cleanUrl,
          review_template: nextTemplate,
        }),
      });
      if (!res.ok) return false;
      setReviewUrl(cleanUrl);
      setReviewTemplate(nextTemplate);
      return true;
    } catch (err) {
      console.warn('Could not save review settings:', err);
      return false;
    } finally {
      setSavingReviewSettings(false);
    }
  };

  const setReviewSentStatus = async (reviewKey: string, sent: boolean) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 60);
    const cutoffStr = getLocalDateString(cutoff);

    const nextMap: ReviewStatusMap = {};
    Object.entries(reviewStatus).forEach(([k, val]) => {
      const datePrefix = k.split(':')[0];
      if (val && datePrefix >= cutoffStr) {
        nextMap[k] = val;
      }
    });

    if (sent) {
      nextMap[reviewKey] = new Date().toISOString();
    } else {
      delete nextMap[reviewKey];
    }

    setReviewStatus(nextMap);
    try {
      await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pms_review_requests: JSON.stringify(nextMap) }),
      });
    } catch (err) {
      console.warn('Could not save review request status:', err);
    }
  };

  const sendReviewRequestWhatsApp = (lead: Booking, customGroup?: Booking[]) => {
    const rawPhone = String(lead.guest_phone || '').replace(/\D/g, '');
    const waNumber =
      rawPhone.length === 10
        ? `91${rawPhone}`
        : rawPhone.length === 11 && rawPhone.startsWith('0')
        ? `91${rawPhone.slice(1)}`
        : rawPhone.length >= 11 && rawPhone.length <= 15
        ? rawPhone
        : '';
    if (!waNumber) {
      alert('Please add a valid guest mobile number first.');
      return;
    }
    const group =
      customGroup && customGroup.length > 0
        ? customGroup
        : lead.booking_id
        ? allBookings.filter((b) => b.booking_id === lead.booking_id && b.status === 'confirmed')
        : [lead];
    const roomNums = Array.from(
      new Set(
        (group.length > 0 ? group : [lead])
          .map((r) => String(r.room_number || '').trim())
          .filter((rn) => rn && rn !== 'N/A')
      )
    );
    const roomsText = roomNums.length > 0 ? roomNums.map((r) => `#${r}`).join(', ') : '—';
    const activeUrl = (reviewUrl || '').trim() || DEFAULT_GOOGLE_REVIEW_URL;
    const msg = (reviewTemplate || DEFAULT_REVIEW_TEMPLATE)
      .trim()
      .replace(/\{guest_name\}/gi, lead.guest_name || 'Guest')
      .replace(/\{hotel_name\}/gi, hotelSettings.hotel_name || 'Golden Peacock')
      .replace(/\{rooms\}/gi, roomsText)
      .replace(/\{check_out\}/gi, formatDateDDMMYYYY(lead.check_out))
      .replace(/\{review_link\}/gi, activeUrl);

    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    const coDate = String(lead.check_out || getLocalDateString()).split('T')[0];
    const key = `${coDate}:${lead.booking_id || String(lead.id)}`;
    setReviewSentStatus(key, true);
  };

  const toggleHkTaskDone = async (taskKey: string) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 14);
    const cutoffStr = getLocalDateString(cutoff);

    const nextMap: HousekeepingStatusMap = {};
    Object.entries(hkStatus).forEach(([k, v]) => {
      const datePrefix = k.split(':')[0];
      if (v && datePrefix >= cutoffStr) {
        nextMap[k] = true;
      }
    });
    if (hkStatus[taskKey]) {
      delete nextMap[taskKey];
    } else {
      nextMap[taskKey] = true;
    }

    setHkStatus(nextMap);
    setSavingHkStatus(true);
    try {
      await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pms_hk_status: JSON.stringify(nextMap) }),
      });
    } catch (error) {
      console.error('Error saving housekeeping status:', error);
    } finally {
      setSavingHkStatus(false);
    }
  };

  const persistMaintenanceBlocks = async (nextList: RoomMaintenanceBlock[]) => {
    setMaintenanceBlocks(nextList);
    const res = await apiFetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pms_maintenance_blocks: JSON.stringify(nextList) }),
    });
    if (!res.ok) {
      throw new Error('Failed to save maintenance blocks');
    }
  };

  const handleAddMaintenanceBlock = async (block: Omit<RoomMaintenanceBlock, 'id' | 'created_at'>) => {
    const newBlock: RoomMaintenanceBlock = {
      ...block,
      id: `MNT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      created_at: new Date().toISOString(),
    };
    await persistMaintenanceBlocks([...maintenanceBlocks, newBlock]);
  };

  const handleRemoveMaintenanceBlock = async (id: string) => {
    await persistMaintenanceBlocks(maintenanceBlocks.filter((m) => m.id !== id));
  };

  const saveUpdatedInvoice = async (updatedBill: Bill, downloadAfter: boolean) => {
    try {
      const res = await apiFetch(`/api/bills/${updatedBill.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedBill),
      });
      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || 'Failed to update invoice.');
      }
      const result = await res.json();
      const savedBill: Bill = result.data || updatedBill;
      setAllBills(prev => prev.map(b => (b.id === savedBill.id ? savedBill : b)));
      setEditingBill(null);
      if (downloadAfter) {
        await downloadBillFromHistory(savedBill);
      }
      fetchBills();
    } catch (error: any) {
      console.error('Error updating invoice:', error);
      alert(`Could not update invoice: ${error.message || 'Unknown error'}`);
    }
  };

  const deleteBill = async (id: number) => {
    if (!confirm("Are you sure you want to delete this bill?")) return;
    try {
      await apiFetch(`/api/bills/${id}`, { method: 'DELETE' });
      fetchBills();
    } catch (error) {
      console.error("Error deleting bill:", error);
    }
  };

  const clearAllBills = async () => {
    if (!confirm("Are you sure you want to clear all bill history? This cannot be undone.")) return;
    try {
      await apiFetch('/api/bills', { method: 'DELETE' });
      fetchBills();
    } catch (error) {
      console.error("Error clearing bills:", error);
    }
  };

  const normalizePhoneDigitsLocal = (phone?: string) => String(phone || '').replace(/\D/g, '');

  const phonesMatchLocal = (storedPhone?: string, queryDigits?: string) => {
    const stored = normalizePhoneDigitsLocal(storedPhone);
    const query = normalizePhoneDigitsLocal(queryDigits);
    if (!stored || !query || query.length < 7) return false;
    if (stored.length >= 10 && query.length >= 10) {
      return stored.slice(-10) === query.slice(-10);
    }
    return stored.endsWith(query) || stored.includes(query);
  };

  const formatShortDateDMY = (dateStr?: string) => {
    if (!dateStr) return '—';
    const clean = String(dateStr).split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
    return dateStr;
  };

  const formatLastStayedAgo = (checkInStr?: string) => {
    if (!checkInStr) return '';
    const clean = String(checkInStr).split('T')[0];
    const dt = new Date(`${clean}T00:00:00`);
    if (isNaN(dt.getTime())) return '';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.round((today.getTime() - dt.getTime()) / 86400000);
    if (diffDays < 0) return `Upcoming in ${Math.abs(diffDays)}d`;
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 30) return `${diffDays} days ago`;
    const months = Math.floor(diffDays / 30);
    if (months < 12) return `${months} ${months === 1 ? 'month' : 'months'} ago`;
    const years = Math.floor(diffDays / 365);
    return `${years} ${years === 1 ? 'year' : 'years'} ago`;
  };

  const buildLocalPhoneLookup = (rawPhone: string) => {
    const queryDigits = normalizePhoneDigitsLocal(rawPhone);
    if (queryDigits.length < 7) return null;
    const matched = allBookings.filter((b) => phonesMatchLocal(b.guest_phone, queryDigits));
    if (matched.length === 0) return { found: false, guest: null, stays: [] };

    const staysMap = new Map<string, any>();
    matched.forEach((b) => {
      const key = b.booking_id || `ID-${b.id}`;
      const rate = Number(b.room_price) || 0;
      const roomType = b.room_type || 'Room';
      const nights = Math.max(1, calculateNights(b.check_in, b.check_out));
      const existing = staysMap.get(key);
      if (!existing) {
        staysMap.set(key, {
          booking_id: b.booking_id || String(b.id),
          guest_name: b.guest_name || '',
          guest_phone: b.guest_phone || '',
          guest_email: b.guest_email || '',
          guest_gst: b.guest_gst || '',
          guest_address: b.guest_address || '',
          check_in: b.check_in || '',
          check_out: b.check_out || '',
          nights,
          plan: b.plan || 'Only Room',
          status: b.status || 'confirmed',
          rooms_count: 1,
          room_types: [roomType],
          room_rate: rate,
          total_amount: rate * nights,
        });
      } else {
        existing.rooms_count += 1;
        if (!existing.room_types.includes(roomType)) existing.room_types.push(roomType);
        existing.total_amount += rate * nights;
        existing.room_rate = Math.round(existing.total_amount / Math.max(1, existing.rooms_count * existing.nights));
      }
    });

    const stays = Array.from(staysMap.values()).sort((a, b) =>
      String(b.check_in || '').localeCompare(String(a.check_in || ''))
    );
    const preferred = stays.find((s) => s.status !== 'cancelled') || stays[0];
    return {
      found: true,
      guest: {
        guest_name: preferred.guest_name,
        guest_phone: preferred.guest_phone,
        guest_email: preferred.guest_email,
        guest_gst: preferred.guest_gst,
        guest_address: preferred.guest_address,
        last_check_in: preferred.check_in,
        last_check_out: preferred.check_out,
        last_nights: preferred.nights,
        last_room_rate: preferred.room_rate,
        last_room_type: preferred.room_types.join(', '),
        last_plan: preferred.plan,
        last_booking_id: preferred.booking_id,
        total_stays: stays.length,
      },
      stays: stays.slice(0, 10).map((s) => ({
        booking_id: s.booking_id,
        guest_name: s.guest_name,
        guest_phone: s.guest_phone,
        check_in: s.check_in,
        check_out: s.check_out,
        nights: s.nights,
        rooms_count: s.rooms_count,
        room_type: s.room_types.join(', '),
        room_rate: s.room_rate,
        total_amount: Math.round(s.total_amount),
        plan: s.plan,
        status: s.status,
      })),
    };
  };

  const applySavedGuestToBookingForm = (g: any, overwriteAll = false) => {
    if (!g) return;
    setGuestName((prev) => (overwriteAll || !prev.trim() ? g.guest_name || prev : prev));
    setGuestEmail((prev) => (overwriteAll || !prev.trim() ? g.guest_email || prev : prev));
    setGuestGST((prev) => (overwriteAll || !prev.trim() ? g.guest_gst || prev : prev));
    setGuestAddress((prev) => (overwriteAll || !prev.trim() ? g.guest_address || prev : prev));
    if (overwriteAll && g.last_plan) {
      setSelectedPlan(g.last_plan);
    }
  };

  const getRoomGuestCount = (roomId: number): { adults: number; children: number } =>
    roomGuests[roomId] || { adults: 2, children: 0 };

  const updateRoomGuestCount = (
    roomId: number,
    field: 'adults' | 'children',
    value: number
  ) => {
    setRoomGuests((prev) => {
      const current = prev[roomId] || { adults: 2, children: 0 };
      const nextVal = field === 'adults' ? Math.max(1, Math.min(12, value)) : Math.max(0, Math.min(10, value));
      return {
        ...prev,
        [roomId]: {
          ...current,
          [field]: nextVal,
        },
      };
    });
  };

  const getBatchGuestTotals = (ids: number[] = selectedRoomIds) => {
    if (!ids.length) return { adults: Math.max(1, adults), children: Math.max(0, children) };
    return ids.reduce(
      (acc, id) => {
        const g = roomGuests[id] || { adults: 2, children: 0 };
        return {
          adults: acc.adults + Math.max(1, g.adults),
          children: acc.children + Math.max(0, g.children),
        };
      },
      { adults: 0, children: 0 }
    );
  };

  const applyRateToRooms = (rate: number, targetIds: number[] = selectedRoomIds) => {
    const numRate = Number(rate);
    if (!Number.isFinite(numRate) || numRate < 0 || targetIds.length === 0) return;
    setCustomPrices((prev) => {
      const next = { ...prev };
      targetIds.forEach((id) => {
        next[id] = numRate;
      });
      return next;
    });
  };

  const applyLastRateToSelectedRooms = (rate: number) => {
    const numRate = Number(rate);
    if (!numRate || numRate <= 0 || selectedRoomIds.length === 0) return;
    applyRateToRooms(numRate, selectedRoomIds);
    if (sameRateEnabled) {
      setSameRateValue(String(numRate));
    }
  };

  const getSlipDataForBookingGroup = (group: Booking[], folio?: StayFolio): BookingConfirmationSlipData =>
    buildSlipDataFromBookings({
      groupBookings: group,
      folio,
      hotelName: hotelSettings.hotel_name || 'Golden Peacock',
      hotelAddress: hotelSettings.hotel_address || '',
      hotelPhone: hotelSettings.contact_info || '',
      theme: hotelSettings.theme || 'emerald',
      formatDate: formatDateDDMMYYYY,
    });

  const getSlipDataForLastBooking = (): BookingConfirmationSlipData | null => {
    if (!lastBookingDetails) return null;
    const matched = allBookings.filter(
      (b) => b.status === 'confirmed' && b.booking_id === lastBookingDetails.bookingId
    );
    if (matched.length > 0) {
      return getSlipDataForBookingGroup(matched, folioLedger[lastBookingDetails.bookingId]);
    }
    const nights = Math.max(1, calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut));
    const bookedIds = Object.keys(lastBookingDetails.bookedPrices || {}).map(Number).filter((n) => !Number.isNaN(n));
    const fallbackRooms = rooms.filter((r) => (bookedIds.length > 0 ? bookedIds.includes(r.id) : selectedRoomIds.includes(r.id)));
    const bucket = new Map<string, { roomType: string; floor: string; acType: string; count: number; nightlyRate: number; nights: number; lineTotal: number }>();
    fallbackRooms.forEach((rm) => {
      const rate = Number(lastBookingDetails.bookedPrices?.[rm.id] ?? rm.price) || 0;
      const floor = getFloorLabelFromRoomNumber(rm.room_number);
      const ac = String(rm.ac_type || 'Non-AC');
      const key = `${rm.type}|${floor}|${ac}|${rate}`;
      const prev = bucket.get(key);
      if (prev) {
        prev.count += 1;
        prev.lineTotal += rate * nights;
      } else {
        bucket.set(key, { roomType: rm.type, floor, acType: ac, count: 1, nightlyRate: rate, nights, lineTotal: rate * nights });
      }
    });
    const roomsList = Array.from(bucket.values());
    const roomsSub = roomsList.reduce((s, r) => s + r.lineTotal, 0);
    const totalAmt = lastBookingDetails.packageBill
      ? Math.round(computePackageBillTotals(lastBookingDetails.packageBill).grandTotal)
      : Math.round(roomsSub);
    const paid = Math.round(Number(lastBookingDetails.advancePayment) || 0);
    const checkInDateStr = String(lastBookingDetails.checkIn || '').split('T')[0];
    const isPaidAtCheckIn = paid > 0 && Boolean(checkInDateStr) && checkInDateStr <= getLocalDateString();
    const balDue = Math.max(0, totalAmt - paid);
    return {
      hotelName: hotelSettings.hotel_name || 'Golden Peacock',
      hotelAddress: hotelSettings.hotel_address || '',
      hotelPhone: hotelSettings.contact_info || '',
      bookingId: lastBookingDetails.bookingId,
      guestName: lastBookingDetails.guestName,
      guestPhone: lastBookingDetails.guestPhone,
      checkIn: lastBookingDetails.checkIn,
      checkOut: lastBookingDetails.checkOut,
      checkInFormatted: formatDateDDMMYYYY(lastBookingDetails.checkIn),
      checkOutFormatted: formatDateDDMMYYYY(lastBookingDetails.checkOut),
      checkInTime: '10:30 AM',
      departureTime: formatTime12Hour(lastBookingDetails.departureTime, '09:30 AM'),
      nights,
      adults: lastBookingDetails.adults,
      children: lastBookingDetails.children,
      planLabel: lastBookingDetails.selectedPlan || 'Only Room',
      rooms: roomsList,
      extraTotal: Math.max(0, totalAmt - roomsSub),
      totalAmount: totalAmt,
      advancePaid: isPaidAtCheckIn ? 0 : paid,
      checkInPaid: isPaidAtCheckIn ? paid : 0,
      isCheckInFullPayment: isPaidAtCheckIn && balDue <= 0,
      balanceDue: balDue,
      theme: hotelSettings.theme || 'emerald',
    };
  };

  const handleResendBookingBillWhatsApp = async (bookingId: string, phone?: string) => {
    if (!bookingId) return;
    setWaResending(true);
    setWaResendFeedback(null);
    try {
      const res = await apiFetch('/api/whatsapp/send-booking-bill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ booking_id: bookingId, phone: phone || undefined })
      });
      const data = await res.json();
      if (data.success && data.sent) {
        setWaResendFeedback({
          type: 'success',
          text: data.message || `Bill sent to WhatsApp +${data.to}!`,
          whatsappLink: data.whatsapp_link,
          bookingId
        });
        setLastBookingDetails((prev) =>
          prev && prev.bookingId === bookingId
            ? {
                ...prev,
                whatsappStatus: {
                  attempted: true,
                  sent: true,
                  configured: true,
                  to: data.to || prev.whatsappStatus?.to || '',
                  whatsapp_link: data.whatsapp_link || prev.whatsappStatus?.whatsapp_link || '',
                  message_preview: prev.whatsappStatus?.message_preview || ''
                }
              }
            : prev
        );
      } else {
        setWaResendFeedback({
          type: 'error',
          text: data.error || 'Could not send via WhatsApp API. Use the direct WhatsApp link below.',
          whatsappLink: data.whatsapp_link,
          bookingId
        });
        if (lastBookingDetails && lastBookingDetails.bookingId === bookingId) {
          setLastBookingDetails((prev) =>
            prev
              ? {
                  ...prev,
                  whatsappStatus: {
                    attempted: true,
                    sent: false,
                    configured: Boolean(prev.whatsappStatus?.configured),
                    to: data.to || prev.whatsappStatus?.to || '',
                    error: data.error || 'Failed to send via WhatsApp API.',
                    whatsapp_link: data.whatsapp_link || prev.whatsappStatus?.whatsapp_link || '',
                    message_preview: prev.whatsappStatus?.message_preview || ''
                  }
                }
              : prev
          );
        }
      }
    } catch (err: any) {
      setWaResendFeedback({
        type: 'error',
        text: `WhatsApp send failed: ${err.message || 'Network error'}`,
        bookingId
      });
    } finally {
      setWaResending(false);
    }
  };

  // Auto-fetch returning guest details when entering phone number in Booking Form
  useEffect(() => {
    const digits = normalizePhoneDigitsLocal(guestPhone);
    if (digits.length < 7) {
      setPhoneLookupResult(null);
      setPhoneLookupLoading(false);
      return;
    }

    const localMatch = buildLocalPhoneLookup(guestPhone);
    if (localMatch?.found) {
      setPhoneLookupResult(localMatch);
      applySavedGuestToBookingForm(localMatch.guest, false);
    }

    const timer = setTimeout(async () => {
      setPhoneLookupLoading(true);
      try {
        const res = await apiFetch(`/api/guests/lookup-by-phone?phone=${encodeURIComponent(guestPhone.trim())}`);
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.found === 'boolean') {
            setPhoneLookupResult(data);
            if (data.found && data.guest) {
              applySavedGuestToBookingForm(data.guest, false);
            }
          }
        }
      } catch {
        // Keep localMatch if already found
      } finally {
        setPhoneLookupLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [guestPhone]);

  // Auto-fetch returning guest details when entering phone number in Manual Bill modal
  useEffect(() => {
    if (!showManualBill) return;
    const digits = normalizePhoneDigitsLocal(manualBillData.guest_phone);
    if (digits.length < 7) {
      setManualPhoneLookupResult(null);
      setManualPhoneLookupLoading(false);
      return;
    }

    const localMatch = buildLocalPhoneLookup(manualBillData.guest_phone);
    if (localMatch?.found) {
      setManualPhoneLookupResult(localMatch);
      setManualBillData((prev) => ({
        ...prev,
        guest_name: prev.guest_name.trim() ? prev.guest_name : localMatch.guest.guest_name || prev.guest_name,
        guest_email: prev.guest_email.trim() ? prev.guest_email : localMatch.guest.guest_email || prev.guest_email,
        guest_gst: prev.guest_gst.trim() ? prev.guest_gst : localMatch.guest.guest_gst || prev.guest_gst,
        guest_address: prev.guest_address.trim() ? prev.guest_address : localMatch.guest.guest_address || prev.guest_address,
      }));
    }

    const timer = setTimeout(async () => {
      setManualPhoneLookupLoading(true);
      try {
        const res = await apiFetch(`/api/guests/lookup-by-phone?phone=${encodeURIComponent(manualBillData.guest_phone.trim())}`);
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data.found === 'boolean') {
            setManualPhoneLookupResult(data);
            if (data.found && data.guest) {
              setManualBillData((prev) => ({
                ...prev,
                guest_name: prev.guest_name.trim() ? prev.guest_name : data.guest.guest_name || prev.guest_name,
                guest_email: prev.guest_email.trim() ? prev.guest_email : data.guest.guest_email || prev.guest_email,
                guest_gst: prev.guest_gst.trim() ? prev.guest_gst : data.guest.guest_gst || prev.guest_gst,
                guest_address: prev.guest_address.trim() ? prev.guest_address : data.guest.guest_address || prev.guest_address,
              }));
            }
          }
        }
      } catch {
        // Keep local match
      } finally {
        setManualPhoneLookupLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [manualBillData.guest_phone, showManualBill]);

  const deriveGuestsFromBookings = (bookingsList: Booking[]) => {
    const guestMap = new Map<string, any>();
    bookingsList.forEach((b) => {
      if (!b.guest_name) return;
      const existing = guestMap.get(b.guest_name) || {
        booking_count: 0,
        booking_ids: new Set<string>(),
        last_stay: b.check_in || '',
        last_check_out: b.check_out || '',
        last_room_rate: Number(b.room_price) || 0,
        last_room_type: b.room_type || '',
        last_plan: b.plan || 'Only Room',
        guest_phone: b.guest_phone || '',
        guest_email: b.guest_email || '',
        guest_gst: b.guest_gst || '',
        guest_address: b.guest_address || '',
      };
      const isNewer = (b.check_in || '') >= (existing.last_stay || '');
      if (b.booking_id) existing.booking_ids.add(b.booking_id);
      else existing.booking_ids.add(`ID-${b.id}`);
      guestMap.set(b.guest_name, {
        guest_name: b.guest_name,
        booking_count: existing.booking_count + 1,
        booking_ids: existing.booking_ids,
        last_stay: isNewer ? b.check_in : existing.last_stay,
        last_check_out: isNewer ? (b.check_out || existing.last_check_out) : existing.last_check_out,
        last_room_rate: isNewer && b.room_price ? Number(b.room_price) : existing.last_room_rate,
        last_room_type: isNewer && b.room_type ? b.room_type : existing.last_room_type,
        last_plan: isNewer && b.plan ? b.plan : existing.last_plan,
        guest_phone: isNewer && b.guest_phone ? b.guest_phone : existing.guest_phone,
        guest_email: isNewer && b.guest_email ? b.guest_email : existing.guest_email,
        guest_gst: isNewer && b.guest_gst ? b.guest_gst : existing.guest_gst,
        guest_address: isNewer && b.guest_address ? b.guest_address : existing.guest_address,
      });
    });
    return Array.from(guestMap.values())
      .map(({ booking_ids, ...rest }) => ({ ...rest, total_stays: booking_ids.size }))
      .sort((a, b) =>
        String(b.last_stay || '').localeCompare(String(a.last_stay || ''))
      );
  };

  const applySettingsData = (data: any) => {
    if (!data || typeof data !== 'object') return;
    setHotelSettings((prev) => ({ ...prev, ...data }));
    if (data.wa_phone) setWaPhone(data.wa_phone);
    if (data.wa_provider) setWaProvider(data.wa_provider);
    if (data.wa_twilio_sid) setWaTwilioSid(data.wa_twilio_sid);
    if (data.wa_twilio_token) setWaTwilioToken(data.wa_twilio_token);
    if (data.wa_twilio_number) setWaTwilioNumber(data.wa_twilio_number);
    if (data.wa_meta_phone_id) setWaMetaPhoneId(data.wa_meta_phone_id);
    if (data.wa_meta_token) setWaMetaToken(data.wa_meta_token);
    if (data.wa_bill_provider) setWaBillProvider(data.wa_bill_provider);
    if (data.wa_bill_test_phone !== undefined) setWaBillTestPhone(data.wa_bill_test_phone);
    if (data.wa_bill_twilio_sid !== undefined) setWaBillTwilioSid(data.wa_bill_twilio_sid);
    if (data.wa_bill_twilio_token !== undefined) setWaBillTwilioToken(data.wa_bill_twilio_token);
    if (data.wa_bill_twilio_number) setWaBillTwilioNumber(data.wa_bill_twilio_number);
    if (data.wa_bill_meta_phone_id !== undefined) setWaBillMetaPhoneId(data.wa_bill_meta_phone_id);
    if (data.wa_bill_meta_token !== undefined) setWaBillMetaToken(data.wa_bill_meta_token);
    if (data.wa_auto_send_bill !== undefined) {
      const enabled = data.wa_auto_send_bill !== 'false';
      setWaAutoSendBill(enabled);
      setSendBillOnWhatsApp(enabled);
    }
    if (data.tg_token) setTgToken(data.tg_token);
    if (data.tg_chat_id) setTgChatId(data.tg_chat_id);
    if (data.tg_forward_to_wa) setTgForwardToWa(data.tg_forward_to_wa === 'true');
    if (data.pms_folio_ledger) {
      try {
        const parsedLedger = JSON.parse(data.pms_folio_ledger);
        if (parsedLedger && typeof parsedLedger === 'object') {
          setFolioLedger(parsedLedger);
        }
      } catch {
        console.warn('Could not parse pms_folio_ledger JSON.');
      }
    }
    if (data.pms_hk_status) {
      try {
        const parsedHk = JSON.parse(data.pms_hk_status);
        if (parsedHk && typeof parsedHk === 'object') {
          setHkStatus(parsedHk);
        }
      } catch {
        console.warn('Could not parse pms_hk_status JSON.');
      }
    }
    if (data.review_google_url !== undefined) {
      const nextUrl = String(data.review_google_url || '').trim();
      setReviewUrl(nextUrl || DEFAULT_GOOGLE_REVIEW_URL);
    }
    if (data.review_template) setReviewTemplate(String(data.review_template));
    if (data.pms_review_requests) {
      try {
        const parsedReviews = JSON.parse(data.pms_review_requests);
        if (parsedReviews && typeof parsedReviews === 'object') {
          setReviewStatus(parsedReviews);
        }
      } catch {
        console.warn('Could not parse pms_review_requests JSON.');
      }
    }
    if (data.pms_expenses) {
      try {
        const parsedExpenses = JSON.parse(data.pms_expenses);
        if (Array.isArray(parsedExpenses)) {
          setExpenses(parsedExpenses);
        }
      } catch {
        console.warn('Could not parse pms_expenses JSON.');
      }
    }
    if (data.pms_maintenance_blocks) {
      try {
        const parsedMaint = JSON.parse(data.pms_maintenance_blocks);
        if (Array.isArray(parsedMaint)) {
          setMaintenanceBlocks(parsedMaint);
        }
      } catch {
        console.warn('Could not parse pms_maintenance_blocks JSON.');
      }
    }
  };

  const fetchExpenses = async () => {
    try {
      const data = await safeFetchJson('/api/expenses');
      if (Array.isArray(data)) setExpenses(data);
    } catch (error: any) {
      console.error('Error fetching expenses:', error.message || error);
    }
  };

  const handleAddExpense = async (
    payload: Omit<ExpenseItem, 'id' | 'created_at' | 'created_by' | 'updated_at'>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await apiFetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Failed to save expense.' };
      }
      if (Array.isArray(data.expenses)) setExpenses(data.expenses);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while saving expense.' };
    }
  };

  const handleUpdateExpense = async (
    id: string,
    payload: Partial<ExpenseItem>
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Failed to update expense.' };
      }
      if (Array.isArray(data.expenses)) setExpenses(data.expenses);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while updating expense.' };
    }
  };

  const handleDeleteExpense = async (
    id: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await apiFetch(`/api/expenses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        return { success: false, error: data.error || 'Failed to delete expense.' };
      }
      if (Array.isArray(data.expenses)) setExpenses(data.expenses);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error while deleting expense.' };
    }
  };

  const fetchBootstrap = async (attempt = 0) => {
    try {
      const data = await safeFetchJson('/api/bootstrap');
      if (!data || data.rateLimited) {
        if (data?.rateLimited && attempt < 1 && authTokenRef.current) {
          await new Promise((resolve) => setTimeout(resolve, 2500));
          if (authTokenRef.current) {
            return fetchBootstrap(attempt + 1);
          }
        }
        return;
      }
      if (data.error) {
        setDbError(data.error);
        return;
      }
      if (Array.isArray(data.rooms)) setRooms(data.rooms);
      if (Array.isArray(data.bookings)) {
        setAllBookings(data.bookings);
        if (currentUser?.role !== 'HOUSE_KEEPING') {
          setGuests(deriveGuestsFromBookings(data.bookings));
        }
      }
      if (Array.isArray(data.bills)) setAllBills(data.bills);
      if (data.settings) applySettingsData(data.settings);
      setDbError(null);
    } catch (error: any) {
      const message = error?.message || String(error);
      const isTransientNetworkError =
        /failed to fetch|networkerror|load failed|fetch failed/i.test(message);
      if (isTransientNetworkError && attempt < 2 && authTokenRef.current) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
        if (authTokenRef.current) {
          return fetchBootstrap(attempt + 1);
        }
        return;
      }
      if (authTokenRef.current) {
        console.error('Error bootstrapping PMS data:', message);
        setDbError(
          isTransientNetworkError
            ? 'Connection interrupted while loading property data. Please refresh.'
            : message
        );
      }
    }
  };

  useEffect(() => {
    if (!authToken || !currentUser) return;
    const isHouseKeeping = currentUser.role === 'HOUSE_KEEPING';

    // Single fast round-trip instead of 5-6 separate cold requests
    fetchBootstrap();

    // Skip WebSocket connection on serverless platforms (Vercel / Netlify)
    const isLikelyServerless =
      window.location.hostname.endsWith('.vercel.app') ||
      window.location.hostname.endsWith('.netlify.app');

    if (isLikelyServerless) {
      setIsNetlify(true);
      setIsLive(false);
      return;
    }

    let socket: WebSocket | null = null;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${window.location.host}`);

      socket.onopen = () => setIsLive(true);
      socket.onclose = () => setIsLive(false);
      socket.onerror = () => setIsLive(false);

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'BOOKING_UPDATED') {
            fetchBookings();
            performCheckAvailability();
          } else if (data.type === 'BILLS_UPDATED') {
            if (!isHouseKeeping) fetchBills();
          } else if (data.type === 'ROOMS_UPDATED') {
            fetchRooms();
            performCheckAvailability();
          } else if (data.type === 'SETTINGS_UPDATED') {
            fetchSettings();
          } else if (data.type === 'EXPENSES_UPDATED') {
            if (!isHouseKeeping) fetchExpenses();
          }
        } catch {
          // Ignore malformed socket frames
        }
      };

      setWs(socket);
    } catch {
      setIsLive(false);
    }

    return () => {
      if (socket) socket.close();
    };
  }, [authToken, currentUser?.role]);

  // Lightweight visibility-aware polling for serverless deployments (every 60s, single request)
  useEffect(() => {
    if (isNetlify && !isLive && authToken && currentUser) {
      const interval = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchBootstrap();
        }
      }, 60000);
      return () => clearInterval(interval);
    }
  }, [isNetlify, isLive, authToken, currentUser?.role]);

  // Auto-check availability on input change
  useEffect(() => {
    const timer = setTimeout(() => {
      performCheckAvailability();
    }, 500); // Debounce
    return () => clearTimeout(timer);
  }, [performCheckAvailability]);

  const fetchGuests = async () => {
    try {
      const data = await safeFetchJson('/api/guests');
      if (data && data.rateLimited) return;
      if (data && data.error) {
        setDbError(data.error);
        return;
      }
      setGuests(Array.isArray(data) ? data : []);
      setDbError(null);
    } catch (error: any) {
      console.error("Error fetching guests:", error.message || error);
    }
  };

  useEffect(() => {
    if (hotelSettings.theme) {
      document.documentElement.setAttribute('data-theme', hotelSettings.theme);
    }
  }, [hotelSettings.theme]);

  // Keep mobile home-screen app icon, apple-touch-icon, and favicon synced with the Hotel Logo
  useEffect(() => {
    const logoUrl = (hotelSettings.logo_url || '').trim();
    const hotelTitle = (hotelSettings.hotel_name || 'Golden Peacock').trim();

    const metaTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (metaTitle) metaTitle.content = hotelTitle;

    const setLinkHref = (selector: string, rel: string, href: string, type?: string) => {
      let el = document.querySelector<HTMLLinkElement>(selector);
      if (!el) {
        el = document.createElement('link');
        el.rel = rel;
        document.head.appendChild(el);
      }
      el.href = href;
      if (type) el.type = type;
    };

    if (!logoUrl) {
      setLinkHref('link[rel="icon"]', 'icon', '/api/pwa/logo');
      setLinkHref('link[rel="apple-touch-icon"]', 'apple-touch-icon', '/api/pwa/logo');
      return;
    }

    // Build a crisp 180x180 square PNG apple-touch-icon so iOS/Android never crop or distort the hotel logo
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, size, size);
          const pad = 12;
          const maxDim = size - pad * 2;
          const scale = Math.min(maxDim / img.width, maxDim / img.height);
          const drawW = img.width * scale;
          const drawH = img.height * scale;
          ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
          const pngIcon = canvas.toDataURL('image/png');
          setLinkHref('link[rel="apple-touch-icon"]', 'apple-touch-icon', pngIcon, 'image/png');
          setLinkHref('link[rel="icon"]', 'icon', pngIcon, 'image/png');
          return;
        }
      } catch {
        // Fallback below if image taints canvas
      }
      setLinkHref('link[rel="apple-touch-icon"]', 'apple-touch-icon', logoUrl);
      setLinkHref('link[rel="icon"]', 'icon', logoUrl);
    };
    img.onerror = () => {
      setLinkHref('link[rel="apple-touch-icon"]', 'apple-touch-icon', '/api/pwa/logo');
      setLinkHref('link[rel="icon"]', 'icon', '/api/pwa/logo');
    };
    img.src = logoUrl;
  }, [hotelSettings.logo_url, hotelSettings.hotel_name]);

  const fetchSettings = async () => {
    try {
      const data = await safeFetchJson('/api/settings');
      if (data && data.rateLimited) return;
      if (data && data.error) {
        setDbError(data.error);
        return;
      }
      applySettingsData(data);
      setDbError(null);
    } catch (error: any) {
      console.error("Error fetching settings:", error.message || error);
    }
  };

  const fetchGuestBookings = async (name: string) => {
    try {
      const data = await safeFetchJson(`/api/guests/${encodeURIComponent(name)}/bookings`);
      if (data && data.rateLimited) return;
      setGuestBookings(data);
    } catch (error: any) {
      console.error("Error fetching guest bookings:", error.message || error);
    }
  };

  const fetchBookings = async () => {
    try {
      const data = await safeFetchJson('/api/bookings');
      if (data && data.rateLimited) return;
      if (data && data.error) {
        let errorMessage = data.error;
        if (typeof data.error === 'string' && data.error.startsWith('{')) {
          try {
            const parsed = JSON.parse(data.error);
            errorMessage = parsed.error || data.error;
          } catch (e) {
            // ignore
          }
        }
        setDbError(errorMessage);
        return;
      }
      const nextBookings = Array.isArray(data) ? data : [];
      setAllBookings(nextBookings);
      if (currentUser?.role !== 'HOUSE_KEEPING') {
        setGuests(deriveGuestsFromBookings(nextBookings));
      }
      setDbError(null);
    } catch (error: any) {
      console.error("Error fetching bookings:", error.message || error);
    }
  };

  const checkAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    performCheckAvailability();
  };

  const handleBooking = async () => {
    if (selectedRoomIds.length === 0 || !guestName) return;

    const isPackagePlan =
      selectedPlan === 'Food Package' || selectedPlan === 'Stay + Food Package';
    const isStayFoodPlan = selectedPlan === 'Stay + Food Package';
    const bookingNights = calculateNights(checkIn, checkOut) || 1;
    const cleanedPkgRows: PackageBillLineItem[] = bookingPackageRows.map((r) => ({
      id: r.id,
      label: (r.label || '').trim(),
      persons: Math.max(1, Number(r.persons) || 1),
      days: Math.max(1, Number(r.days) || 1),
      ratePerPersonPerDay: Math.max(0, Number(r.ratePerPersonPerDay) || 0),
    }));
    const packageTotal = isPackagePlan
      ? cleanedPkgRows.reduce((s, r) => s + r.persons * r.days * r.ratePerPersonPerDay, 0)
      : 0;

    const effectivePrices: Record<number, number> = { ...customPrices };
    const sharedRateNum = parseFloat(sameRateValue);
    if (sameRateEnabled && Number.isFinite(sharedRateNum) && sharedRateNum > 0) {
      selectedRoomIds.forEach((rid) => {
        effectivePrices[rid] = sharedRateNum;
      });
    }
    if (isStayFoodPlan && applyPackageAsRoomRate && packageTotal > 0 && selectedRoomIds.length > 0) {
      const perRoomNight = Math.round(packageTotal / (selectedRoomIds.length * bookingNights));
      selectedRoomIds.forEach((rid) => {
        effectivePrices[rid] = perRoomNight;
      });
    }

    const effectiveRoomGuests: Record<number, { adults: number; children: number }> = {};
    selectedRoomIds.forEach((rid) => {
      const g = roomGuests[rid] || { adults: 2, children: 0 };
      effectiveRoomGuests[rid] = {
        adults: Math.max(1, Number(g.adults) || 1),
        children: Math.max(0, Number(g.children) || 0),
      };
    });
    const batchTotals = getBatchGuestTotals(selectedRoomIds);
    const formattedDepartureTime = formatTime12Hour(departureTime, '09:30 AM');

    setLoading(true);
    try {
      const res = await apiFetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          room_ids: selectedRoomIds,
          room_ac_types: roomAcTypes,
          room_geyser_types: roomGeyserTypes,
          room_guests: effectiveRoomGuests,
          check_in: checkIn,
          check_out: checkOut,
          departure_time: formattedDepartureTime,
          guest_name: guestName,
          guest_email: guestEmail,
          guest_phone: guestPhone,
          plan: selectedPlan,
          adults: batchTotals.adults,
          children: batchTotals.children,
          custom_prices: effectivePrices,
          advance_payment: parseFloat(advancePayment) || 0,
          guest_gst: guestGST,
          guest_address: guestAddress,
          send_whatsapp: sendBillOnWhatsApp
        })
      });
      const data = await res.json();
      if (data.error) {
        let errorMessage = data.error;
        if (typeof data.error === 'string' && data.error.startsWith('{')) {
          try {
            const parsed = JSON.parse(data.error);
            errorMessage = parsed.error || data.error;
          } catch (e) {
            // ignore
          }
        }
        alert("Failed to finalize reservation: " + errorMessage);
        return;
      }
      if (data.success) {
        const bookedRooms = rooms.filter(r => selectedRoomIds.includes(r.id));
        setLastBookedRooms(bookedRooms);
        const bookingId = data.booking_id || `LS-${Math.floor(Math.random() * 90000) + 10000}`;

        // Attach package charges/notes to the booking folio (zero double-counting!)
        let createdPkgRecord: PackageBillRecord | undefined;
        if (isPackagePlan && packageTotal > 0) {
          const roomNumsText = bookedRooms
            .map((r) => r.room_number)
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
            .join(', ');
          const pkgNote = cleanedPkgRows
            .map((r) => `${r.label ? `${r.label}: ` : ''}${r.persons}P×${r.days}D×₹${r.ratePerPersonPerDay}`)
            .join(' + ');

          const shouldAddExtraCharge =
            selectedPlan === 'Food Package' || (isStayFoodPlan && !applyPackageAsRoomRate);
          if (shouldAddExtraCharge) {
            const nextFolio: StayFolio = {
              booking_id: bookingId,
              charges: cleanedPkgRows.map((r, i) => ({
                id: `PKG-${Date.now()}-${i}`,
                date: checkIn,
                category: 'Room Service' as const,
                description: `${selectedPlan}${r.label ? ` (${r.label})` : ''} — ${r.persons}P × ${r.days}D × ₹${r.ratePerPersonPerDay}${bookingPackageDetails ? ` · ${bookingPackageDetails}` : ''}`,
                qty: r.persons * r.days,
                unit_price: r.ratePerPersonPerDay,
                gst_rate: 0 as const,
              })),
              payments: [],
              updated_at: new Date().toISOString(),
            };
            saveFolioToDb(bookingId, nextFolio);
          }

          // Save matching cloud Package Bill record
          createdPkgRecord = {
            id: `PB-${Date.now()}`,
            billNo: `${isStayFoodPlan ? 'PKG' : 'FOOD'}-${checkIn.replace(/-/g, '').slice(2)}-${Math.floor(100 + Math.random() * 900)}`,
            billDate: getLocalDateString(),
            packageType: isStayFoodPlan ? 'stay_food' : 'food_only',
            guestName: guestName.trim(),
            guestPhone: guestPhone.trim(),
            guestAddress: guestAddress.trim(),
            roomNumbers: roomNumsText,
            checkIn,
            checkOut,
            days: cleanedPkgRows[0]?.days || bookingNights,
            persons: cleanedPkgRows.reduce((s, r) => s + r.persons, 0),
            ratePerPersonPerDay: cleanedPkgRows[0]?.ratePerPersonPerDay || 0,
            items: cleanedPkgRows,
            packageDetails: bookingPackageDetails.trim(),
            extras: [],
            discount: 0,
            advancePaid: parseFloat(advancePayment) || 0,
            gstPercent: 0,
            notes: `Booking ID: ${bookingId}`,
            createdAt: new Date().toISOString(),
          };
          apiFetch('/api/package-bills', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(createdPkgRecord),
          }).catch(() => {});
        }

        setLastBookingDetails({
          guestName,
          guestEmail,
          guestPhone,
          checkIn,
          checkOut,
          departureTime: formattedDepartureTime,
          selectedPlan,
          adults: batchTotals.adults,
          children: batchTotals.children,
          advancePayment: parseFloat(advancePayment) || 0,
          bookingId,
          bookedPrices: effectivePrices,
          bookedGuests: effectiveRoomGuests,
          whatsappStatus: data.whatsapp_status,
          packageBill: createdPkgRecord,
        });
        setWaResendFeedback(null);
        setBookingSuccess(true);
        setResult(null);
        setShowReview(false);
        setSelectedRoomIds([]);
        setRoomGuests({});
        setSameRateEnabled(false);
        setSameRateValue('');
        fetchBookings();
        fetchGuests();
        // Reset form
        setGuestName('');
        setGuestEmail('');
        setGuestPhone('');
        setGuestGST('');
        setGuestAddress('');
        setAdvancePayment('0');
        setAdults(1);
        setChildren(0);
        setBookingPackageRows([{ id: `BR-${Date.now()}`, label: '', persons: 2, days: 1, ratePerPersonPerDay: 1000 }]);
        setPhoneLookupResult(null);
        setShowPastStays(false);
      }
    } catch (error) {
      console.error("Error booking room:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async (id: number) => {
    if (!confirm('Are you sure you want to cancel this room from the booking?')) return;
    
    try {
      const res = await apiFetch(`/api/bookings/${id}/cancel`, {
        method: 'PATCH'
      });
      const data = await res.json();
      if (data.success) {
        fetchBookings();
      } else {
        alert(data.error || "Failed to cancel room");
      }
    } catch (error) {
      console.error("Error cancelling room:", error);
      alert("An error occurred while cancelling the room");
    }
  };

  const handleCancelGroupBooking = async (bookingId: string) => {
    if (!bookingId) {
      alert("This booking doesn't have a group ID. Please cancel rooms individually.");
      return;
    }
    if (!confirm('Are you sure you want to cancel the ENTIRE booking (all rooms)?')) return;
    
    try {
      const res = await apiFetch(`/api/bookings/group/${bookingId}/cancel`, {
        method: 'PATCH'
      });
      const data = await res.json();
      if (data.success) {
        fetchBookings();
      } else {
        alert(data.error || "Failed to cancel group booking");
      }
    } catch (error) {
      console.error("Error cancelling entire booking:", error);
    }
  };

  const [editRoomAssignments, setEditRoomAssignments] = useState<Record<number, number>>({});
  const [editAddedRooms, setEditAddedRooms] = useState<{ roomId: number; price: number }[]>([]);

  const handleEditBooking = (booking: Booking) => {
    setEditingBooking(booking);
    setEditGuestName(booking.guest_name);
    setEditGuestEmail(booking.guest_email || '');
    setEditGuestPhone(booking.guest_phone || '');
    setEditCheckIn(booking.check_in ? String(booking.check_in).split('T')[0] : '');
    setEditCheckOut(booking.check_out ? String(booking.check_out).split('T')[0] : '');
    setEditBookingError('');

    const groupRows = allBookings.filter(
      b => b.status === 'confirmed' && (b.booking_id || String(b.id)) === (booking.booking_id || String(booking.id))
    );
    const activeRows = groupRows.length > 0 ? groupRows : [booking];
    const initialAmenities: Record<number, { ac_type: 'AC' | 'Non-AC'; geyser_type: 'Geyser' | 'Non Geyser' }> = {};
    const initialAssignments: Record<number, number> = {};
    const initialPrices: Record<number, number> = {};
    activeRows.forEach(r => {
      const acRaw = (r as any).ac_type || roomAcTypes[r.room_id] || 'Non-AC';
      const geyserRaw = (r as any).geyser_type || roomGeyserTypes[r.room_id] || 'Non Geyser';
      initialAmenities[r.id] = {
        ac_type: acRaw === 'AC' ? 'AC' : 'Non-AC',
        geyser_type: geyserRaw === 'Geyser' ? 'Geyser' : 'Non Geyser',
      };
      if (r.room_id) {
        initialAssignments[r.id] = Number(r.room_id);
      }
      initialPrices[r.id] = Number(r.room_price) || 0;
    });
    setEditRoomAmenities(initialAmenities);
    setEditRoomAssignments(initialAssignments);
    setEditRoomPrices(initialPrices);
    setEditAddedRooms([]);
  };

  const handleUpdateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    setEditBookingError('');

    if (!editCheckIn || !editCheckOut) {
      setEditBookingError('Please select both check-in and check-out dates.');
      return;
    }
    if (editCheckOut <= editCheckIn) {
      setEditBookingError('Check-out date must be after check-in date.');
      return;
    }

    setUpdatingBooking(true);
    try {
      const res = await apiFetch(`/api/bookings/group/${editingBooking.booking_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest_name: editGuestName,
          guest_email: editGuestEmail,
          guest_phone: editGuestPhone,
          check_in: editCheckIn,
          check_out: editCheckOut,
          amenities: editRoomAmenities,
          room_assignments: editRoomAssignments,
          room_prices: editRoomPrices,
          added_rooms: editAddedRooms,
        })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setEditBookingError(data.error || 'Failed to update booking details.');
        return;
      }
      if (data.success) {
        setEditingBooking(null);
        await fetchBookings();
      }
    } catch (error) {
      console.error("Error updating booking:", error);
      setEditBookingError('Network error while updating booking details.');
    } finally {
      setUpdatingBooking(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setFilterStatus('all');
    setFilterStartDate('');
    setFilterEndDate('');
  };

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingSettings(true);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(hotelSettings)
      });
      const data = await res.json();
      if (data.success) {
        alert('Settings updated successfully!');
      } else {
        alert(data.error || 'Failed to update settings');
      }
    } catch (error) {
      console.error("Error updating settings:", error);
    } finally {
      setUpdatingSettings(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setHotelSettings(prev => ({ ...prev, logo_url: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUpdateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;
    setAddingRoom(true);
    try {
      const res = await apiFetch(`/api/rooms/${editingRoom.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editingRoom,
          price: parseFloat(String(editingRoom.price)),
          ac_type: editingRoom.ac_type || 'Non-AC',
          image_url: editingRoom.image_url || ''
        })
      });
      const data = await res.json();
      if (data.success) {
        setEditingRoom(null);
        const roomsRes = await apiFetch('/api/rooms');
        const roomsData = await roomsRes.json();
        setRooms(roomsData);
      }
    } catch (error) {
      console.error("Error updating room:", error);
    } finally {
      setAddingRoom(false);
    }
  };

  const handleDeleteRoom = async (id: number) => {
    if (!confirm('Are you sure you want to delete this room?')) return;
    try {
      const res = await apiFetch(`/api/rooms/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        fetchRooms();
      } else {
        alert(data.error);
      }
    } catch (error) {
      console.error("Error deleting room:", error);
    }
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoom.room_number || !newRoom.price) {
      alert('Please fill in room number and price');
      return;
    }
    setAddingRoom(true);
    try {
      const res = await apiFetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...newRoom,
          price: parseFloat(newRoom.price),
          ac_type: 'Non-AC',
          image_url: ''
        })
      });
      const data = await res.json();
      if (data.success) {
        const roomsRes = await apiFetch('/api/rooms');
        const roomsData = await roomsRes.json();
        setRooms(roomsData);
        setNewRoom({
          room_number: '',
          type: 'Double Bed Room',
          price: '',
          plan: 'Only Room',
          description: ''
        });
        alert('Room added successfully!');
      } else {
        alert(data.error || 'Failed to add room');
      }
    } catch (error) {
      console.error("Error adding room:", error);
      alert('Network error. Please try again.');
    } finally {
      setAddingRoom(false);
    }
  };

  const generatePDFReceipt = async () => {
    if (!lastBookingDetails) return;
    const advancePayment = lastBookingDetails.advancePayment || 0;
    const nights = calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut);
    const subtotal = lastBookedRooms.reduce((acc, curr) => acc + ((lastBookingDetails.bookedPrices[curr.id] || curr.price) * nights), 0);
    const total = subtotal;
    const balance = total - advancePayment;

    const doc = new jsPDF();
    
    const themeColors: Record<string, string> = {
      emerald: '#059669',
      indigo: '#4f46e5',
      rose: '#e11d48',
      amber: '#d97706',
      slate: '#475569'
    };
    const primaryColor = themeColors[hotelSettings.theme] || '#059669';

    // Header
    doc.setFillColor(primaryColor);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelSettings.hotel_name, 20, 20);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(hotelSettings.hotel_address, 20, 28);
    doc.text(hotelSettings.contact_info, 20, 33);

    if (hotelSettings.logo_url) {
      try {
        const logoBase64 = await getBase64ImageFromURL(hotelSettings.logo_url);
        doc.addImage(logoBase64, 'PNG', 170, 5, 25, 25);
      } catch (e) {
        console.error("Error adding logo to PDF", e);
      }
    }

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('BOOKING CONFIRMATION', 150, 35);

    // Booking ID & Date
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Booking ID:', 20, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(lastBookingDetails.bookingId, 50, 55);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDateDDMMYYYY(new Date()), 160, 55);

    // Guest Details
    doc.setDrawColor(200, 200, 200);
    doc.line(20, 65, 190, 65);
    
    doc.setFont('helvetica', 'bold');
    doc.text('GUEST DETAILS', 20, 75);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${lastBookingDetails.guestName}`, 20, 85);
    doc.text(`Email: ${lastBookingDetails.guestEmail}`, 20, 92);
    doc.text(`Phone: ${lastBookingDetails.guestPhone}`, 20, 99);
    doc.text(`Occupancy: ${lastBookingDetails.adults} Adults, ${lastBookingDetails.children} Children`, 120, 85);

    // Stay Details
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('STAY DETAILS', 20, 115);
    
    autoTable(doc, {
      startY: 120,
      head: [['Check-in', 'Check-out', 'Plan']],
      body: [[
        `${formatDateDDMMYYYY(lastBookingDetails.checkIn)} (10:30 AM)`,
        `${formatDateDDMMYYYY(lastBookingDetails.checkOut)} (09:30 AM)`,
        lastBookingDetails.selectedPlan
      ]],
      headStyles: { fillColor: primaryColor }
    });

    // Room Details (Room Type + Floor — no room number)
    const roomRows = lastBookedRooms.map((r, idx) => {
      const price = lastBookingDetails.bookedPrices[r.id] || r.price;
      const floor = getFloorLabelFromRoomNumber(r.room_number);
      return [
        (idx + 1).toString(),
        `${r.type}${floor ? ` (${floor})` : ''}`,
        nights.toString(),
        `Rs. ${price}`,
        `Rs. ${price * nights}`
      ];
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 15,
      head: [['S.No.', 'Type / Floor', 'Days', 'Price', 'Total']],
      body: roomRows,
      headStyles: { fillColor: primaryColor }
    });

    // Summary
    const finalY = (doc as any).lastAutoTable.finalY + 15;
    const isCheckInDayPay = advancePayment > 0 && String(lastBookingDetails.checkIn || '').split('T')[0] <= getLocalDateString();
    const payLabel = isCheckInDayPay
      ? balance <= 0
        ? 'Check-In Full Payment:'
        : 'Check-In Payment:'
      : 'Advance Paid:';

    doc.setFontSize(10);
    doc.text('Subtotal:', 135, finalY);
    doc.text(`Rs. ${subtotal.toFixed(2)}`, 175, finalY);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(primaryColor);
    doc.text('Total Amount:', 135, finalY + 18);
    doc.text(`Rs. ${total.toFixed(2)}`, 175, finalY + 18);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    doc.text(payLabel, 135, finalY + 28);
    doc.text(`Rs. ${advancePayment.toFixed(2)}`, 175, finalY + 28);

    doc.setFont('helvetica', 'bold');
    doc.text(isCheckInDayPay && balance <= 0 ? 'Status:' : 'Balance Due:', 135, finalY + 35);
    doc.text(isCheckInDayPay && balance <= 0 ? 'SETTLED' : `Rs. ${balance.toFixed(2)}`, 175, finalY + 35);

    // Footer
    doc.setFontSize(10);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'italic');
    doc.text(`Thank you for choosing ${hotelSettings.hotel_name}!`, 105, 275, { align: 'center' });

    doc.setFontSize(8);
    doc.text('This is a computer generated invoice. Signature not required.', 105, 282, { align: 'center' });
    doc.text('Default Check-out time is 09:30 AM.', 105, 287, { align: 'center' });

    await ensurePolicyFontsLoaded();
    appendHotelPoliciesPageToPdf(doc, hotelSettings.hotel_name, hotelSettings.contact_info);
    doc.save(`Receipt-${lastBookingDetails.bookingId}.pdf`);
    return doc;
  };

  const downloadBookingConfirmationForBooking = async (
    booking: Booking,
    customGroupBookings?: Booking[],
    customFolio?: StayFolio
  ) => {
    let groupBookings =
      customGroupBookings && customGroupBookings.length > 0
        ? customGroupBookings
        : allBookings.filter(b => b.booking_id === booking.booking_id);
    if (groupBookings.length === 0) {
      groupBookings = [booking];
    }
    
    const advancePayment = getGroupAdvancePayment(groupBookings);
    const nights = calculateNights(booking.check_in, booking.check_out);
    const subtotal = groupBookings.reduce((acc, curr) => acc + (curr.room_price * nights), 0);
    const total = subtotal;
    const balance = Math.max(0, total - advancePayment);

    const doc = new jsPDF();
    
    const themeColors: Record<string, string> = {
      emerald: '#059669', indigo: '#4f46e5', rose: '#e11d48', amber: '#d97706', slate: '#475569'
    };
    const primaryColor = themeColors[hotelSettings.theme] || '#059669';

    // Header
    doc.setFillColor(primaryColor);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelSettings.hotel_name, 20, 20);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(hotelSettings.hotel_address, 20, 28);
    doc.text(hotelSettings.contact_info, 20, 33);

    if (hotelSettings.logo_url) {
      try {
        const logoBase64 = await getBase64ImageFromURL(hotelSettings.logo_url);
        doc.addImage(logoBase64, 'PNG', 170, 5, 25, 25);
      } catch (e) {
        console.error("Error adding logo to PDF", e);
      }
    }

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('BOOKING CONFIRMATION', 150, 35);

    // Booking ID & Date
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Booking ID:', 20, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(booking.booking_id || 'N/A', 50, 55);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDateDDMMYYYY(new Date()), 165, 55);

    // Guest Details
    doc.setDrawColor(200, 200, 200);
    doc.line(20, 65, 190, 65);
    
    doc.setFont('helvetica', 'bold');
    doc.text('GUEST DETAILS', 20, 75);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${booking.guest_name}`, 20, 85);
    doc.text(`Email: ${(booking as any).guest_email || 'N/A'}`, 20, 92);
    doc.text(`Phone: ${booking.guest_phone || 'N/A'}`, 20, 99);
    doc.text(`Occupancy: ${booking.adults || 1} Adults, ${booking.children || 0} Children`, 120, 85);

    // Stay Details
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('STAY DETAILS', 20, 115);
    
    autoTable(doc, {
      startY: 120,
      head: [['Check-in', 'Check-out', 'Plan']],
      body: [[
        `${formatDateDDMMYYYY(booking.check_in)} (10:30 AM)`,
        `${formatDateDDMMYYYY(booking.check_out)} (09:30 AM)`,
        booking.plan || 'Only Room'
      ]],
      headStyles: { fillColor: primaryColor }
    });

    // Room Details (Room Type + Floor only — no room number in booking confirmation)
    const roomRows = groupBookings.map(r => {
      const price = r.room_price;
      const floor = getFloorLabelFromRoomNumber(r.room_number);
      const acLabel = (r as any).ac_type || roomAcTypes[r.room_id] || (r as any).rooms?.ac_type || 'Non-AC';
      const geyserLabel = (r as any).geyser_type || roomGeyserTypes[r.room_id] || (r as any).rooms?.geyser_type || 'Non Geyser';
      const amenities = [floor, acLabel, geyserLabel].filter(Boolean).join(', ');
      return [
        `${(r as any).room_type || 'Selected Room'}${amenities ? ` (${amenities})` : ''}`,
        nights.toString(),
        `Rs. ${price}`,
        `Rs. ${price * nights}`
      ];
    });

    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 15,
      head: [['Room Type & Floor', 'Days', 'Price', 'Total']],
      body: roomRows,
      headStyles: { fillColor: primaryColor }
    });

    // Summary (respect check-in date payment classification)
    const confSummary = computeGroupFolioSummary(
      groupBookings as any,
      customFolio || folioLedger[booking.booking_id || String(booking.id)],
      'Normal'
    );
    const finalY = (doc as any).lastAutoTable.finalY + 15;

    doc.setFontSize(10);
    doc.text('Subtotal:', 130, finalY);
    doc.text(`Rs. ${subtotal.toFixed(2)}`, 175, finalY);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(primaryColor);
    doc.text('Total Amount:', 130, finalY + 18);
    doc.text(`Rs. ${total.toFixed(2)}`, 175, finalY + 18);

    let sumY = finalY + 28;
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0, 0, 0);
    if (confSummary.advancePaid > 0 || confSummary.checkInPaid === 0) {
      doc.text('Advance Paid:', 130, sumY);
      doc.text(`Rs. ${confSummary.advancePaid.toFixed(2)}`, 175, sumY);
      sumY += 7;
    }
    if (confSummary.checkInPaid > 0) {
      doc.text(
        confSummary.isCheckInFullPayment ? 'Check-In Full Payment:' : 'Check-In Payment:',
        130,
        sumY
      );
      doc.text(`Rs. ${confSummary.checkInPaid.toFixed(2)}`, 175, sumY);
      sumY += 7;
    }

    doc.setFont('helvetica', 'bold');
    doc.text(confSummary.isCheckInFullPayment ? 'Status:' : 'Balance Due:', 130, sumY);
    doc.text(
      confSummary.isCheckInFullPayment
        ? 'SETTLED'
        : `Rs. ${confSummary.balanceDue.toFixed(2)}`,
      175,
      sumY
    );

    // Footer
    doc.setFontSize(10);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'italic');
    doc.text(`Thank you for choosing ${hotelSettings.hotel_name}!`, 105, 275, { align: 'center' });

    doc.setFontSize(8);
    doc.text('This is a computer generated document. Signature not required.', 105, 282, { align: 'center' });
    doc.text('Default Check-out time is 09:30 AM.', 105, 287, { align: 'center' });

    await ensurePolicyFontsLoaded();
    appendHotelPoliciesPageToPdf(doc, hotelSettings.hotel_name, hotelSettings.contact_info);
    doc.save(`Confirmation-${booking.booking_id || booking.id}.pdf`);
  };

  const getInvoiceId = (booking: any, customDate?: string | Date) => {
    if (booking.invoice_id) return booking.invoice_id; // Use existing if available
    
    // Check if there is an existing bill saved for this booking_id
    if (booking.booking_id) {
      const existingBill = allBills.find(b => b.booking_id === booking.booking_id);
      if (existingBill) return existingBill.invoice_id;
    }
    
    let year, month, monthCode;
    
    let dateStr = typeof customDate === 'string' ? customDate.split('T')[0] : '';
    if (!dateStr && booking?.check_in) {
      dateStr = typeof booking.check_in === 'string' ? booking.check_in.split('T')[0] : '';
    }
    
    if (dateStr && dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
      const parts = dateStr.split('-');
      year = parseInt(parts[0], 10);
      month = parseInt(parts[1], 10);
      const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      monthCode = monthNames[month - 1] || "AUG";
    } else {
      const rawDate = customDate || booking?.check_in || booking?.check_out || new Date();
      const date = new Date(rawDate);
      const validDate = isNaN(date.getTime()) ? new Date() : date;
      year = validDate.getFullYear();
      month = validDate.getMonth() + 1;
      const monthNames = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      monthCode = monthNames[validDate.getMonth()];
    }
    
    let finYear = "";
    if (month >= 4) {
      finYear = `${year.toString().slice(-2)}-${(year + 1).toString().slice(-2)}`;
    } else {
      finYear = `${(year - 1).toString().slice(-2)}-${year.toString().slice(-2)}`;
    }
    
    const monthPrefix = `GP/${finYear}/${monthCode}/`;
    const existingMonthBills = allBills.filter(b => b.invoice_id && b.invoice_id.startsWith(monthPrefix));
    
    let maxSeq = 0;
    existingMonthBills.forEach(b => {
      const parts = b.invoice_id.split('/');
      const seqStr = parts[parts.length - 1];
      const seq = parseInt(seqStr, 10);
      if (!isNaN(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    });
    
    const nextSeq = (maxSeq + 1).toString().padStart(2, '0');
    return `${monthPrefix}${nextSeq}`;
  };

  const downloadReceiptForBooking = async (booking: Booking, includeAdditionalCharges: boolean = true, customGroupBookings?: Booking[], skipSave: boolean = false, skipDownload: boolean = false, customDate?: string | Date) => {
    let groupBookings = customGroupBookings || allBookings.filter(b => b.booking_id === booking.booking_id);
    if (groupBookings.length === 0) {
      groupBookings = [booking];
    }
    const nights = calculateNights(booking.check_in, booking.check_out);
    const advancePayment = getGroupAdvancePayment(groupBookings);
    
    const invoiceId = getInvoiceId(booking, customDate);

    const doc = new jsPDF();
    const themeColors: Record<string, string> = {
      emerald: '#059669',
      indigo: '#4f46e5',
      rose: '#e11d48',
      amber: '#d97706',
      slate: '#475569'
    };

    const primaryColor = themeColors[hotelSettings.theme] || '#059669';

    const subtotal = groupBookings.reduce((acc, curr) => acc + (curr.room_price * nights), 0);
    const total = Math.round(subtotal);
    const balance = Math.round(total - advancePayment);

    // Save to DB
    if (!skipSave) {
      await saveBillToDb(booking, 'Normal', total, subtotal, 0, 0, groupBookings, invoiceId, customDate);
    }

    const copyLabels = ['Original for Recipient', 'Duplicate for Supplier'];

    for (let i = 0; i < copyLabels.length; i++) {
      if (i > 0) doc.addPage();
      
      // Copy Label
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      doc.text(copyLabels[i].toUpperCase(), 190, 10, { align: 'right' });

      // --- NEW PROFESSIONAL DESIGN ---
      
      // 1. Header with Logo
      if (hotelSettings.logo_url) {
        try {
          const logoBase64 = await getBase64ImageFromURL(hotelSettings.logo_url);
          doc.addImage(logoBase64, 'PNG', 20, 15, 25, 25);
        } catch (e) {
          console.error("Logo load error", e);
        }
      }

      // Hotel Name & Details (Right Aligned)
      doc.setTextColor(primaryColor);
      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text(hotelSettings.hotel_name.toUpperCase(), 190, 25, { align: 'right' });
      
      doc.setTextColor(100, 100, 100);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text(hotelSettings.hotel_address, 190, 32, { align: 'right' });
      doc.text(hotelSettings.contact_info, 190, 37, { align: 'right' });

      // Accent Line
      doc.setDrawColor(primaryColor);
      doc.setLineWidth(1.5);
      doc.line(20, 45, 190, 45);

      // Title
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.text('BOOKING CONFIRMATION', 20, 55);

      // Info Grid
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text('GUEST DETAILS:', 20, 65);
      doc.text('BOOKING DETAILS:', 120, 65);

      let guestY = 71;
      doc.setTextColor(0, 0, 0);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(booking.guest_name, 20, guestY);
      doc.setFont('helvetica', 'normal');

      const compName = booking.company_name;
      const compAddr = booking.company_address;

      if (compName) {
        guestY += 5;
        doc.setFont('helvetica', 'bold');
        doc.text(`Company: ${compName}`, 20, guestY);
        doc.setFont('helvetica', 'normal');
      }
      if (compAddr) {
        guestY += 5;
        doc.text(`Co. Address: ${compAddr}`, 20, guestY);
      }

      guestY += 5;
      doc.text(`Email: ${booking.guest_email}`, 20, guestY);
      guestY += 5;
      doc.text(`Phone: ${booking.guest_phone}`, 20, guestY);
      guestY += 5;
      doc.text(`Occupancy: ${booking.adults} Adults, ${booking.children} Children`, 20, guestY);

      doc.text(`Invoice No: ${invoiceId}`, 120, 71);
      doc.text(`Date: ${formatDateDDMMYYYY(customDate || new Date())}`, 120, 76);
      doc.text(`Stay: ${formatDateDDMMYYYY(booking.check_in)} to ${formatDateDDMMYYYY(booking.check_out)}`, 120, 81);
      doc.text(`Plan: ${booking.plan || 'Only Room'}`, 120, 86);

      // Table
      const roomRows = groupBookings.map((b, idx) => {
        return [
          (idx + 1).toString(),
          b.room_number || 'N/A',
          b.room_type,
          nights.toString(),
          `Rs. ${b.room_price}`,
          `Rs. ${b.room_price * nights}`
        ];
      });

      let startTableY = 95;
      if (compName) startTableY += 5;
      if (compAddr) startTableY += 5;

      autoTable(doc, {
        startY: startTableY,
        head: [['S.No.', 'Room No', 'Room Type', 'Nights', 'Price', 'Total']],
        body: roomRows,
        headStyles: { 
          fillColor: [250, 250, 250], 
          textColor: [0, 0, 0], 
          fontStyle: 'bold',
          lineWidth: 0.1,
          lineColor: [200, 200, 200]
        },
        bodyStyles: {
          fontSize: 9,
          cellPadding: 5
        },
        alternateRowStyles: {
          fillColor: [252, 252, 252]
        },
        margin: { left: 20, right: 20 }
      });

      let finalY = (doc as any).lastAutoTable.finalY + 15;
      
      if (finalY > 240) {
        doc.addPage();
        finalY = 20;
      }
    
    const drawRow = (label: string, value: string, y: number, isBold: boolean = false, isPrimary: boolean = false) => {
      if (isBold) {
        doc.setFont('helvetica', 'bold');
        if (isPrimary) {
          doc.setTextColor(primaryColor);
        } else {
          doc.setTextColor(0, 0, 0);
        }
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
      }
      doc.text(label, 120, y);
      doc.text(value, 190, y, { align: 'right' });
    };

    drawRow('Subtotal:', `Rs. ${subtotal.toFixed(2)}`, finalY + 8);
    
    let currentY = finalY + 8;

    currentY += 10;
    doc.setDrawColor(primaryColor);
    doc.setLineWidth(0.5);
    doc.line(110, currentY - 5, 190, currentY - 5);
    
    doc.setFontSize(12);
    drawRow('TOTAL AMOUNT:', `Rs. ${total}`, currentY + 2, true, true);

    doc.setFontSize(10);
    currentY += 10;
    drawRow('Advance Paid:', `Rs. ${advancePayment.toFixed(2)}`, currentY);
    currentY += 7;
    drawRow('BALANCE DUE:', `Rs. ${balance}`, currentY, true);

    // Footer
    const footerY = 275;
    doc.setFontSize(9);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'italic');
    doc.text(`Thank you for choosing ${hotelSettings.hotel_name}! We look forward to serving you.`, 105, footerY, { align: 'center' });

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('This is a computer generated invoice. Signature not required.', 105, footerY + 7, { align: 'center' });
    doc.text('Check-in: 10:30 AM | Check-out: 09:30 AM', 105, footerY + 12, { align: 'center' });
    }

    if (!skipDownload) {
      doc.save(`Receipt-${booking.booking_id}.pdf`);
    }
    return doc;
  };

  const generateMonthlyReportPDF = (monthStr: string) => {
    const [year, month] = monthStr.split('-');
    const monthName = new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { month: 'long' });
    
    const filteredBills = allBills.filter(b => b.bill_type === 'GST' && b.check_in.startsWith(monthStr));
    
    const doc = new jsPDF();
    const themeColors: Record<string, string> = {
      emerald: '#059669',
      indigo: '#4f46e5',
      rose: '#e11d48',
      amber: '#d97706',
      slate: '#475569'
    };
    const primaryColor = themeColors[hotelSettings.theme] || '#059669';

    // Header
    doc.setTextColor(primaryColor);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelSettings.hotel_name.toUpperCase(), 105, 25, { align: 'center' });
    
    doc.setTextColor(100, 100, 100);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${hotelSettings.hotel_address} | GSTIN: ${hotelSettings.gst_number || 'N/A'}`, 105, 32, { align: 'center' });
    
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(`MONTHLY BILLING REPORT - ${monthName.toUpperCase()} ${year}`, 105, 45, { align: 'center' });

    // Table
    const tableRows = filteredBills.map(b => {
      return [
        b.invoice_id,
        formatDateDDMMYYYY(b.check_in),
        b.guest_name,
        'Multiple/Manual',
        'N/A',
        `Rs. ${b.total_amount}`
      ];
    });

    const totalRevenue = filteredBills.reduce((acc, b) => acc + b.total_amount, 0);

    autoTable(doc, {
      startY: 55,
      head: [['Invoice ID', 'Date', 'Guest', 'Room', 'Nights', 'Total Amount']],
      body: tableRows,
      headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontStyle: 'bold' },
      foot: [['', '', '', '', 'GRAND TOTAL:', `Rs. ${totalRevenue}`]],
      footStyles: { fillColor: [250, 250, 250], textColor: [0, 0, 0], fontStyle: 'bold' },
      margin: { left: 15, right: 15 }
    });

    doc.save(`Monthly-Report-${monthStr}.pdf`);
  };

  const deleteBooking = async (bookingId: number) => {
    if (window.confirm('Are you sure you want to delete this bill/booking?')) {
      setAllBookings(prev => prev.filter(b => b.id !== bookingId));
    }
  };

  const handleCheckoutBooking = async (bookingKey: string) => {
    try {
      setAllBookings(prev => prev.map(b => {
        if ((b.booking_id || String(b.id)) === bookingKey) {
          return { ...b, status: 'checked_out' as any };
        }
        return b;
      }));

      await apiFetch(`/api/bookings/group/${bookingKey}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'checked_out' })
      }).catch(() => {});

      const group = allBookings.filter(b => (b.booking_id || String(b.id)) === bookingKey);
      const todayStr = getLocalDateString();
      const nextHk = { ...hkStatus };
      group.forEach(b => {
        if (b.room_number) {
          nextHk[`${todayStr}:${b.room_number}`] = true;
        }
      });
      setHkStatus(nextHk);
      await apiFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pms_hk_status: JSON.stringify(nextHk) }),
      }).catch(() => {});

      setFolioBookingKey(null);
      alert("Guest checked out successfully! Room(s) released for same-day turnover.");
    } catch (err: any) {
      alert(`Checkout failed: ${err.message}`);
    }
  };

  const clearAllBookings = async () => {
    if (window.confirm('WARNING: This will delete ALL billing history. This action cannot be undone. Are you sure?')) {
      setAllBookings([]);
    }
  };

  const generateTaxExcelReport = (monthStr: string) => {
    const [year, month] = monthStr.split('-').map(Number);
    const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'long' }).toUpperCase();
    
    // Filter GST bills only for the selected month based on bill date (created_at) or check_in
    const filteredBills = allBills.filter(b => {
      if (b.bill_type !== 'GST') return false;
      const dateToUse = b.created_at ? b.created_at.split('T')[0] : b.check_in;
      return dateToUse.startsWith(monthStr);
    });

    const aoaData: any[][] = [];
    
    // Header Row
    aoaData.push([
      "Invoice Date", 
      "Invoice No", 
      "Guest Name", 
      "Guest GSTIN", 
      "Bill Type",
      "Check In",
      "Check Out",
      "Rooms",
      "Taxable Value (Base Price)", 
      "CGST", 
      "SGST", 
      "IGST",
      "Total Invoice Value"
    ]);

    let totalBase = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;
    let totalGrand = 0;

    filteredBills.forEach(bill => {
      const dateToUse = bill.created_at ? bill.created_at.split('T')[0] : bill.check_in;
      const guestGST = bill.guest_gst || '';
      const isInterState = guestGST && guestGST.substring(0, 2) !== (hotelSettings.state_code || '19');
      
      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (bill.bill_type === 'GST') {
        if (isInterState) {
          igst = bill.gst_amount;
        } else {
          cgst = bill.gst_amount / 2;
          sgst = bill.gst_amount / 2;
        }
      }

      let roomsStr = "";
      try {
        const roomsData = JSON.parse(bill.rooms_data);
        roomsStr = roomsData.map((r: any) => r.room_number).join(", ");
      } catch (e) {}

      totalBase += bill.base_price;
      totalCgst += cgst;
      totalSgst += sgst;
      totalIgst += igst;
      totalGrand += bill.total_amount;

      aoaData.push([
        formatDateDDMMYYYY(dateToUse),
        bill.invoice_id,
        bill.guest_name,
        guestGST,
        bill.bill_type,
        formatDateDDMMYYYY(bill.check_in),
        formatDateDDMMYYYY(bill.check_out),
        roomsStr,
        bill.base_price.toFixed(2),
        cgst.toFixed(2),
        sgst.toFixed(2),
        igst.toFixed(2),
        bill.total_amount.toFixed(2)
      ]);
    });

    // Empty row
    aoaData.push([]);
    
    // Totals row
    aoaData.push([
      "TOTALS", "", "", "", "", "", "", "",
      totalBase.toFixed(2),
      totalCgst.toFixed(2),
      totalSgst.toFixed(2),
      totalIgst.toFixed(2),
      totalGrand.toFixed(2)
    ]);

    const ws = XLSX.utils.aoa_to_sheet(aoaData);
    
    // Auto-size columns
    const colWidths = [
      { wch: 12 }, // Date
      { wch: 20 }, // Invoice No
      { wch: 25 }, // Guest Name
      { wch: 18 }, // GSTIN
      { wch: 10 }, // Bill Type
      { wch: 12 }, // Check In
      { wch: 12 }, // Check Out
      { wch: 15 }, // Rooms
      { wch: 22 }, // Taxable
      { wch: 12 }, // CGST
      { wch: 12 }, // SGST
      { wch: 12 }, // IGST
      { wch: 20 }, // Total
    ];
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Tax_Report_${monthName}`);
    XLSX.writeFile(wb, `Tax_Report_${monthName}_${year}.xlsx`);
  };

  const generateMonthlyExcelReport = (monthStr: string) => {
    const [year, month] = monthStr.split('-').map(Number);
    const monthName = new Date(year, month - 1).toLocaleString('default', { month: 'long' }).toUpperCase();
    
    // Get all days in the month
    const daysInMonth = new Date(year, month, 0).getDate();
    
    // Prepare the data array for the worksheet (AOA - Array of Arrays)
    const aoaData: any[][] = [];
    
    // 1. Month Name Header
    aoaData.push([monthName, "", "", "", "", "", "", "", "", ""]);
    aoaData.push(["", "", "", "", "", "", "", "", "", ""]); // Empty row
    
    // Get all rooms sorted by room number
    const sortedRooms = [...rooms].sort((a, b) => a.room_number.localeCompare(b.room_number, undefined, { numeric: true }));

    // Sort GST bills only chronologically by check_in / created_at / id
    const sortedBills = allBills
      .filter((b) => b.bill_type === 'GST')
      .sort((a, b) => {
        const dateA = a.created_at || a.check_in || '';
        const dateB = b.created_at || b.check_in || '';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        return (a.id || 0) - (b.id || 0);
      });

    // Iterate through each day of the month
    for (let day = 1; day <= daysInMonth; day++) {
      // Use zero-padded strings to avoid timezone shift issues
      const currentDateStr = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      const displayDate = `${day}-${new Date(year, month - 1).toLocaleString('default', { month: 'short' })}-${year.toString().slice(-2)}`;
      
      // Add Day Header
      aoaData.push(["DATE", displayDate, "", "", "", "", "", "", "", ""]);
      aoaData.push(["ROOM NO", "RATE", "CGST", "SGST", "TOTAL", "", "", "", "", ""]);

      let dayRateTotal = 0;
      let dayCgstTotal = 0;
      let daySgstTotal = 0;
      let dayGrandTotal = 0;

      // Add a row for every room
      sortedRooms.forEach(room => {
        let roomRate = 0;
        let roomCgst = 0;
        let roomSgst = 0;
        let roomTotal = 0;
        let roomBillFound = false;

        // Find active bills for this room on this specific day (take ONLY the FIRST bill for this room on this date)
        sortedBills.forEach(b => {
          if (roomBillFound) return; // Skip any second or subsequent bill for this room on this date
          try {
            const roomsInBill = JSON.parse(b.rooms_data);
            const isRoomInBill = roomsInBill.some((r: any) => r.room_number === room.room_number);
            
            if (isRoomInBill) {
              const checkInStr = b.check_in; // "YYYY-MM-DD"
              const checkOutStr = b.check_out; // "YYYY-MM-DD"
              
              // A stay is active from checkInStr up to (but not including) checkOutStr
              // If checkInStr === checkOutStr (day use), it's active on that day only
              const isActive = (checkInStr === checkOutStr && currentDateStr === checkInStr) || 
                               (currentDateStr >= checkInStr && currentDateStr < checkOutStr);
              
              if (isActive) {
                roomBillFound = true; // First active bill for this room on currentDateStr found!
                
                const nights = calculateNights(b.check_in, b.check_out);
                
                // Find specific room object in bill
                const thisRoomObj = roomsInBill.find((r: any) => r.room_number && r.room_number.toString().trim() === room.room_number.toString().trim());
                
                let basePriceDaily = 0;
                let gstDaily = 0;

                const totalBasePricePerNight = roomsInBill.reduce((sum: number, r: any) => sum + (Number(r.room_price) || 0), 0);
                const specificRoomPrice = thisRoomObj ? (Number(thisRoomObj.room_price) || 0) : 0;

                if (specificRoomPrice > 0) {
                  basePriceDaily = specificRoomPrice;
                  if (totalBasePricePerNight > 0) {
                    const ratio = specificRoomPrice / totalBasePricePerNight;
                    gstDaily = (b.gst_amount / nights) * ratio;
                  } else {
                    const roomCount = roomsInBill.length || 1;
                    gstDaily = b.gst_amount / (nights * roomCount);
                  }
                } else {
                  const roomCount = roomsInBill.length || 1;
                  const dailyShare = 1 / (nights * roomCount);
                  basePriceDaily = b.base_price * dailyShare;
                  gstDaily = b.gst_amount * dailyShare;
                }
                
                roomRate += basePriceDaily;
                
                if (b.bill_type === 'GST') {
                  roomCgst += gstDaily / 2;
                  roomSgst += gstDaily / 2;
                }
                
                roomTotal += basePriceDaily + gstDaily;
              }
            }
          } catch (e) {
            // Skip invalid bills
          }
        });

        aoaData.push([
          room.room_number,
          roomRate.toFixed(2),
          roomCgst.toFixed(2),
          roomSgst.toFixed(2),
          roomTotal.toFixed(2),
          "", "", "", "", ""
        ]);

        dayRateTotal += roomRate;
        dayCgstTotal += roomCgst;
        daySgstTotal += roomSgst;
        dayGrandTotal += roomTotal;
      });

      // Add summary row at the end of the day's room list
      const lastRowIndex = aoaData.length - 1;
      aoaData[lastRowIndex][6] = "Rate";
      aoaData[lastRowIndex][7] = "Cgst";
      aoaData[lastRowIndex][8] = "Sgst";
      aoaData[lastRowIndex][9] = "Total";
      
      aoaData.push(["", "", "", "", "", "", 
        dayRateTotal.toFixed(2), 
        dayCgstTotal.toFixed(2), 
        daySgstTotal.toFixed(2), 
        dayGrandTotal.toFixed(2)
      ]);
      
      // Add some spacing between days
      aoaData.push(["", "", "", "", "", "", "", "", "", ""]);
      aoaData.push(["", "", "", "", "", "", "", "", "", ""]);
    }

    const worksheet = XLSX.utils.aoa_to_sheet(aoaData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Monthly Report');
    XLSX.writeFile(workbook, `Monthly_Report_${monthName}_${year}.xlsx`);
  };

  const handleGenerateMoneyReceipt = async (
    lead: Booking,
    customGroup?: Booking[],
    folio?: StayFolio,
    mode: 'GST' | 'Normal' = 'GST',
    customDate?: string | Date
  ) => {
    const fKey = lead.booking_id || String(lead.id);
    const group =
      customGroup && customGroup.length > 0
        ? customGroup
        : allBookings.filter(b => b.status === 'confirmed' && (b.booking_id || String(b.id)) === fKey);
    const activeGroup = group.length > 0 ? group : [lead];
    const resolvedFolio = folio !== undefined ? folio : folioLedger[fKey];

    try {
      await generateMoneyReceiptPDF({
        leadBooking: lead,
        groupBookings: activeGroup,
        folio: resolvedFolio,
        mode,
        hotelSettings,
        roomAcTypes,
        roomGeyserTypes,
        formatDate: formatDateDDMMYYYY,
        getBase64Image: getBase64ImageFromURL,
        receiptDate: customDate || billDate || new Date(),
      });
    } catch (err) {
      console.error('Failed to generate Money Receipt PDF:', err);
      alert('Failed to generate Money Receipt PDF. Please try again.');
    }
  };

  const generateGSTBillPDF = async (booking: Booking, includeAdditionalCharges: boolean = true, customGroupBookings?: Booking[], skipSave: boolean = false, skipDownload: boolean = false, customDate?: string | Date) => {
    let groupBookings = customGroupBookings || allBookings.filter(b => b.booking_id === booking.booking_id);
    if (groupBookings.length === 0) {
      groupBookings = [booking];
    }
    
    const invoiceId = getInvoiceId(booking, customDate);

    const doc = new jsPDF();
    const themeColors: Record<string, string> = {
      emerald: '#059669',
      indigo: '#4f46e5',
      rose: '#e11d48',
      amber: '#d97706',
      slate: '#475569'
    };
    const primaryColor = themeColors[hotelSettings.theme] || '#059669';
    const nights = calculateNights(booking.check_in, booking.check_out);
    const additionalCharge = 0;
    
    const roomRows = groupBookings.map((b, idx) => {
      const roomTotal = b.room_price * nights;
      const acLabel = (b as any).ac_type || roomAcTypes[b.room_id] || (b as any).rooms?.ac_type || 'Non-AC';
      const geyserLabel = (b as any).geyser_type || roomGeyserTypes[b.room_id] || (b as any).rooms?.geyser_type || 'Non Geyser';
      const amenities = [acLabel, geyserLabel].filter(Boolean).join(', ');
      return [
        (idx + 1).toString(),
        `Room Accommodation (#${b.room_number} - ${b.room_type} - ${amenities})`,
        '996311',
        nights.toString(),
        `Rs. ${b.room_price}`,
        `Rs. ${roomTotal}`
      ];
    });

    const totalRoomAmount = groupBookings.reduce((acc, curr) => acc + (curr.room_price * nights), 0);
    const subtotal = totalRoomAmount + additionalCharge;
    
    let gstRate = 0;
    if (booking.room_price >= 7500) {
      gstRate = 0.18;
    } else if (booking.room_price >= 1000) {
      gstRate = 0.05;
    } else {
      gstRate = 0;
    }

    const guestGST = (booking as any).guest_gst || '';
    const isInterState = guestGST && guestGST.substring(0, 2) !== (hotelSettings.state_code || '19');
    
    const cgstRate = isInterState ? 0 : gstRate / 2;
    const sgstRate = isInterState ? 0 : gstRate / 2;
    const igstRate = isInterState ? gstRate : 0;
    
    const cgstAmount = totalRoomAmount * cgstRate;
    const sgstAmount = totalRoomAmount * sgstRate;
    const igstAmount = totalRoomAmount * igstRate;
    const totalWithTax = subtotal + cgstAmount + sgstAmount + igstAmount;
    const grandTotal = Math.round(totalWithTax);
    const roundOff = grandTotal - totalWithTax;

    // Save to DB
    if (!skipSave) {
      await saveBillToDb(booking, 'GST', grandTotal, subtotal, cgstAmount + sgstAmount + igstAmount, additionalCharge, groupBookings, invoiceId, customDate);
    }

    const copyLabels = ['Original for Recipient', 'Duplicate for Supplier'];

    for (let i = 0; i < copyLabels.length; i++) {
      if (i > 0) doc.addPage();
      
      // Copy Label
      doc.setFontSize(8);
      doc.setTextColor(150, 150, 150);
      doc.setFont('helvetica', 'bold');
      doc.text(copyLabels[i].toUpperCase(), 190, 10, { align: 'right' });

      // --- NEW PROFESSIONAL DESIGN ---
    
    // 1. Header with Logo
    if (hotelSettings.logo_url) {
      try {
        const logoBase64 = await getBase64ImageFromURL(hotelSettings.logo_url);
        doc.addImage(logoBase64, 'PNG', 20, 15, 25, 25);
      } catch (e) {
        console.error("Logo load error", e);
      }
    }

    // Hotel Name & Details (Right Aligned)
    doc.setTextColor(primaryColor);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelSettings.hotel_name.toUpperCase(), 190, 25, { align: 'right' });
    
    doc.setTextColor(100, 100, 100);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(hotelSettings.hotel_address, 190, 32, { align: 'right' });
    doc.text(`GSTIN: ${hotelSettings.gst_number || 'N/A'} | Contact: ${hotelSettings.contact_info}`, 190, 37, { align: 'right' });

    // Accent Line
    doc.setDrawColor(primaryColor);
    doc.setLineWidth(1.5);
    doc.line(20, 45, 190, 45);

    // Title
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('TAX INVOICE', 20, 55);

    // Info Grid
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text('BILL TO:', 20, 65);
    doc.text('INVOICE DETAILS:', 120, 65);

    let guestY = 71;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text(booking.guest_name, 20, guestY);
    doc.setFont('helvetica', 'normal');

    const compName = booking.company_name;
    const compAddr = booking.company_address;

    if (compName) {
      guestY += 5;
      doc.setFont('helvetica', 'bold');
      doc.text(`Company: ${compName}`, 20, guestY);
      doc.setFont('helvetica', 'normal');
    }
    if (compAddr) {
      guestY += 5;
      doc.text(`Co. Address: ${compAddr}`, 20, guestY);
    }

    guestY += 5;
    doc.text(`Address: ${(booking as any).guest_address || 'N/A'}`, 20, guestY);
    guestY += 5;
    doc.text(`GSTIN: ${guestGST || 'N/A'}`, 20, guestY);
    guestY += 5;
    doc.text(`Phone: ${booking.guest_phone || 'N/A'}`, 20, guestY);

    doc.text(`Invoice No: ${invoiceId}`, 120, 71);
    doc.text(`Date: ${formatDateDDMMYYYY(customDate || new Date())}`, 120, 76);
    doc.text(`Booking ID: ${booking.booking_id}`, 120, 81);
    doc.text(`Stay: ${formatDateDDMMYYYY(booking.check_in)} to ${formatDateDDMMYYYY(booking.check_out)}`, 120, 86);

    // Table
    const tableBody = [...roomRows];

    let startTableY = 95;
    if (compName) startTableY += 5;
    if (compAddr) startTableY += 5;

    autoTable(doc, {
      startY: startTableY,
      head: [['S.No.', 'Description', 'SAC/HSN', 'Qty/Days', 'Rate', 'Amount']],
      body: tableBody,
      headStyles: { 
        fillColor: [250, 250, 250], 
        textColor: [0, 0, 0], 
        fontStyle: 'bold',
        lineWidth: 0.1,
        lineColor: [200, 200, 200]
      },
      bodyStyles: {
        fontSize: 9,
        cellPadding: 5
      },
      alternateRowStyles: {
        fillColor: [252, 252, 252]
      },
      margin: { left: 20, right: 20 }
    });

    let finalY = (doc as any).lastAutoTable.finalY + 10;

    if (finalY > 230) {
      doc.addPage();
      finalY = 20;
    }

    // Summary Section
    doc.setDrawColor(230, 230, 230);
    doc.line(110, finalY, 190, finalY);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    
    const drawRow = (label: string, value: string, y: number, isBold: boolean = false) => {
      if (isBold) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 100, 100);
      }
      doc.text(label, 120, y);
      doc.text(value, 190, y, { align: 'right' });
    };

    drawRow('Subtotal:', `Rs. ${subtotal.toFixed(2)}`, finalY + 8);
    
    let currentY = finalY + 8;
    if (isInterState) {
      currentY += 7;
      drawRow(`IGST (${igstRate * 100}%):`, `Rs. ${igstAmount.toFixed(2)}`, currentY);
    } else {
      currentY += 7;
      drawRow(`CGST (${cgstRate * 100}%):`, `Rs. ${cgstAmount.toFixed(2)}`, currentY);
      currentY += 7;
      drawRow(`SGST (${sgstRate * 100}%):`, `Rs. ${sgstAmount.toFixed(2)}`, currentY);
    }

    if (Math.abs(roundOff) > 0.001) {
      currentY += 7;
      drawRow('Round Off:', `Rs. ${roundOff.toFixed(2)}`, currentY);
    }

    currentY += 10;
    doc.setDrawColor(primaryColor);
    doc.setLineWidth(0.5);
    doc.line(110, currentY - 5, 190, currentY - 5);
    
    doc.setFontSize(12);
    drawRow('GRAND TOTAL:', `Rs. ${grandTotal}`, currentY + 2, true);

    // Footer & Manual Signature Line (no auto-signature or UPI QR)
    const footerY = 260;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('Authorized Signature', 167.5, currentY + 40, { align: 'center' });

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);
    doc.text('TERMS & CONDITIONS:', 20, footerY);
    doc.text('1. This is a computer generated invoice.', 20, footerY + 5);
    doc.text('2. Goods once sold will not be taken back.', 20, footerY + 10);
    doc.text('3. All disputes are subject to local jurisdiction.', 20, footerY + 15);
    }

    if (!skipDownload) {
      doc.save(`${booking.guest_name}_GST_Bill_${booking.booking_id}.pdf`);
    }
    return doc;
  };

  const generateAdvanceReceiptPDF = async () => {
    if (!lastBookingDetails) return;
    const doc = new jsPDF();
    const advancePayment = lastBookingDetails.advancePayment || 0;
    const nights = calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut);
    
    const themeColors: Record<string, string> = {
      emerald: '#059669',
      indigo: '#4f46e5',
      rose: '#e11d48',
      amber: '#d97706',
      slate: '#475569'
    };
    const primaryColor = themeColors[hotelSettings.theme] || '#059669';

    // Header
    doc.setFillColor(primaryColor);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text(hotelSettings.hotel_name, 20, 20);
    
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(hotelSettings.hotel_address, 20, 28);
    doc.text(hotelSettings.contact_info, 20, 33);

    if (hotelSettings.logo_url) {
      try {
        const logoBase64 = await getBase64ImageFromURL(hotelSettings.logo_url);
        doc.addImage(logoBase64, 'PNG', 170, 5, 25, 25);
      } catch (e) {
        console.error("Error adding logo to PDF", e);
      }
    }

    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('ADVANCE PAYMENT RECEIPT', 140, 35);

    // Booking ID & Date
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Booking ID:', 20, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(lastBookingDetails.bookingId, 50, 55);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Date:', 140, 55);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDateDDMMYYYY(new Date()), 160, 55);

    // Guest Details
    doc.setDrawColor(200, 200, 200);
    doc.line(20, 65, 190, 65);
    
    doc.setFont('helvetica', 'bold');
    doc.text('GUEST DETAILS', 20, 75);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Name: ${lastBookingDetails.guestName}`, 20, 85);
    doc.text(`Email: ${lastBookingDetails.guestEmail}`, 20, 92);
    doc.text(`Phone: ${lastBookingDetails.guestPhone}`, 20, 99);

    // Payment Details
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('PAYMENT DETAILS', 20, 115);
    
    autoTable(doc, {
      startY: 120,
      head: [['Description', 'Amount']],
      body: [
        ['Advance Payment for Booking', `Rs. ${advancePayment.toFixed(2)}`],
        ['Stay Duration', `${nights} Days (${formatDateDDMMYYYY(lastBookingDetails.checkIn)} to ${formatDateDDMMYYYY(lastBookingDetails.checkOut)})`],
        ['Room Type(s)', lastBookedRooms.map(r => r.type).join(', ')]
      ],
      headStyles: { fillColor: primaryColor }
    });

    // Summary
    const finalY = (doc as any).lastAutoTable.finalY + 20;
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(primaryColor);
    doc.text('Advance Amount Paid:', 20, finalY);
    doc.text(`Total Advance Paid:`, 80, finalY);
    doc.text(`Rs. ${Math.round(advancePayment)}`, 140, finalY);

    // Note
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Note: This is an advance payment receipt. Room numbers will be assigned upon check-in.', 20, finalY + 15);

    // Footer
    doc.setFontSize(10);
    doc.setTextColor(150, 150, 150);
    doc.setFont('helvetica', 'italic');
    doc.text(`Thank you for choosing ${hotelSettings.hotel_name}!`, 105, 275, { align: 'center' });

    doc.setFontSize(8);
    doc.text('This is a computer generated invoice. Signature not required.', 105, 282, { align: 'center' });

    doc.save(`Advance-Receipt-${lastBookingDetails.bookingId}.pdf`);
  };

  const downloadReceipt = () => {
    if (!lastBookingDetails) return;
    const totalAmount = Math.round(lastBookedRooms.reduce((acc, curr) => acc + ((customPrices[curr.id] || curr.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)), 0));
    const content = `
${hotelSettings.hotel_name.toUpperCase()} BOOKING RECEIPT
-------------------------
Booking ID: ${lastBookingDetails.bookingId}
Date: ${formatDateDDMMYYYY(new Date())}

GUEST DETAILS
Name: ${lastBookingDetails.guestName}
Email: ${lastBookingDetails.guestEmail}
Phone: ${lastBookingDetails.guestPhone}
Guests: ${lastBookingDetails.adults} Adults, ${lastBookingDetails.children} Children

STAY DETAILS
Check-in: ${formatDateDDMMYYYY(lastBookingDetails.checkIn)} (10:30 AM)
Check-out: ${formatDateDDMMYYYY(lastBookingDetails.checkOut)} (09:30 AM)
Default Check-out Time: 09:30 AM
Days: ${calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)}
Plan: ${lastBookingDetails.selectedPlan}

ROOMS
${lastBookedRooms.map(r => `Room (${r.type}): Rs. ${customPrices[r.id] || r.price}/day - Total: Rs. ${(customPrices[r.id] || r.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)}`).join('\n')}

TOTAL AMOUNT: Rs. ${totalAmount}
-------------------------
Thank you for choosing ${hotelSettings.hotel_name}!
    `;
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Receipt-${lastBookingDetails.bookingId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const shareReceipt = async () => {
    if (!lastBookingDetails) return;
    const totalAmount = lastBookedRooms.reduce((acc, curr) => acc + ((customPrices[curr.id] || curr.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)), 0);
    const shareData = {
      title: `${hotelSettings.hotel_name} Booking Receipt`,
      text: `${hotelSettings.hotel_name} Booking Confirmed!\nID: ${lastBookingDetails.bookingId}\nGuest: ${lastBookingDetails.guestName}\nTotal: Rs. ${totalAmount}`,
      url: window.location.href
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.text);
        alert('Receipt details copied to clipboard!');
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const viewMeta: Record<ActiveView, { section: string; title: string }> = {
    dashboard: { section: 'Front Desk', title: 'Overview' },
    housekeeping: { section: 'Housekeeping', title: 'Room List' },
    tape_chart: { section: 'Front Desk', title: 'Tape Chart' },
    grid_download: { section: 'Operations', title: 'GRID Download' },
    availability: { section: 'Front Desk', title: 'Availability & Booking' },
    bookings: { section: 'Front Desk', title: 'Reservations' },
    ai_chatbot: { section: 'Front Desk', title: 'Quick Desk' },
    profiles: { section: 'Property', title: 'Guest Directory' },
    ask_review: { section: 'Property', title: 'Ask For Review' },
    inventory: { section: 'Property', title: 'Room Inventory' },
    billing: { section: 'Finance', title: 'Billing Desk' },
    package_bill: { section: 'Finance', title: 'Package Bill' },
    all_bills: { section: 'Finance', title: 'Invoices & Reports' },
    payment_ledgers: { section: 'Finance', title: 'Payment Ledgers' },
    expenses: { section: 'Finance', title: 'Expenses & Daily Ledger' },
    settings: { section: 'Admin', title: 'Settings' },
  };
  const currentMeta = viewMeta[activeView];

  const handleAuthenticated = (user: StaffUser, token: string) => {
    setJustLoggedOut(false);
    setApiAuthToken(token);
    authTokenRef.current = token;
    setAuthToken(token);
    setCurrentUser(user);
    const allowed = ROLE_ALLOWED_VIEWS[user.role] || [];
    if (!allowed.includes(activeView)) {
      setActiveView(allowed[0] || 'dashboard');
    }
  };

  const handleLogout = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setJustLoggedOut(true);
    // Clear server cookie BEFORE unmounting to prevent immediate auto-resume race
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
    } catch {
      // Proceed with local sign-out even if network is slow/offline
    } finally {
      setApiAuthToken(null);
      authTokenRef.current = null;
      setAuthToken(null);
      setCurrentUser(null);
      setMobileNavOpen(false);
      setRooms([]);
      setAllBookings([]);
      setAllBills([]);
      setGuests([]);
      setHkStatus({});
      setSigningOut(false);
    }
  };

  if (!currentUser || !authToken) {
    return (
      <StaffAuthGate
        hotelName={
          hotelSettings.hotel_name && hotelSettings.hotel_name !== 'LuxeStay'
            ? hotelSettings.hotel_name
            : 'Golden Peacock'
        }
        logoUrl={hotelSettings.logo_url}
        skipAutoResume={justLoggedOut}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const allowedViews = ROLE_ALLOWED_VIEWS[currentUser.role] || [];
  const isManagerOrGM = currentUser.role === 'MANAGING_DIRECTOR';
  const isHouseKeeping = currentUser.role === 'HOUSE_KEEPING';

  const renderPastBillsReportsSection = (mode: 'gst_only' | 'normal_only' = 'gst_only') => {
    const filteredBills = allBills.filter((b) => {
      const matchesSearch =
        b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.invoice_id.toLowerCase().includes(searchQuery.toLowerCase());
      if (mode === 'normal_only') {
        return b.bill_type === 'Normal' && matchesSearch;
      }
      const matchesMonth = b.check_in.startsWith(selectedBillMonth);
      return b.bill_type === 'GST' && matchesSearch && matchesMonth;
    });

    const totalSale = filteredBills.reduce((sum, b) => sum + (Number(b.total_amount) || 0), 0);
    const totalGST = filteredBills.reduce((sum, b) => sum + (Number(b.gst_amount) || 0), 0);
    const totalWithoutGST = totalSale - totalGST;
    const gstBillsOnly = allBills.filter((b) => b.bill_type === 'GST');

    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2.5">
              {mode === 'normal_only' ? 'Guest Bills' : 'GST Bills Archive & Reports'}
              {mode === 'normal_only' && (
                <span className="px-2.5 py-0.5 rounded-md bg-primary/10 text-primary text-xs font-semibold tabular-nums">
                  {filteredBills.length}
                </span>
              )}
            </h3>
            <p className="text-black/40 text-sm mt-0.5">
              {mode === 'normal_only'
                ? 'Normal bills generated from Tape Chart, Reservations, and Billing Desk.'
                : 'Only GST Bills created in Invoices & Reports are saved, archived, and reported here.'}
            </p>
          </div>

          {mode === 'gst_only' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2 bg-white px-3.5 h-10 rounded-xl border border-slate-200 shadow-xs">
                <Calendar size={16} className="text-slate-400" />
                <input
                  type="month"
                  value={selectedBillMonth}
                  onChange={(e) => setSelectedBillMonth(e.target.value)}
                  className="bg-transparent border-none outline-none text-xs font-bold"
                />
              </div>

              <button
                onClick={() => generateMonthlyReportPDF(selectedBillMonth)}
                className="h-10 px-4 bg-primary/10 text-primary rounded-xl text-xs font-bold hover:bg-primary/20 transition-all flex items-center gap-1.5"
              >
                <Download size={15} />
                PDF Report
              </button>

              <button
                onClick={() => downloadBillsAsZip(filteredBills, `GST_Bills_${selectedBillMonth}`)}
                disabled={isZipping}
                className="h-10 px-4 bg-amber-500 text-white rounded-xl text-xs font-bold hover:bg-amber-600 transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="Download selected month bills in a ZIP folder"
              >
                <Archive size={15} />
                {isZipping ? 'Zipping...' : 'Month Bills (ZIP)'}
              </button>

              <button
                onClick={() => downloadBillsAsZip(gstBillsOnly, 'Hotel_GST_Bills_All_History')}
                disabled={isZipping}
                className="h-10 px-4 bg-amber-700 text-white rounded-xl text-xs font-bold hover:bg-amber-800 transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                title="Download all GST bills history in a ZIP folder"
              >
                <FolderArchive size={15} />
                {isZipping ? 'Zipping...' : 'All Bills (ZIP)'}
              </button>

              <button
                onClick={() => generateMonthlyExcelReport(selectedBillMonth)}
                className="h-10 px-4 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition-all flex items-center gap-1.5 shadow-sm"
              >
                <FileText size={15} />
                Occupancy Excel
              </button>

              <button
                onClick={() => generateTaxExcelReport(selectedBillMonth)}
                className="h-10 px-4 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-all flex items-center gap-1.5 shadow-sm"
              >
                <FileText size={15} />
                Tax/GST Excel
              </button>
            </div>
          )}
        </div>

        {mode === 'gst_only' && isZipping && (
          <div className="bg-amber-50 border border-amber-200 text-amber-900 px-6 py-4 rounded-2xl flex items-center justify-between shadow-sm animate-pulse">
            <div className="flex items-center gap-3">
              <RefreshCw size={20} className="animate-spin text-amber-600" />
              <div>
                <p className="font-bold text-sm">Packaging Bills into ZIP Archive...</p>
                <p className="text-xs text-amber-700">{zipProgress || 'Preparing PDFs...'}</p>
              </div>
            </div>
          </div>
        )}

        {mode === 'gst_only' && (
          <div className="grid grid-cols-1 md:grid-cols-3 bg-white rounded-xl border border-slate-200 overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 mb-1.5">Total Sale (Gross)</p>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                ₹{totalSale.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
                {filteredBills.length} GST {filteredBills.length === 1 ? 'invoice' : 'invoices'} in period
              </p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 mb-1.5">Total GST Collected</p>
              <p className="font-mono text-2xl font-semibold text-primary tabular-nums">
                ₹{totalGST.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Tax liability summary</p>
            </div>

            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 mb-1.5">Net Sale (Excluding GST)</p>
              <p className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                ₹{totalWithoutGST.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Net GST room & package revenue</p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {filteredBills.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              {mode === 'normal_only'
                ? 'No Guest Bills yet. Generate a Normal Bill from the Tape Chart, Reservations, or above.'
                : 'No GST invoices found for the selected month.'}
            </div>
          ) : (
            <>
              {/* Mobile Invoice Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {filteredBills
                  .slice()
                  .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                  .map((bill) => {
                    const billRooms = (() => {
                      try {
                        return JSON.parse(bill.rooms_data || '[]');
                      } catch {
                        return [];
                      }
                    })();
                    return (
                      <div key={bill.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold text-primary truncate">{bill.invoice_id}</p>
                            <p className="font-semibold text-sm text-slate-900 truncate mt-0.5">{bill.guest_name}</p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {billRooms.map((r: any) => `#${r.room_number}`).join(', ')} · {bill.bill_type} · {formatDateDDMMYYYY(bill.check_in)}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                              {formatINR(Number(bill.total_amount) || 0, 0)}
                            </p>
                            {Number(bill.gst_amount) > 0 && (
                              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                GST {formatINR(Number(bill.gst_amount), 0)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => setEditingBill(bill)}
                            className="flex-1 h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            onClick={() => downloadBillFromHistory(bill)}
                            className="flex-1 h-9 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-hover inline-flex items-center justify-center gap-1.5"
                          >
                            <Download size={13} /> PDF
                          </button>
                          {isManagerOrGM && (
                            <button
                              onClick={() => deleteBill(bill.id)}
                              className="h-9 px-3 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 inline-flex items-center justify-center"
                              title="Delete Bill"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Desktop Invoice Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                      <th className="px-6 py-3">Invoice ID</th>
                      <th className="px-4 py-3">Guest</th>
                      <th className="px-4 py-3">Room(s)</th>
                      <th className="px-4 py-3">Stay Dates</th>
                      <th className="px-4 py-3 text-right">Amount / GST</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBills
                      .slice()
                      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                      .map((bill) => {
                        const billRooms = (() => {
                          try {
                            return JSON.parse(bill.rooms_data || '[]');
                          } catch {
                            return [];
                          }
                        })();
                        return (
                          <tr key={bill.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <p className="font-mono text-xs font-semibold text-primary tabular-nums">{bill.invoice_id}</p>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-sm text-slate-900">{bill.guest_name}</p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums">{bill.guest_phone}</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <p className="font-mono font-medium text-sm text-slate-900 tabular-nums">{billRooms.map((r: any) => `#${r.room_number}`).join(', ')}</p>
                              <p className="text-xs text-slate-500">{bill.bill_type} Bill</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <p className="text-xs font-mono font-medium text-slate-700 tabular-nums">{formatDateDDMMYYYY(bill.check_in)} – {formatDateDDMMYYYY(bill.check_out)}</p>
                            </td>
                            <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono tabular-nums">
                              <p className="text-sm font-semibold text-slate-900">{formatINR(Number(bill.total_amount) || 0)}</p>
                              <p className="text-[11px] text-slate-500">GST {formatINR(Number(bill.gst_amount) || 0)}</p>
                            </td>
                            <td className="px-6 py-3.5 whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => setEditingBill(bill)}
                                  className="px-2.5 py-1.5 border border-slate-200 bg-white hover:bg-slate-50 rounded-lg text-slate-700 text-xs font-semibold transition-colors inline-flex items-center gap-1"
                                  title="Edit & Recalculate Invoice"
                                >
                                  <Pencil size={13} />
                                  Edit
                                </button>
                                <button
                                  onClick={() => downloadBillFromHistory(bill)}
                                  className="p-2 hover:bg-primary-light rounded-lg text-primary hover:text-primary-hover transition-colors"
                                  title="Download PDF"
                                >
                                  <Download size={16} />
                                </button>
                                {isManagerOrGM && (
                                  <button
                                    onClick={() => deleteBill(bill.id)}
                                    className="p-2 hover:bg-rose-50 rounded-lg text-rose-400 hover:text-rose-600 transition-colors"
                                    title="Delete Bill"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f5f7] text-[#111827] font-sans selection:bg-primary-light flex">
      {/* Left PMS Navigation Sidebar */}
      <Sidebar
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
        logoUrl={hotelSettings.logo_url}
        isLive={isLive}
        isConnected={isConnected}
        isNetlify={isNetlify}
        currentUser={currentUser}
        onLogout={handleLogout}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Slim Sticky Workspace Header */}
        <header className="h-[68px] bg-white/95 backdrop-blur-sm border-b border-slate-200 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 font-medium hidden sm:inline whitespace-nowrap">{currentMeta.section}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-900 font-semibold truncate whitespace-nowrap">{currentMeta.title}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isHouseKeeping && (
              <>
                <button
                  onClick={() => setShowManualBill(true)}
                  className="hidden md:inline-flex h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileText size={14} strokeWidth={1.75} />
                  <span>Manual Bill</span>
                </button>
                <button
                  onClick={() => setActiveView('availability')}
                  className="h-9 px-3.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Plus size={15} strokeWidth={2} />
                  <span className="hidden sm:inline">New Booking</span>
                  <span className="sm:hidden">Book</span>
                </button>
              </>
            )}
            <span className="hidden lg:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium whitespace-nowrap">
              <ShieldCheck size={13} className="text-primary shrink-0" />
              {currentUser.label}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              title="Sign out / Switch user"
            >
              <LogOut size={14} strokeWidth={1.85} />
              <span>{signingOut ? 'Exiting...' : 'Sign out'}</span>
            </button>
          </div>
        </header>

        {dbError && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 lg:px-8 py-3">
            <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-3 text-rose-700">
              <div className="flex items-center gap-3">
                <Info size={18} className="flex-shrink-0" />
                <div className="text-sm font-medium">
                  {(() => {
                    try {
                      const parsed = JSON.parse(dbError);
                      return (
                        <span className="flex flex-col gap-0.5">
                          <span>{parsed.error || dbError}</span>
                          {parsed.diagnostic && (
                            <span className="text-xs opacity-80 mt-1 whitespace-pre-wrap block border-t border-rose-200/50 pt-1">
                              {parsed.diagnostic}
                            </span>
                          )}
                        </span>
                      );
                    } catch {
                      return dbError;
                    }
                  })()}
                </div>
              </div>
              <button 
                onClick={() => setDbError(null)} 
                className="p-1 text-rose-500 hover:text-rose-800 hover:bg-rose-100 rounded-lg transition-colors flex-shrink-0"
                title="Dismiss error message"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20 lg:py-8 lg:pb-8">
          {activeView === 'housekeeping' || (activeView === 'dashboard' && isHouseKeeping) ? (
            <HousekeepingView
              hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
              rooms={rooms}
              bookings={allBookings}
              todayDate={getLocalDateString()}
              formatDate={formatDateDDMMYYYY}
              hkStatus={hkStatus}
              savingStatus={savingHkStatus}
              onToggleDone={toggleHkTaskDone}
            />
          ) : activeView === 'dashboard' ? (
            <OverviewDashboard
              hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
              hotelAddress={hotelSettings.hotel_address || ''}
              rooms={rooms}
              bookings={allBookings}
              bills={allBills}
              folioLedger={folioLedger}
              todayDate={getLocalDateString()}
              formatDate={formatDateDDMMYYYY}
              onNavigate={(view) => setActiveView(view)}
              onQuickBookRoom={(roomNum, checkInDate) => {
                setRoomNumber(roomNum);
                setCheckIn(checkInDate);
                const nextDay = new Date(`${checkInDate}T00:00:00`);
                nextDay.setDate(nextDay.getDate() + 1);
                setCheckOut(getLocalDateString(nextDay));
                setActiveView('availability');
              }}
              onOpenManualBill={() => setShowManualBill(true)}
              onDownloadBill={(bill) => downloadBillFromHistory(bill)}
              onInspectGuestBooking={(guest) => {
                const match = allBookings.find(b => b.status === 'confirmed' && b.guest_name === guest);
                if (match) {
                  setFolioBookingKey(match.booking_id || String(match.id));
                } else {
                  setSearchQuery(guest);
                  setFilterType('all');
                  setFilterStatus('all');
                  setActiveView('bookings');
                }
              }}
              onOpenStayFolio={(booking) => {
                setFolioBookingKey(booking.booking_id || String(booking.id));
              }}
            />
          ) : activeView === 'tape_chart' ? (
            <TapeChart
              rooms={rooms}
              bookings={allBookings}
              folioLedger={folioLedger}
              todayDate={getLocalDateString()}
              maintenanceBlocks={maintenanceBlocks}
              onAddMaintenanceBlock={handleAddMaintenanceBlock}
              onRemoveMaintenanceBlock={handleRemoveMaintenanceBlock}
              onSelectEmptyCell={(roomNum, checkInDate) => {
                setRoomNumber(roomNum);
                setCheckIn(checkInDate);
                const nextDay = new Date(`${checkInDate}T00:00:00`);
                nextDay.setDate(nextDay.getDate() + 1);
                setCheckOut(getLocalDateString(nextDay));
                setActiveView('availability');
              }}
              onOpenStayFolio={(booking) => {
                setFolioBookingKey(booking.booking_id || String(booking.id));
              }}
              onRescheduleBooking={async ({ booking, newCheckIn, newCheckOut, newRoomId }) => {
                try {
                  const res = await apiFetch(`/api/bookings/${booking.id}/schedule`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      check_in: newCheckIn,
                      check_out: newCheckOut,
                      room_id: newRoomId,
                    }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    return { success: false, error: data.error || 'Could not update booking.' };
                  }
                  if (data.booking) {
                    setAllBookings((prev) =>
                      prev.map((b) =>
                        b.id === booking.id
                          ? {
                              ...b,
                              check_in: data.booking.check_in,
                              check_out: data.booking.check_out,
                              room_id: data.booking.room_id,
                              room_number: data.booking.room_number,
                              room_type: data.booking.room_type,
                            }
                          : b
                      )
                    );
                  }
                  return { success: true };
                } catch (err: any) {
                  return { success: false, error: err?.message || 'Network error while updating booking.' };
                }
              }}
            />
          ) : activeView === 'grid_download' ? (
            <GridDownloadView
              hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
              hotelAddress={hotelSettings.hotel_address || ''}
              hotelPhone={hotelSettings.contact_info || ''}
              generatedBy={currentUser?.label || ''}
              rooms={rooms}
              bookings={allBookings}
              folioLedger={folioLedger}
              todayDate={getLocalDateString()}
              onOpenStayFolio={(booking) => {
                setFolioBookingKey(booking.booking_id || String(booking.id));
              }}
              onQuickBookRoom={(roomNum, checkInDate) => {
                setRoomNumber(roomNum);
                setCheckIn(checkInDate);
                const nextDay = new Date(`${checkInDate}T00:00:00`);
                nextDay.setDate(nextDay.getDate() + 1);
                setCheckOut(getLocalDateString(nextDay));
                setActiveView('availability');
              }}
            />
          ) : activeView === 'availability' ? (
            <div className="grid lg:grid-cols-12 gap-6 lg:gap-8">
            
            {/* Form Section */}
            <div className="lg:col-span-5">
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white rounded-xl p-6 border border-slate-200"
              >
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2.5">
                    <Search className="text-primary" size={20} />
                    Check Availability
                  </h2>
                  {isLive && (
                    <span className="text-xs font-medium text-emerald-700">
                      Live inventory
                    </span>
                  )}
                </div>

                <form onSubmit={checkAvailability} className="space-y-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                      <DoorOpen size={14} /> Room Number
                    </label>
                    <select 
                      required
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                    >
                      <option value="">Select a room...</option>
                      {rooms.map(room => (
                        <option key={room.id} value={room.room_number}>
                          Room {room.room_number} — {room.type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                        <Calendar size={14} /> Check-in
                      </label>
                      <input 
                        type="date" 
                        required
                        value={checkIn}
                        onChange={(e) => setCheckIn(e.target.value)}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                        <Calendar size={14} /> Check-out
                      </label>
                      <input 
                        type="date" 
                        required
                        value={checkOut}
                        onChange={(e) => setCheckOut(e.target.value)}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                        <Clock size={14} /> Check-in Time
                      </label>
                      <div className="w-full h-12 px-4 rounded-xl bg-black/5 flex items-center text-sm font-medium text-black/60">
                        10:30 AM (Default)
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                        <Clock size={14} /> Check-out Time
                      </label>
                      <input 
                        type="time" 
                        required
                        value={departureTime}
                        onChange={(e) => setDepartureTime(e.target.value)}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                      <p className="text-[10px] text-black/30 font-medium">Default: 09:30 AM</p>
                    </div>
                  </div>

                  <button 
                    type="submit"
                    disabled={loading}
                    className="w-full h-14 bg-primary hover:bg-primary-hover text-white rounded-2xl font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed group"
                  >
                    {loading ? 'Searching...' : 'Check Availability'}
                    {!loading && <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />}
                  </button>
                </form>
              </motion.div>

              {/* Daily Bookings Section */}
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
                className="bg-white rounded-xl p-6 border border-slate-200 mt-8"
              >
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-semibold flex items-center gap-3">
                    <Calendar className="text-primary" size={20} />
                    Daily Bookings
                  </h3>
                  <input 
                    type="date" 
                    value={dailyBookingsDate}
                    onChange={(e) => setDailyBookingsDate(e.target.value)}
                    className="text-xs font-bold bg-black/5 px-3 py-2 rounded-lg border-transparent focus:bg-white focus:border-primary focus:ring-0 outline-none transition-all"
                  />
                </div>

                <div className="space-y-4">
                  {(() => {
                    const dayBookings = allBookings.filter(b => 
                      b.status === 'confirmed' && 
                      b.check_in <= dailyBookingsDate && 
                      b.check_out > dailyBookingsDate
                    );
                    
                    // Group by booking_id to avoid double counting rooms in the same booking
                    // Actually, the user wants "how many room booked", so we count unique room_numbers
                    const bookedRooms = Array.from(new Set(dayBookings.map(b => b.room_number)));
                    
                    if (dayBookings.length === 0) {
                      return (
                        <div className="text-center py-8 bg-black/2 px-4 rounded-2xl border border-dashed border-black/5">
                          <p className="text-sm text-black/40">No bookings for this date</p>
                        </div>
                      );
                    }

                    return (
                      <>
                        <div className="flex items-center justify-between p-4 bg-primary-light rounded-2xl border border-primary-light/50">
                          <span className="text-sm font-bold text-primary">Total Rooms Booked</span>
                          <span className="text-xl font-black text-primary">{bookedRooms.length}</span>
                        </div>
                        
                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2 no-scrollbar">
                          {dayBookings.map((booking, idx) => (
                            <div key={idx} className="p-4 bg-black/2 rounded-2xl border border-black/5 flex items-center justify-between hover:bg-black/5 transition-colors">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-white rounded-xl flex items-center justify-center text-primary shadow-sm font-bold text-xs">
                                  {booking.room_number}
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-sm font-bold truncate max-w-[120px]">{booking.guest_name}</span>
                                  <div className="flex items-center gap-2 text-[10px] text-black/40 uppercase tracking-widest font-bold">
                                    <span>{booking.room_type}</span>
                                    <span>•</span>
                                    <span className="flex items-center gap-1"><Phone size={10} /> {booking.guest_phone}</span>
                                  </div>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-[10px] font-bold text-black/40 block">PLAN</span>
                                <span className="text-[10px] font-bold text-primary">{booking.plan}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </motion.div>
            </div>

            {/* Results Section */}
            <div className="lg:col-span-7">
              <AnimatePresence mode="wait">
                {result ? (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className={`rounded-xl p-6 md:p-8 border ${result.available ? 'bg-primary-light/60 border-primary/20' : 'bg-rose-50 border-rose-200'}`}
                  >
                    <div className="flex items-start justify-between mb-8">
                      <div>
                        <div className="flex flex-wrap gap-4 mb-4">
                          <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wider ${result.available ? 'bg-primary text-white' : 'bg-rose-600 text-white'}`}>
                            {result.available ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                            {result.available ? 'Available' : 'Unavailable'}
                          </div>
                          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wider bg-black/5 text-black/60">
                            <Bed size={16} />
                            {result.rooms.filter(r => r.is_available).length} Available
                          </div>
                          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-bold uppercase tracking-wider bg-rose-50 text-rose-600">
                            <XCircle size={16} />
                            {result.rooms.filter(r => !r.is_available).length} Rooms Booked
                          </div>
                        </div>
                        <h3 className="text-3xl font-bold">
                          {result.available ? 'Room Availability Found' : 'No Rooms Available'}
                        </h3>
                        <p className="text-black/40 text-sm mt-2">
                          Default Check-in: 10:30 AM | Check-out: 09:30 AM
                        </p>
                      </div>
                    </div>

                    {result ? (
                      <div className="space-y-8">
                        <div className="space-y-3">
                          {(() => {
                            const availableRooms = result.rooms.filter(r => r.is_available);
                            const roomTypeGroups = Array.from(
                              availableRooms.reduce((map, rm) => {
                                const list = map.get(rm.type) || [];
                                list.push(rm);
                                map.set(rm.type, list);
                                return map;
                              }, new Map<string, Room[]>())
                            );
                            const sharedNum = parseFloat(sameRateValue);
                            const hasValidShared = sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0;
                            const toggleSelectRoomList = (roomsToAdd: Room[]) => {
                              const allSelected = roomsToAdd.every((r) => selectedRoomIds.includes(r.id));
                              if (allSelected) {
                                const removeSet = new Set(roomsToAdd.map((r) => r.id));
                                setSelectedRoomIds((prev) => prev.filter((id) => !removeSet.has(id)));
                                setRoomAcTypes((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => delete next[r.id]);
                                  return next;
                                });
                                setRoomGeyserTypes((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => delete next[r.id]);
                                  return next;
                                });
                                setRoomGuests((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => delete next[r.id]);
                                  return next;
                                });
                              } else {
                                const mergedIds = Array.from(new Set([...selectedRoomIds, ...roomsToAdd.map((r) => r.id)]));
                                setSelectedRoomIds(mergedIds);
                                setRoomAcTypes((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => {
                                    if (!next[r.id]) next[r.id] = r.ac_type === 'AC' ? 'AC' : 'Non-AC';
                                  });
                                  return next;
                                });
                                setRoomGeyserTypes((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => {
                                    if (!next[r.id]) next[r.id] = r.geyser_type === 'Geyser' ? 'Geyser' : 'Non Geyser';
                                  });
                                  return next;
                                });
                                setRoomGuests((prev) => {
                                  const next = { ...prev };
                                  roomsToAdd.forEach((r) => {
                                    if (!next[r.id]) next[r.id] = { adults: 2, children: 0 };
                                  });
                                  return next;
                                });
                                if (hasValidShared) {
                                  applyRateToRooms(sharedNum, mergedIds);
                                }
                              }
                            };

                            return (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5">
                                    <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                                      <Bed size={14} /> Select Rooms
                                    </label>
                                    {availableRooms.length > 0 && (
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                                        {selectedRoomIds.length} / {availableRooms.length} selected
                                      </span>
                                    )}
                                  </div>
                                  {availableRooms.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => toggleSelectRoomList(availableRooms)}
                                      className="text-[11px] font-bold text-primary hover:underline"
                                    >
                                      {selectedRoomIds.length === availableRooms.length ? 'Deselect All' : 'Select All Available'}
                                    </button>
                                  )}
                                </div>

                                {roomTypeGroups.length > 1 && (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quick Pick:</span>
                                    {roomTypeGroups.map(([type, typeRooms]) => {
                                      const selCount = typeRooms.filter((r) => selectedRoomIds.includes(r.id)).length;
                                      const allInType = selCount === typeRooms.length;
                                      return (
                                        <button
                                          key={type}
                                          type="button"
                                          onClick={() => toggleSelectRoomList(typeRooms)}
                                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                                            allInType
                                              ? 'bg-primary text-white border-primary'
                                              : selCount > 0
                                                ? 'bg-primary/10 text-primary border-primary/30'
                                                : 'bg-white text-slate-600 border-slate-200 hover:border-primary/50'
                                          }`}
                                        >
                                          {allInType ? '✓ ' : '+ '}{type} ({selCount > 0 ? `${selCount}/${typeRooms.length}` : `${typeRooms.length} free`})
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                {availableRooms.length > 0 && (
                                  <div className={`rounded-xl border p-3 transition-all ${sameRateEnabled ? 'bg-blue-50/80 border-blue-200' : 'bg-slate-50 border-slate-200'}`}>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                      <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={sameRateEnabled}
                                          onChange={(e) => {
                                            const checked = e.target.checked;
                                            setSameRateEnabled(checked);
                                            if (checked) {
                                              const firstSel = availableRooms.find((r) => selectedRoomIds.includes(r.id)) || availableRooms[0];
                                              const seedRate = sameRateValue
                                                ? parseFloat(sameRateValue)
                                                : (firstSel ? Number(customPrices[firstSel.id] ?? firstSel.price) : 0);
                                              if (seedRate > 0) {
                                                setSameRateValue(String(seedRate));
                                                if (selectedRoomIds.length > 0) {
                                                  applyRateToRooms(seedRate, selectedRoomIds);
                                                }
                                              }
                                            }
                                          }}
                                          className="w-4 h-4 rounded border-blue-400 text-primary focus:ring-primary"
                                        />
                                        <div>
                                          <span className="text-xs font-bold text-slate-900">Same rate for all rooms</span>
                                          <p className="text-[10px] text-slate-500">
                                            {selectedRoomIds.length > 0
                                              ? `Applies uniformly to ${selectedRoomIds.length} selected ${selectedRoomIds.length === 1 ? 'room' : 'rooms'} (and any room you add next)`
                                              : 'Set once and every room you select uses this nightly rate'}
                                          </p>
                                        </div>
                                      </label>
                                      {sameRateEnabled && (
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="text-[10px] font-bold uppercase text-blue-700">Rs.</span>
                                          <input
                                            type="number"
                                            min="0"
                                            placeholder="Rate / night"
                                            value={sameRateValue}
                                            onChange={(e) => {
                                              const raw = e.target.value;
                                              setSameRateValue(raw);
                                              const parsed = parseFloat(raw);
                                              if (Number.isFinite(parsed) && parsed >= 0 && selectedRoomIds.length > 0) {
                                                applyRateToRooms(parsed, selectedRoomIds);
                                              }
                                            }}
                                            className="w-28 h-9 px-2.5 rounded-lg bg-white border border-blue-300 text-sm font-bold text-slate-900 focus:border-primary focus:ring-0 outline-none"
                                          />
                                          {selectedRoomIds.length > 0 && hasValidShared && (
                                            <button
                                              type="button"
                                              onClick={() => applyRateToRooms(sharedNum, selectedRoomIds)}
                                              className="h-9 px-3 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-primary-hover transition-colors"
                                            >
                                              Applied
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <div className="grid gap-3">
                          {result.rooms.map((room) => {
                            const isSelected = selectedRoomIds.includes(room.id);
                            const rg = getRoomGuestCount(room.id);
                            const sharedNum = parseFloat(sameRateValue);
                            const displayedRate = isSelected && sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0
                              ? sharedNum
                              : (customPrices[room.id] ?? room.price);
                            return (
                              <div 
                                key={room.id}
                                onClick={() => {
                                  if (!room.is_available) return;
                                  if (isSelected) {
                                    setSelectedRoomIds(selectedRoomIds.filter(id => id !== room.id));
                                    const newAcTypes = { ...roomAcTypes };
                                    delete newAcTypes[room.id];
                                    setRoomAcTypes(newAcTypes);
                                    const newGeyserTypes = { ...roomGeyserTypes };
                                    delete newGeyserTypes[room.id];
                                    setRoomGeyserTypes(newGeyserTypes);
                                    const nextGuests = { ...roomGuests };
                                    delete nextGuests[room.id];
                                    setRoomGuests(nextGuests);
                                  } else {
                                    setSelectedRoomIds([...selectedRoomIds, room.id]);
                                    setRoomAcTypes({ ...roomAcTypes, [room.id]: room.ac_type === 'AC' ? 'AC' : 'Non-AC' });
                                    setRoomGeyserTypes({ ...roomGeyserTypes, [room.id]: room.geyser_type === 'Geyser' ? 'Geyser' : 'Non Geyser' });
                                    setRoomGuests({ ...roomGuests, [room.id]: roomGuests[room.id] || { adults: 2, children: 0 } });
                                    if (sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0) {
                                      setCustomPrices((prev) => ({ ...prev, [room.id]: sharedNum }));
                                    }
                                  }
                                }}
                                className={`p-4 rounded-2xl border transition-all flex flex-col gap-3 ${!room.is_available ? 'bg-rose-50/30 border-rose-100/50 opacity-80 cursor-not-allowed' : isSelected ? 'bg-primary text-white border-primary shadow-md cursor-pointer' : 'bg-white text-black border-black/5 hover:border-primary cursor-pointer'}`}
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="flex items-center gap-4">
                                    <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${!room.is_available ? 'border-rose-200 bg-rose-50' : isSelected ? 'border-white bg-white/20' : 'border-black/10'}`}>
                                      {!room.is_available ? <XCircle size={14} className="text-rose-500" /> : isSelected && <CheckCircle2 size={14} />}
                                    </div>
                                    <div>
                                      <p className={`font-bold ${!room.is_available ? 'text-rose-900/60' : ''}`}>Room {room.room_number}</p>
                                      <div className="flex items-center gap-2">
                                        <p className={`text-xs ${isSelected && room.is_available ? 'text-white/75' : 'text-black/40'}`}>{room.type}</p>
                                        {isSelected && (
                                          <span className="text-[10px] font-bold bg-white/20 text-white px-2 py-0.5 rounded-full">
                                            {rg.adults}A{rg.children > 0 ? ` ${rg.children}C` : ''}
                                          </span>
                                        )}
                                      </div>
                                      {!room.is_available && (
                                        <span className="mt-1 inline-block text-[9px] font-black bg-rose-100 text-rose-600 px-2 py-0.5 rounded-full uppercase tracking-tight">
                                          Booked
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {room.is_available && (
                                    <div className="text-right flex flex-col items-end gap-1.5">
                                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                        <span className={`text-[10px] font-bold uppercase ${isSelected ? 'text-white/75' : 'opacity-50'}`}>
                                          {isSelected && sameRateEnabled ? 'Shared Rate:' : 'Room Rate:'}
                                        </span>
                                        <input 
                                          type="number"
                                          value={displayedRate}
                                          onChange={(e) => {
                                            const val = parseFloat(e.target.value) || 0;
                                            if (isSelected && sameRateEnabled) {
                                              setSameRateValue(String(val));
                                              applyRateToRooms(val, selectedRoomIds);
                                            } else {
                                              setCustomPrices({ ...customPrices, [room.id]: val });
                                            }
                                          }}
                                          className={`w-24 h-8 px-2 rounded-lg text-sm font-bold border transition-all outline-none ${isSelected ? 'bg-white/20 border-white/30 text-white focus:bg-white/30' : 'bg-black/5 border-black/5 focus:bg-white focus:border-primary'}`}
                                        />
                                      </div>
                                      <p className={`text-[10px] ${isSelected ? 'text-white/75' : 'text-black/40'}`}>
                                        Total: Rs. {displayedRate * calculateNights(checkIn, checkOut)}
                                      </p>
                                    </div>
                                  )}
                                </div>

                                {room.is_available && isSelected && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="pt-2.5 border-t border-white/20 flex flex-wrap items-center justify-between gap-2.5"
                                  >
                                    {/* Per-room Adults & Children steppers */}
                                    <div className="flex flex-wrap items-center gap-2">
                                      <div className="flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-lg px-2 py-1">
                                        <span className="text-[10px] font-bold uppercase text-white/80 mr-0.5">Adults</span>
                                        <button
                                          type="button"
                                          onClick={() => updateRoomGuestCount(room.id, 'adults', rg.adults - 1)}
                                          disabled={rg.adults <= 1}
                                          className="w-5 h-5 rounded bg-white/20 hover:bg-white/35 disabled:opacity-40 flex items-center justify-center text-xs font-bold leading-none"
                                          aria-label={`Decrease adults for Room ${room.room_number}`}
                                        >
                                          −
                                        </button>
                                        <span className="w-5 text-center text-xs font-extrabold">{rg.adults}</span>
                                        <button
                                          type="button"
                                          onClick={() => updateRoomGuestCount(room.id, 'adults', rg.adults + 1)}
                                          className="w-5 h-5 rounded bg-white/20 hover:bg-white/35 flex items-center justify-center text-xs font-bold leading-none"
                                          aria-label={`Increase adults for Room ${room.room_number}`}
                                        >
                                          +
                                        </button>
                                      </div>

                                      <div className="flex items-center gap-1.5 bg-white/10 border border-white/20 rounded-lg px-2 py-1">
                                        <span className="text-[10px] font-bold uppercase text-white/80 mr-0.5">Child</span>
                                        <button
                                          type="button"
                                          onClick={() => updateRoomGuestCount(room.id, 'children', rg.children - 1)}
                                          disabled={rg.children <= 0}
                                          className="w-5 h-5 rounded bg-white/20 hover:bg-white/35 disabled:opacity-40 flex items-center justify-center text-xs font-bold leading-none"
                                          aria-label={`Decrease children for Room ${room.room_number}`}
                                        >
                                          −
                                        </button>
                                        <span className="w-5 text-center text-xs font-extrabold">{rg.children}</span>
                                        <button
                                          type="button"
                                          onClick={() => updateRoomGuestCount(room.id, 'children', rg.children + 1)}
                                          className="w-5 h-5 rounded bg-white/20 hover:bg-white/35 flex items-center justify-center text-xs font-bold leading-none"
                                          aria-label={`Increase children for Room ${room.room_number}`}
                                        >
                                          +
                                        </button>
                                      </div>
                                    </div>

                                    {/* Per-room AC & Geyser toggles */}
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <div className="flex bg-white/10 rounded-lg p-0.5 border border-white/20">
                                        <button
                                          type="button"
                                          onClick={() => setRoomAcTypes({ ...roomAcTypes, [room.id]: 'AC' })}
                                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${roomAcTypes[room.id] === 'AC' ? 'bg-white text-primary shadow-sm' : 'text-white/70 hover:text-white'}`}
                                        >
                                          AC
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setRoomAcTypes({ ...roomAcTypes, [room.id]: 'Non-AC' })}
                                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${roomAcTypes[room.id] === 'Non-AC' || !roomAcTypes[room.id] ? 'bg-white text-primary shadow-sm' : 'text-white/70 hover:text-white'}`}
                                        >
                                          Non-AC
                                        </button>
                                      </div>
                                      <div className="flex bg-white/10 rounded-lg p-0.5 border border-white/20">
                                        <button
                                          type="button"
                                          onClick={() => setRoomGeyserTypes({ ...roomGeyserTypes, [room.id]: 'Geyser' })}
                                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${roomGeyserTypes[room.id] === 'Geyser' ? 'bg-white text-primary shadow-sm' : 'text-white/70 hover:text-white'}`}
                                        >
                                          Geyser
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setRoomGeyserTypes({ ...roomGeyserTypes, [room.id]: 'Non Geyser' })}
                                          className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${roomGeyserTypes[room.id] === 'Non Geyser' || !roomGeyserTypes[room.id] ? 'bg-white text-primary shadow-sm' : 'text-white/70 hover:text-white'}`}
                                        >
                                          Non Geyser
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="space-y-4">
                          {selectedRoomIds.length > 0 && (() => {
                            const selectedRoomsList = result.rooms.filter((r) => selectedRoomIds.includes(r.id));
                            const nightsCount = calculateNights(checkIn, checkOut);
                            const totals = getBatchGuestTotals(selectedRoomIds);
                            const sharedNum = parseFloat(sameRateValue);
                            const grandRoomTotal = selectedRoomsList.reduce((acc, curr) => {
                              const r = sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0
                                ? sharedNum
                                : (customPrices[curr.id] ?? curr.price);
                              return acc + r * nightsCount;
                            }, 0);
                            return (
                              <div className="bg-primary-light rounded-2xl p-4 border border-primary-light space-y-3">
                                <div className="flex flex-wrap justify-between items-start gap-3">
                                  <div>
                                    <p className="text-[10px] font-bold uppercase tracking-widest text-primary-text">Selected Batch Summary</p>
                                    <p className="text-sm font-semibold text-primary-text mt-0.5">
                                      {selectedRoomIds.length} {selectedRoomIds.length === 1 ? 'Room' : 'Rooms'} · {totals.adults} {totals.adults === 1 ? 'Adult' : 'Adults'}{totals.children > 0 ? `, ${totals.children} ${totals.children === 1 ? 'Child' : 'Children'}` : ''}
                                    </p>
                                    {sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0 && (
                                      <p className="text-[11px] font-semibold text-blue-700 mt-0.5">
                                        Same rate active: Rs. {sharedNum}/night per room
                                      </p>
                                    )}
                                  </div>
                                  <div className="text-right flex flex-col items-end gap-2">
                                    <div>
                                      <p className="text-[10px] font-bold uppercase tracking-widest text-primary-text">Total Price ({nightsCount}N)</p>
                                      <p className="text-xl font-bold text-primary-text">
                                        Rs. {grandRoomTotal.toLocaleString('en-IN')}
                                      </p>
                                    </div>
                                    {roomNumber !== '' && (
                                      <button 
                                        type="button"
                                        onClick={() => {
                                          setRoomNumber('');
                                          window.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                        className="flex items-center gap-1 px-3 py-1 bg-white/40 hover:bg-white/60 text-primary-text rounded-lg text-[10px] font-bold transition-all border border-white/40"
                                      >
                                        <Plus size={12} /> Add another room
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-black/5">
                                  {selectedRoomsList.map((rm) => {
                                    const g = getRoomGuestCount(rm.id);
                                    const rt = sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0
                                      ? sharedNum
                                      : (customPrices[rm.id] ?? rm.price);
                                    return (
                                      <span
                                        key={rm.id}
                                        className="text-[11px] font-semibold bg-white/80 text-slate-800 px-2.5 py-1 rounded-lg border border-black/5"
                                      >
                                        Rm {rm.room_number} · {g.adults}A{g.children > 0 ? ` ${g.children}C` : ''} · Rs. {rt}/n
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}
                          <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                              <Filter size={14} /> Accommodation Summary
                            </label>
                            <div className="flex flex-col sm:flex-row gap-3">
                              {['AC', 'Non-AC'].map((type) => {
                                const count = selectedRoomIds.filter(id => roomAcTypes[id] === type || (!roomAcTypes[id] && type === 'Non-AC')).length;
                                
                                return (
                                  <div 
                                    key={type}
                                    className={`flex-1 p-3 rounded-xl border transition-all flex flex-col items-center justify-center gap-1 ${count > 0 ? 'bg-primary/10 border-primary text-primary' : 'bg-white border-black/5 text-black/40'}`}
                                  >
                                    <span className="text-[10px] font-bold uppercase">{type}</span>
                                    <span className="text-[8px] opacity-60">{count} Selected</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          <div className="space-y-3">
                            <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                              <Filter size={14} /> Select Plan
                            </label>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {(['Only Room', 'Room With Breakfast', 'Food Package', 'Stay + Food Package'] as const).map((p) => (
                                <button
                                  type="button"
                                  key={p}
                                  onClick={() => {
                                    setSelectedPlan(p);
                                    const n = calculateNights(checkIn, checkOut) || 1;
                                    if (p === 'Food Package') {
                                      setBookingPackageDetails('Breakfast, Lunch & Dinner');
                                      setBookingPackageRows((prev) =>
                                        prev.length === 1
                                          ? [{ ...prev[0], persons: Math.max(1, adults), days: n, ratePerPersonPerDay: prev[0].ratePerPersonPerDay === 1000 ? 400 : prev[0].ratePerPersonPerDay }]
                                          : prev
                                      );
                                    } else if (p === 'Stay + Food Package') {
                                      setBookingPackageDetails('Room Stay + Breakfast, Lunch & Dinner');
                                      setBookingPackageRows((prev) =>
                                        prev.length === 1
                                          ? [{ ...prev[0], persons: Math.max(1, adults), days: n, ratePerPersonPerDay: prev[0].ratePerPersonPerDay === 400 ? 1000 : prev[0].ratePerPersonPerDay }]
                                          : prev
                                      );
                                    }
                                  }}
                                  className={`min-h-[52px] px-2 rounded-xl text-[10.5px] font-bold border transition-all flex flex-col items-center justify-center gap-1 leading-tight text-center ${
                                    selectedPlan === p
                                      ? 'bg-primary text-white border-primary shadow-md'
                                      : 'bg-white text-black/65 border-black/10 hover:border-primary'
                                  }`}
                                >
                                  {p === 'Only Room' && <Bed size={14} />}
                                  {p === 'Room With Breakfast' && <Coffee size={14} />}
                                  {p === 'Food Package' && <PackageIcon size={14} />}
                                  {p === 'Stay + Food Package' && <FileText size={14} />}
                                  <span>{p}</span>
                                </button>
                              ))}
                            </div>

                            {(selectedPlan === 'Food Package' || selectedPlan === 'Stay + Food Package') && (
                              <div className="rounded-2xl border-2 border-primary/25 bg-primary/5 p-3.5 sm:p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-extrabold uppercase tracking-wider text-primary">
                                      {selectedPlan} Calculator
                                    </p>
                                    <p className="text-[11px] text-slate-600">
                                      {selectedPlan === 'Stay + Food Package'
                                        ? 'Enter Persons × Days × Rate/Head (add extra rows for different rates)'
                                        : 'Food package amount will be added directly to the guest Folio'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBookingPackageRows((prev) => [
                                        ...prev,
                                        {
                                          id: `BR-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                                          label: '',
                                          persons: 2,
                                          days: calculateNights(checkIn, checkOut) || 1,
                                          ratePerPersonPerDay: selectedPlan === 'Stay + Food Package' ? 1000 : 400,
                                        },
                                      ])
                                    }
                                    className="h-8 px-3 rounded-lg bg-primary text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-primary-hover"
                                  >
                                    <Plus size={14} /> Add Row
                                  </button>
                                </div>

                                <div className="space-y-2.5">
                                  {bookingPackageRows.map((row, idx) => {
                                    const rowAmt =
                                      Math.max(1, Number(row.persons) || 0) *
                                      Math.max(1, Number(row.days) || 0) *
                                      Math.max(0, Number(row.ratePerPersonPerDay) || 0);
                                    return (
                                      <div
                                        key={row.id}
                                        className="rounded-xl bg-white border border-slate-200 p-3 space-y-2"
                                      >
                                        <div className="flex items-center gap-2">
                                          <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-[10px] font-mono font-bold inline-flex items-center justify-center shrink-0">
                                            {idx + 1}
                                          </span>
                                          <input
                                            type="text"
                                            placeholder="Optional note (e.g. AC Room, Kids, Veg)"
                                            value={row.label || ''}
                                            onChange={(e) =>
                                              setBookingPackageRows((prev) =>
                                                prev.map((r) => (r.id === row.id ? { ...r, label: e.target.value } : r))
                                              )
                                            }
                                            className="flex-1 h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 focus:bg-white focus:border-primary outline-none text-xs"
                                          />
                                          {bookingPackageRows.length > 1 && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setBookingPackageRows((prev) => prev.filter((r) => r.id !== row.id))
                                              }
                                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                              aria-label="Remove package row"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          )}
                                        </div>

                                        <div className="grid grid-cols-3 gap-2 items-end">
                                          <div className="space-y-1">
                                            <label className="block text-[10px] font-bold uppercase text-slate-600 whitespace-nowrap">
                                              Persons
                                            </label>
                                            <input
                                              type="number"
                                              min={1}
                                              value={row.persons}
                                              onChange={(e) =>
                                                setBookingPackageRows((prev) =>
                                                  prev.map((r) =>
                                                    r.id === row.id
                                                      ? { ...r, persons: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                                      : r
                                                  )
                                                )
                                              }
                                              className="w-full h-10 px-2 rounded-lg bg-slate-50 border border-slate-300 focus:bg-white focus:border-primary outline-none text-sm font-mono font-bold tabular-nums"
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <label className="block text-[10px] font-bold uppercase text-slate-600 whitespace-nowrap">
                                              Days
                                            </label>
                                            <input
                                              type="number"
                                              min={1}
                                              value={row.days}
                                              onChange={(e) =>
                                                setBookingPackageRows((prev) =>
                                                  prev.map((r) =>
                                                    r.id === row.id
                                                      ? { ...r, days: Math.max(1, parseInt(e.target.value, 10) || 1) }
                                                      : r
                                                  )
                                                )
                                              }
                                              className="w-full h-10 px-2 rounded-lg bg-slate-50 border border-slate-300 focus:bg-white focus:border-primary outline-none text-sm font-mono font-bold tabular-nums"
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <label className="block text-[10px] font-bold uppercase text-primary whitespace-nowrap">
                                              Rate / Head
                                            </label>
                                            <input
                                              type="number"
                                              min={0}
                                              value={row.ratePerPersonPerDay}
                                              onChange={(e) =>
                                                setBookingPackageRows((prev) =>
                                                  prev.map((r) =>
                                                    r.id === row.id
                                                      ? { ...r, ratePerPersonPerDay: Math.max(0, parseFloat(e.target.value) || 0) }
                                                      : r
                                                  )
                                                )
                                              }
                                              className="w-full h-10 px-2 rounded-lg bg-white border-2 border-primary/40 focus:border-primary outline-none text-sm font-mono font-bold tabular-nums"
                                            />
                                          </div>
                                        </div>

                                        <div className="flex justify-between text-[11px] font-mono bg-slate-50 px-2.5 py-1 rounded-md">
                                          <span className="text-slate-600">
                                            {row.persons} × {row.days} × ₹{row.ratePerPersonPerDay}
                                          </span>
                                          <span className="font-extrabold text-slate-900">
                                            = ₹{rowAmt.toLocaleString('en-IN')}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                <input
                                  type="text"
                                  placeholder="Includes (e.g. Room Stay + Breakfast, Lunch & Dinner)"
                                  value={bookingPackageDetails}
                                  onChange={(e) => setBookingPackageDetails(e.target.value)}
                                  className="w-full h-9 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary outline-none text-xs"
                                />

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  {selectedPlan === 'Stay + Food Package' ? (
                                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={applyPackageAsRoomRate}
                                        onChange={(e) => setApplyPackageAsRoomRate(e.target.checked)}
                                        className="rounded border-slate-300 text-primary focus:ring-primary"
                                      />
                                      Use package total as room rate (no double charge)
                                    </label>
                                  ) : (
                                    <span className="text-[11px] text-slate-600 font-medium">
                                      Added automatically to guest Folio
                                    </span>
                                  )}
                                  <span className="font-mono text-sm font-black text-primary">
                                    Package Total: ₹
                                    {bookingPackageRows
                                      .reduce(
                                        (s, r) =>
                                          s +
                                          Math.max(1, Number(r.persons) || 0) *
                                            Math.max(1, Number(r.days) || 0) *
                                            Math.max(0, Number(r.ratePerPersonPerDay) || 0),
                                        0
                                      )
                                      .toLocaleString('en-IN')}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                              <MapPin size={14} /> Guest Address
                            </label>
                            <input 
                              type="text" 
                              placeholder="Enter full address"
                              value={guestAddress}
                              onChange={(e) => setGuestAddress(e.target.value)}
                              className="w-full h-12 px-4 rounded-xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                                <Phone size={14} /> Phone / WhatsApp Number
                              </label>
                              <div className="relative">
                                <input 
                                  type="tel" 
                                  placeholder="e.g. 9876543210"
                                  value={guestPhone}
                                  onChange={(e) => setGuestPhone(e.target.value)}
                                  className="w-full h-12 px-4 pr-10 rounded-xl bg-white border border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm font-medium"
                                />
                                {phoneLookupLoading && (
                                  <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                                )}
                              </div>
                            </div>
                            <div className="space-y-2">
                              <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                                <Mail size={14} /> Email Address
                              </label>
                              <input 
                                type="email" 
                                placeholder="guest@example.com"
                                value={guestEmail}
                                onChange={(e) => setGuestEmail(e.target.value)}
                                className="w-full h-12 px-4 rounded-xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                              />
                            </div>
                          </div>

                          {phoneLookupResult?.found && phoneLookupResult.guest && (
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3 text-left">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2">
                                    <History size={15} className="text-emerald-700" />
                                    <p className="text-sm font-bold text-emerald-950">
                                      Returning Guest: {phoneLookupResult.guest.guest_name}
                                    </p>
                                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
                                      {phoneLookupResult.guest.total_stays} {phoneLookupResult.guest.total_stays === 1 ? 'Stay' : 'Stays'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-emerald-900/80">
                                    Last Stayed:{' '}
                                    <span className="font-bold">
                                      {formatShortDateDMY(phoneLookupResult.guest.last_check_in)} to {formatShortDateDMY(phoneLookupResult.guest.last_check_out)}
                                    </span>{' '}
                                    ({phoneLookupResult.guest.last_nights} {phoneLookupResult.guest.last_nights === 1 ? 'night' : 'nights'})
                                    {formatLastStayedAgo(phoneLookupResult.guest.last_check_in) && (
                                      <span className="font-semibold text-emerald-700"> · {formatLastStayedAgo(phoneLookupResult.guest.last_check_in)}</span>
                                    )}
                                  </p>
                                  <p className="text-xs text-emerald-900/80">
                                    Last Room Type: <span className="font-semibold">{phoneLookupResult.guest.last_room_type || 'Room'}</span> · Last Rate:{' '}
                                    <span className="font-bold">Rs. {phoneLookupResult.guest.last_room_rate}/night</span>
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {guestName.trim().toLowerCase() !== String(phoneLookupResult.guest.guest_name || '').trim().toLowerCase() && (
                                    <button
                                      type="button"
                                      onClick={() => applySavedGuestToBookingForm(phoneLookupResult.guest, true)}
                                      className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100 transition-colors"
                                    >
                                      Use Saved Details
                                    </button>
                                  )}
                                  {Number(phoneLookupResult.guest.last_room_rate) > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => applyLastRateToSelectedRooms(Number(phoneLookupResult.guest.last_room_rate))}
                                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800 transition-colors"
                                    >
                                      Apply Last Rate (Rs. {phoneLookupResult.guest.last_room_rate})
                                    </button>
                                  )}
                                  {phoneLookupResult.stays?.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => setShowPastStays((prev) => !prev)}
                                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-emerald-800 hover:bg-emerald-200/50 transition-colors"
                                    >
                                      {showPastStays ? 'Hide History' : `View ${phoneLookupResult.stays.length} Stays`}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {showPastStays && phoneLookupResult.stays?.length > 0 && (
                                <div className="pt-2 border-t border-emerald-200/80 space-y-1.5 max-h-48 overflow-y-auto">
                                  {phoneLookupResult.stays.map((st: any) => (
                                    <div key={st.booking_id} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white/80 rounded-lg px-3 py-2 border border-emerald-100">
                                      <div>
                                        <span className="font-bold text-slate-900">{st.guest_name}</span>
                                        <span className="text-slate-500 ml-2">{formatShortDateDMY(st.check_in)} → {formatShortDateDMY(st.check_out)}</span>
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span className="text-slate-600">{st.room_type}</span>
                                        <span className="font-bold text-emerald-800">Rs. {st.room_rate}/n</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                            <User size={14} /> Guest Name
                          </label>
                          <input 
                            type="text" 
                            placeholder="Enter guest full name"
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                            className="w-full h-14 px-6 rounded-2xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                          />

                          {selectedRoomIds.length > 0 ? (() => {
                            const totals = getBatchGuestTotals(selectedRoomIds);
                            return (
                              <div className="rounded-xl bg-blue-50/70 border border-blue-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-blue-950">
                                  <Users size={15} className="text-primary" />
                                  <span className="text-xs font-bold">
                                    Total Guests: {totals.adults} {totals.adults === 1 ? 'Adult' : 'Adults'}{totals.children > 0 ? `, ${totals.children} ${totals.children === 1 ? 'Child' : 'Children'}` : ''}
                                  </span>
                                </div>
                                <span className="text-[11px] font-medium text-blue-800/80">
                                  Across {selectedRoomIds.length} {selectedRoomIds.length === 1 ? 'room' : 'rooms'} — edit per room above
                                </span>
                              </div>
                            );
                          })() : (
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                                  <Users size={14} /> Adults
                                </label>
                                <input 
                                  type="number" 
                                  min="1"
                                  value={adults}
                                  onChange={(e) => setAdults(parseInt(e.target.value) || 1)}
                                  className="w-full h-12 px-4 rounded-xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                                />
                              </div>
                              <div className="space-y-2">
                                <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                                  <Users size={14} /> Children
                                </label>
                                <input 
                                  type="number" 
                                  min="0"
                                  value={children}
                                  onChange={(e) => setChildren(parseInt(e.target.value) || 0)}
                                  className="w-full h-12 px-4 rounded-xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                                />
                              </div>
                            </div>
                          )}

                          <div className="space-y-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-black/40 flex items-center gap-2">
                              <CreditCard size={14} /> Advance Payment (Rs.)
                            </label>
                            <input 
                              type="number" 
                              min="0"
                              value={advancePayment}
                              onChange={(e) => setAdvancePayment(e.target.value)}
                              className="w-full h-12 px-4 rounded-xl bg-white border-primary-light focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                            />
                          </div>

                          <label className="flex items-center gap-3 p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={sendBillOnWhatsApp}
                              onChange={(e) => setSendBillOnWhatsApp(e.target.checked)}
                              className="w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                            />
                            <MessageSquare size={16} className="text-emerald-700 shrink-0" />
                            <div className="text-left">
                              <p className="text-xs font-bold text-emerald-950">Auto-send booking bill on WhatsApp</p>
                              <p className="text-[11px] text-emerald-800/80">
                                Automatically sends confirmation & bill (room type only) when reservation is saved
                              </p>
                            </div>
                          </label>

                          <button 
                            onClick={() => setShowReview(true)}
                            disabled={!guestName || selectedRoomIds.length === 0 || loading}
                            className="w-full h-14 bg-black text-white rounded-2xl font-semibold hover:bg-black/80 transition-all disabled:opacity-50"
                          >
                            Review Booking Summary
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="py-12 text-center">
                        <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-6 text-rose-600">
                          <Calendar size={40} />
                        </div>
                        <p className="text-rose-900 font-medium text-lg">
                          This room is already booked for the selected dates.
                        </p>
                        <p className="text-rose-700/60 mt-2">
                          Please try different dates or another room number.
                        </p>
                      </div>
                    )}
                  </motion.div>
                ) : (bookingSuccess && lastBookingDetails) ? (
                  <motion.div
                    key="success"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-primary rounded-xl p-8 md:p-10 text-white text-center print:p-0 print:shadow-none print:text-black print:bg-white"
                  >
                    <div className="w-24 h-24 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-8 print:hidden">
                      <CheckCircle2 size={48} />
                    </div>
                    <h3 className="text-4xl font-bold mb-4 print:text-2xl print:mb-2">Confirmed Successfully!</h3>
                    <p className="text-white/90 text-xl mb-8 opacity-90 print:text-black print:text-base print:mb-6">
                      Your reservation has been successfully processed and stored in our records.
                    </p>
                    
                    <div className="bg-white/10 rounded-2xl p-8 text-left space-y-6 border border-white/10 print:bg-gray-50 print:border-gray-200 print:text-black">
                      <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Guest Name</p>
                          <p className="font-semibold text-lg">{lastBookingDetails.guestName}</p>
                          <p className="text-xs opacity-60">{lastBookingDetails.guestEmail} • {lastBookingDetails.guestPhone}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Check-in</p>
                          <p className="font-semibold">{lastBookingDetails.checkIn} • 10:30 AM</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Check-out</p>
                          <p className="font-semibold">{lastBookingDetails.checkOut} • {formatTime12Hour(lastBookingDetails.departureTime, '09:30 AM')}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Total Days</p>
                          <p className="font-semibold">{calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Selected Plan</p>
                          <p className="font-semibold">{lastBookingDetails.selectedPlan}</p>
                        </div>
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Guests</p>
                          <p className="font-semibold">{lastBookingDetails.adults} Adults, {lastBookingDetails.children} Children</p>
                        </div>
                      </div>

                      <div className="pt-6 border-t border-white/10 space-y-4 print:border-gray-200">
                        <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Reserved Rooms</p>
                        <div className="grid gap-3">
                          {lastBookedRooms.map((room, idx) => {
                            const rg = lastBookingDetails.bookedGuests?.[room.id];
                            return (
                              <div key={room.id} className="flex items-center justify-between bg-white/5 p-3 rounded-xl border border-white/5 print:bg-white print:border-gray-100">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center font-bold text-xs print:bg-gray-100">
                                    {idx + 1}
                                  </div>
                                  <div>
                                    <p className="text-sm font-bold">{room.type}</p>
                                    <p className="text-[10px] opacity-60">
                                      Rs. {lastBookingDetails.bookedPrices[room.id] ?? room.price} / day
                                      {rg ? ` • ${rg.adults}A${rg.children > 0 ? ` ${rg.children}C` : ''}` : ''}
                                    </p>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-bold">Rs. {(lastBookingDetails.bookedPrices[room.id] ?? room.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)}</p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      
                      <div className="pt-6 border-t border-white/10 flex justify-between items-end print:border-gray-200">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">Total Amount</p>
                          <p className="text-3xl font-bold">
                            Rs. {lastBookedRooms.reduce((acc, curr) => acc + ((lastBookingDetails.bookedPrices[curr.id] ?? curr.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)), 0)}
                          </p>
                          {(lastBookingDetails.advancePayment || 0) > 0 && (
                            <div className="mt-2 space-y-1">
                              <p className="text-[10px] text-emerald-300 font-bold">Advance Paid: Rs. {lastBookingDetails.advancePayment}</p>
                              <p className="text-[10px] opacity-60">Balance: Rs. {
                                lastBookedRooms.reduce((acc, curr) => acc + ((lastBookingDetails.bookedPrices[curr.id] ?? curr.price) * calculateNights(lastBookingDetails.checkIn, lastBookingDetails.checkOut)), 0) - (lastBookingDetails.advancePayment || 0)
                              }</p>
                            </div>
                          )}
                        </div>
                        <div className="text-right opacity-60 text-[10px]">
                          <p>Booking ID: #{lastBookingDetails.bookingId}</p>
                          <p>Date: {formatDateDDMMYYYY(new Date())}</p>
                        </div>
                      </div>
                    </div>

                    {lastBookingDetails.whatsappStatus && (
                      <div className={`mt-6 rounded-2xl p-4 border text-left print:hidden ${
                        lastBookingDetails.whatsappStatus.sent
                          ? 'bg-emerald-500/20 border-emerald-300/40 text-white'
                          : 'bg-amber-500/20 border-amber-300/40 text-white'
                      }`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-2.5">
                            <MessageSquare size={18} className="shrink-0 mt-0.5" />
                            <div>
                              <p className="text-sm font-bold">
                                {lastBookingDetails.whatsappStatus.sent
                                  ? `Bill sent automatically to WhatsApp (+${lastBookingDetails.whatsappStatus.to})`
                                  : lastBookingDetails.whatsappStatus.to
                                    ? 'WhatsApp Bill Ready to Send'
                                    : 'No WhatsApp number provided'}
                              </p>
                              {lastBookingDetails.whatsappStatus.error && (
                                <p className="text-xs text-white/85 mt-0.5">{lastBookingDetails.whatsappStatus.error}</p>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {lastBookingDetails.whatsappStatus.whatsapp_link && (
                              <a
                                href={lastBookingDetails.whatsappStatus.whatsapp_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
                              >
                                <ExternalLink size={14} />
                                Open in WhatsApp
                              </a>
                            )}
                            {lastBookingDetails.guestPhone && (
                              <button
                                type="button"
                                disabled={waResending}
                                onClick={() => handleResendBookingBillWhatsApp(lastBookingDetails.bookingId, lastBookingDetails.guestPhone)}
                                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                              >
                                <RefreshCw size={14} className={waResending ? 'animate-spin' : ''} />
                                {waResending ? 'Sending...' : 'Resend API'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-8 print:hidden">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:col-span-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const slip = getSlipDataForLastBooking();
                            if (!slip) return;
                            await shareBookingSlipOnWhatsApp(slip);
                          }}
                          className="h-12 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
                        >
                          <MessageSquare size={16} />
                          WhatsApp Slip + Policies
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const slip = getSlipDataForLastBooking();
                            if (!slip) return;
                            await downloadBookingSlipPng(slip);
                          }}
                          className="h-12 bg-white/15 hover:bg-white/25 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                        >
                          <Download size={15} />
                          Slip Photo (PNG)
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!lastBookingDetails) return;
                            const matched = allBookings.filter((b) => b.booking_id === lastBookingDetails.bookingId);
                            if (matched.length > 0) {
                              await downloadBookingConfirmationForBooking(
                                matched[0],
                                matched,
                                folioLedger[lastBookingDetails.bookingId]
                              );
                            } else {
                              await generatePDFReceipt();
                            }
                          }}
                          className="h-12 bg-white/15 hover:bg-white/25 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                        >
                          <FileText size={15} />
                          Print Confirmation PDF
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await downloadHotelPoliciesPdf(hotelSettings.hotel_name, hotelSettings.contact_info);
                          }}
                          className="h-12 bg-white/15 hover:bg-white/25 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                        >
                          <ShieldCheck size={15} />
                          Policies PDF (A4)
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button 
                          onClick={() => setBookingSuccess(false)}
                          className="h-14 bg-white text-primary rounded-2xl font-bold hover:bg-primary-light transition-colors"
                        >
                          New Booking
                        </button>
                        <button 
                          onClick={generateAdvanceReceiptPDF}
                          className="h-14 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
                        >
                          <CreditCard size={20} />
                          Advance Receipt
                        </button>
                      </div>
                      {lastBookingDetails.packageBill && (
                        <button
                          type="button"
                          onClick={() => {
                            if (lastBookingDetails.packageBill) {
                              generatePackageBillPDF({
                                bill: lastBookingDetails.packageBill,
                                hotelSettings,
                                formatDate: formatDateDDMMYYYY,
                                getBase64Image: getBase64ImageFromURL,
                              });
                            }
                          }}
                          className="h-14 sm:col-span-2 bg-amber-500 text-slate-950 rounded-2xl font-extrabold hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
                        >
                          <Download size={18} />
                          Download Package Bill PDF ({lastBookingDetails.packageBill.billNo})
                        </button>
                      )}
                      <div className="grid grid-cols-4 gap-2">
                        <button 
                          onClick={() => window.print()}
                          className="h-14 bg-primary-hover text-white rounded-2xl font-bold hover:bg-primary-hover/90 transition-colors flex items-center justify-center gap-2"
                          title="Print Receipt"
                        >
                          <Printer size={20} />
                        </button>
                        <button 
                          onClick={generatePDFReceipt}
                          className="h-14 bg-primary-hover text-white rounded-2xl font-bold hover:bg-primary-hover/90 transition-colors flex items-center justify-center gap-2"
                          title="Download PDF"
                        >
                          <FileText size={20} />
                        </button>
                        <button 
                          onClick={downloadReceipt}
                          className="h-14 bg-primary-hover text-white rounded-2xl font-bold hover:bg-primary-hover/90 transition-colors flex items-center justify-center gap-2"
                          title="Download TXT"
                        >
                          <Download size={20} />
                        </button>
                        <button 
                          onClick={shareReceipt}
                          className="h-14 bg-primary-hover text-white rounded-2xl font-bold hover:bg-primary-hover/90 transition-colors flex items-center justify-center gap-2"
                          title="Share Receipt"
                        >
                          <Share2 size={20} />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden h-full flex flex-col">
                    <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between gap-4">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">Property Room Directory</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Select a room and stay dates on the left to verify real-time availability
                        </p>
                      </div>
                      <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                        {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
                      </span>
                    </div>
                    <div className="p-5 grid sm:grid-cols-2 gap-3 overflow-y-auto max-h-[600px] pms-scroll">
                      {rooms
                        .slice()
                        .sort((a, b) => String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }))
                        .map((room) => (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => setRoomNumber(String(room.room_number))}
                            className={`text-left p-3 rounded-lg border transition-all flex items-center gap-3.5 ${
                              roomNumber === String(room.room_number)
                                ? 'border-primary bg-primary-light/60'
                                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                            }`}
                          >
                            <RoomImage
                              roomType={room.type}
                              customUrl={room.image_url}
                              alt={`Room ${room.room_number}`}
                              className="w-16 h-12 rounded-md shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                  Room {room.room_number}
                                </span>
                                <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                                  ₹{Number(room.price || 0).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 truncate mt-0.5">{room.type}</p>
                              <p className="text-[11px] text-slate-400 truncate">{room.plan || 'Only Room'}</p>
                            </div>
                          </button>
                        ))}
                      {rooms.length === 0 && (
                        <div className="sm:col-span-2 py-12 text-center text-slate-500 text-sm">
                          No rooms configured yet. Add rooms in Room Inventory.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        ) : activeView === 'bookings' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Booking Records</h2>
                <p className="text-black/40 mt-1">Manage and track all guest reservations.</p>
              </div>
              
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-black/5 shadow-sm">
                  <div className="px-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">From</p>
                    <input 
                      type="date" 
                      value={filterStartDate}
                      onChange={(e) => setFilterStartDate(e.target.value)}
                      className="text-xs bg-transparent border-none focus:ring-0 p-0"
                    />
                  </div>
                  <div className="w-px h-8 bg-black/5" />
                  <div className="px-3">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">To</p>
                    <input 
                      type="date" 
                      value={filterEndDate}
                      onChange={(e) => setFilterEndDate(e.target.value)}
                      className="text-xs bg-transparent border-none focus:ring-0 p-0"
                    />
                  </div>
                </div>

                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-black/30" size={18} />
                  <input 
                    type="text" 
                    placeholder="Search guest or room..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-12 pl-12 pr-6 rounded-xl bg-white border border-black/5 focus:border-primary focus:ring-0 transition-all outline-none w-64 shadow-sm"
                  />
                </div>
                
                <div className="flex bg-white p-1 rounded-xl border border-black/5 shadow-sm">
                  {(['all', 'upcoming', 'past'] as const).map((type) => (
                    <button
                      key={type}
                      onClick={() => setFilterType(type)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all capitalize ${filterType === type ? 'bg-primary text-white shadow-sm' : 'text-black/40 hover:text-black'}`}
                    >
                      {type}
                    </button>
                  ))}
                </div>

                <div className="flex bg-white p-1 rounded-xl border border-black/5 shadow-sm">
                  {(['all', 'confirmed', 'cancelled'] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => setFilterStatus(status)}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all capitalize ${filterStatus === status ? 'bg-primary text-white shadow-sm' : 'text-black/40 hover:text-black'}`}
                    >
                      {status}
                    </button>
                  ))}
                </div>

                <div className="flex items-center bg-white rounded-xl border border-black/5 shadow-sm overflow-hidden h-12">
                  <div className="px-3 border-r border-black/5">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Bill Date</p>
                    <input 
                      type="date" 
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="text-xs bg-transparent border-none focus:ring-0 p-0"
                    />
                  </div>
                  <div className="px-3 bg-primary/5">
                    <p className="text-[10px] font-bold text-primary uppercase tracking-widest">Active Date</p>
                    <p className="text-[10px] font-bold text-primary">{formatDateDDMMYYYY(billDate)}</p>
                  </div>
                </div>

                <button 
                  onClick={resetFilters}
                  className="h-12 px-4 rounded-xl bg-white border border-black/5 text-black/40 hover:text-rose-600 hover:border-rose-100 transition-all text-sm font-medium flex items-center gap-2 shadow-sm"
                >
                  <XCircle size={16} />
                  Reset
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-black/[0.02] border-b border-black/5">
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Guest</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Room</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Check-in</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Check-out</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Plan</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Status</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-widest text-black/40">Payment Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5">
                    {allBookings
                      .filter(b => {
                        const matchesSearch = b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                            b.room_number.includes(searchQuery);
                        
                        const bookingDate = new Date(b.check_in);
                        const isUpcoming = bookingDate >= new Date();
                        
                        let matchesType = true;
                        if (filterType === 'upcoming') matchesType = isUpcoming;
                        if (filterType === 'past') matchesType = !isUpcoming;

                        let matchesStatus = true;
                        if (filterStatus !== 'all') matchesStatus = b.status === filterStatus;

                        let matchesDateRange = true;
                        if (filterStartDate) matchesDateRange = matchesDateRange && bookingDate >= new Date(filterStartDate);
                        if (filterEndDate) matchesDateRange = matchesDateRange && bookingDate <= new Date(filterEndDate);

                        return matchesSearch && matchesType && matchesStatus && matchesDateRange;
                      })
                      .map((booking) => {
                        const isUpcoming = new Date(booking.check_in) >= new Date();
                        const nights = calculateNights(booking.check_in, booking.check_out);
                        return (
                          <motion.tr 
                            layout
                            key={booking.id} 
                            className={`hover:bg-black/[0.01] transition-colors group ${booking.status === 'cancelled' ? 'opacity-50 grayscale' : ''}`}
                          >
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${booking.status === 'cancelled' ? 'bg-black/10 text-black/40' : 'bg-primary-light text-primary-text'}`}>
                                  {booking.guest_name.charAt(0)}
                                </div>
                                <div>
                                  <p className="font-semibold text-sm">{booking.guest_name}</p>
                                  <div className="flex flex-col gap-0.5 text-[10px] text-black/40">
                                    <span className="flex items-center gap-1"><Phone size={10} /> {booking.guest_phone}</span>
                                    <div className="flex items-center gap-2">
                                      <span>ID: #LS-{booking.id + 10000}</span>
                                      <span>•</span>
                                      <span className="flex items-center gap-0.5"><Users size={10} /> {booking.adults}A, {booking.children}C</span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex flex-col gap-1">
                                <span className="font-bold text-sm">#{booking.room_number}</span>
                                <span className="text-[10px] text-black/40 uppercase tracking-widest font-bold">{booking.room_type}</span>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <p className="text-sm text-black/60">{booking.check_in}</p>
                              <p className="text-[10px] text-black/30">{booking.check_in_time || '10:30 AM'}</p>
                            </td>
                            <td className="px-8 py-6">
                              <p className="text-sm text-black/60">{booking.check_out}</p>
                              <p className="text-[10px] text-black/30">{booking.check_out_time || '09:30 AM'}</p>
                            </td>
                            <td className="px-8 py-6">
                              <span className="text-xs font-medium px-2 py-1 bg-black/5 rounded text-black/60">
                                {booking.plan || 'Only Room'}
                              </span>
                            </td>
                            <td className="px-8 py-6">
                              <div className="flex flex-col gap-2">
                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                                  booking.status === 'cancelled' 
                                    ? 'bg-rose-100 text-rose-700' 
                                    : isUpcoming 
                                      ? 'bg-indigo-100 text-indigo-700' 
                                      : 'bg-emerald-100 text-emerald-700'
                                }`}>
                                  {booking.status === 'cancelled' ? <XCircle size={12} /> : isUpcoming ? <CalendarDays size={12} /> : <CheckCircle2 size={12} />}
                                  {booking.status === 'cancelled' ? 'Cancelled' : isUpcoming ? 'Upcoming' : 'Confirmed'}
                                </span>
                                
                                {booking.status === 'confirmed' && (
                                  <div className="flex flex-col gap-1">
                                    <button 
                                      onClick={() => handleCancelBooking(booking.id)}
                                      className="text-[10px] text-rose-600 font-bold hover:underline text-left px-3 flex items-center gap-1"
                                    >
                                      <X size={10} /> Cancel This Room
                                    </button>
                                    <button 
                                      onClick={() => handleCancelGroupBooking(booking.booking_id)}
                                      className="text-[10px] text-rose-800 font-bold hover:underline text-left px-3 flex items-center gap-1"
                                      disabled={!booking.booking_id}
                                      title={!booking.booking_id ? "Group cancellation not available for old bookings" : ""}
                                    >
                                      <Trash2 size={10} /> Cancel Entire Group
                                    </button>
                                    <button 
                                      onClick={() => handleEditBooking(booking)}
                                      className="text-[10px] text-primary font-bold hover:underline text-left px-3 flex items-center gap-1"
                                    >
                                      <Settings size={10} /> Change Details
                                    </button>
                                    <button 
                                      onClick={() => {
                                        downloadBookingConfirmationForBooking(booking);
                                      }}
                                      className="text-[10px] text-indigo-600 font-bold hover:underline text-left px-3 flex items-center gap-1"
                                    >
                                      <Printer size={10} /> Print Confirmation
                                    </button>
                                      <button 
                                        onClick={() => setFolioBookingKey(booking.booking_id || String(booking.id))}
                                        className="text-[11px] text-primary font-semibold hover:underline text-left px-3 flex items-center gap-1"
                                      >
                                        <Wallet size={11} /> Folio & Payments
                                      </button>
                                        <button 
                                          onClick={() => {
                                            downloadReceiptForBooking(booking, true, undefined, false, true, billDate);
                                            alert("Normal Bill generated and saved to Guest Bills under Billing Desk.");
                                          }}
                                          className="text-[10px] text-emerald-600 font-bold hover:underline text-left px-3 flex items-center gap-1"
                                        >
                                          <FileText size={10} /> Generate Bill
                                        </button>
                                        {booking.booking_id && booking.guest_phone && (
                                          <button
                                            onClick={() => handleResendBookingBillWhatsApp(booking.booking_id, booking.guest_phone)}
                                            disabled={waResending}
                                            className="text-[10px] text-green-700 font-bold hover:underline text-left px-3 flex items-center gap-1 disabled:opacity-50"
                                          >
                                            <MessageSquare size={10} /> WhatsApp Bill
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const fKey = booking.booking_id || String(booking.id);
                                            const grp = booking.booking_id
                                              ? allBookings.filter((b) => b.booking_id === booking.booking_id && b.status === 'confirmed')
                                              : [booking];
                                            await shareBookingSlipOnWhatsApp(
                                              getSlipDataForBookingGroup(grp.length ? grp : [booking], folioLedger[fKey])
                                            );
                                          }}
                                          className="text-[10px] text-emerald-700 font-bold hover:underline text-left px-3 flex items-center gap-1"
                                        >
                                          <Share2 size={10} /> WA Slip (Photo)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => sendReviewRequestWhatsApp(booking)}
                                          disabled={!booking.guest_phone}
                                          className="text-[10px] text-amber-700 font-bold hover:underline text-left px-3 flex items-center gap-1 disabled:opacity-50"
                                        >
                                          <Star size={10} className="fill-amber-400 text-amber-500" /> Ask Review
                                        </button>
                                      </div>
                                    )}
                                  </div>
                              </td>
                              <td className="px-8 py-6">
                                {(() => {
                                  const fKey = booking.booking_id || String(booking.id);
                                  const groupRows = booking.booking_id
                                    ? allBookings.filter((b) => b.booking_id === booking.booking_id && b.status === 'confirmed')
                                    : [booking];
                                  const activeGroup = groupRows.length > 0 ? groupRows : [booking];
                                  const isGroup = activeGroup.length > 1;
                                  const folio = folioLedger[fKey];
                                  const extrasTotal = (folio?.charges || []).reduce((s, c) => s + c.qty * c.unit_price, 0);
                                  const ledgerPaid = (folio?.payments || []).reduce((s, p) => s + p.amount, 0);
                                  const roomTotal = activeGroup.reduce(
                                    (s, r) => s + (Number(r.room_price) || 0) * calculateNights(r.check_in, r.check_out),
                                    0
                                  );
                                  const gross = roomTotal + extrasTotal;
                                  const groupAdvance = getGroupAdvancePayment(activeGroup);
                                  const paid = groupAdvance + ledgerPaid;
                                  const due = Math.max(0, gross - paid);
                                  return (
                                    <div className="flex flex-col gap-1 font-mono tabular-nums">
                                      {isGroup && (
                                        <span className="text-[10px] font-sans font-semibold text-indigo-700">
                                          Group ({activeGroup.length} rooms) · This room: {formatINR(booking.room_price * nights, 0)}
                                        </span>
                                      )}
                                      <p className="font-semibold text-sm text-slate-900">
                                        {isGroup ? 'Group Total' : 'Total'}: {formatINR(gross, 0)}
                                      </p>
                                      <p className="text-[11px] text-emerald-700 font-medium">Paid: {formatINR(paid, 0)}</p>
                                      <p className="text-[11px] text-rose-600 font-medium">Due: {formatINR(due, 0)}</p>
                                      <p className="text-[10px] text-slate-500 font-sans">
                                        {nights} {nights === 1 ? 'night' : 'nights'}{extrasTotal > 0 ? ` · +Extras` : ''}
                                      </p>
                                    </div>
                                  );
                                })()}
                              </td>
                          </motion.tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-black/5">
                {allBookings
                  .filter(b => {
                    const matchesSearch = b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                        b.room_number.includes(searchQuery);
                    
                    const bookingDate = new Date(b.check_in);
                    const isUpcoming = bookingDate >= new Date();
                    
                    let matchesType = true;
                    if (filterType === 'upcoming') matchesType = isUpcoming;
                    if (filterType === 'past') matchesType = !isUpcoming;

                    let matchesStatus = true;
                    if (filterStatus !== 'all') matchesStatus = b.status === filterStatus;

                    let matchesDateRange = true;
                    if (filterStartDate) matchesDateRange = matchesDateRange && bookingDate >= new Date(filterStartDate);
                    if (filterEndDate) matchesDateRange = matchesDateRange && bookingDate <= new Date(filterEndDate);

                    return matchesSearch && matchesType && matchesStatus && matchesDateRange;
                  })
                  .map((booking) => {
                    const isUpcoming = new Date(booking.check_in) >= new Date();
                    const nights = calculateNights(booking.check_in, booking.check_out);
                    return (
                      <div key={booking.id} className={`p-6 space-y-4 ${booking.status === 'cancelled' ? 'opacity-50 grayscale' : ''}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs ${booking.status === 'cancelled' ? 'bg-black/10 text-black/40' : 'bg-primary-light text-primary-text'}`}>
                              {booking.guest_name.charAt(0)}
                            </div>
                            <div>
                              <p className="font-bold text-sm">{booking.guest_name}</p>
                              <p className="text-[10px] text-black/40">ID: #LS-{booking.id + 10000}</p>
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            booking.status === 'cancelled' 
                              ? 'bg-rose-100 text-rose-700' 
                              : isUpcoming 
                                ? 'bg-indigo-100 text-indigo-700' 
                                : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            {booking.status === 'cancelled' ? 'Cancelled' : isUpcoming ? 'Upcoming' : 'Confirmed'}
                          </span>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4 py-4 border-y border-black/5">
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-black/30 mb-1">Type</p>
                            <p className="text-sm font-bold">{booking.room_type}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-black/30 mb-1">Total</p>
                            <p className="text-sm font-bold text-primary">Rs. {booking.room_price * nights}</p>
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-black/30 mb-1">Check-in</p>
                            <p className="text-sm">{booking.check_in}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] font-bold uppercase tracking-widest text-black/30 mb-1">Check-out</p>
                            <p className="text-sm">{booking.check_out}</p>
                          </div>
                        </div>
                        
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-black/40">
                          <span className="flex items-center gap-1"><Users size={12} /> {booking.adults}A, {booking.children}C</span>
                          <span>{nights} days • {booking.plan || 'Only Room'}</span>
                        </div>
                        
                        {booking.status === 'confirmed' && (
                          <div className="flex flex-wrap gap-2 pt-2">
                            <button 
                              onClick={() => handleCancelBooking(booking.id)}
                              className="px-3 py-2 bg-rose-50 text-rose-600 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-rose-100 transition-all"
                            >
                              Cancel Room
                            </button>
                            <button 
                              onClick={() => handleCancelGroupBooking(booking.booking_id)}
                              className="px-3 py-2 bg-rose-100 text-rose-800 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-rose-200 transition-all"
                              disabled={!booking.booking_id}
                            >
                              Cancel Group
                            </button>
                            <button 
                              onClick={() => handleEditBooking(booking)}
                              className="px-3 py-2 bg-primary-light text-primary-text rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-primary-light/80 transition-all"
                            >
                              Edit Details
                            </button>
                            <button 
                              onClick={() => downloadBookingConfirmationForBooking(booking)}
                              className="px-3 py-2 bg-indigo-50 text-indigo-600 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-indigo-100 transition-all"
                            >
                              Confirmation
                            </button>
                            <button 
                              onClick={() => setFolioBookingKey(booking.booking_id || String(booking.id))}
                              className="px-3 py-2 bg-primary text-white rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-primary-hover transition-all"
                            >
                              Folio & Pay
                            </button>
                            <button 
                              onClick={() => {
                                downloadReceiptForBooking(booking, true, undefined, false, true, billDate);
                                alert("Normal Bill generated and saved to Guest Bills under Billing Desk.");
                              }}
                              className="px-3 py-2 bg-emerald-50 text-emerald-600 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-100 transition-all"
                            >
                              Generate Bill
                            </button>
                            {booking.booking_id && booking.guest_phone && (
                              <button
                                onClick={() => handleResendBookingBillWhatsApp(booking.booking_id, booking.guest_phone)}
                                disabled={waResending}
                                className="px-3 py-2 bg-green-50 text-green-700 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-green-100 transition-all disabled:opacity-50 flex items-center gap-1"
                              >
                                <MessageSquare size={11} /> WhatsApp Bill
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={async () => {
                                const fKey = booking.booking_id || String(booking.id);
                                const grp = booking.booking_id
                                  ? allBookings.filter((b) => b.booking_id === booking.booking_id && b.status === 'confirmed')
                                  : [booking];
                                await shareBookingSlipOnWhatsApp(
                                  getSlipDataForBookingGroup(grp.length ? grp : [booking], folioLedger[fKey])
                                );
                              }}
                              className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-emerald-700 transition-all flex items-center gap-1"
                            >
                              <Share2 size={11} /> WA Slip
                            </button>
                            <button
                              type="button"
                              onClick={() => sendReviewRequestWhatsApp(booking)}
                              disabled={!booking.guest_phone}
                              className="px-3 py-2 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold uppercase tracking-wider hover:bg-amber-100 transition-all flex items-center gap-1 disabled:opacity-50"
                            >
                              <Star size={11} className="fill-amber-400 text-amber-500" /> Review
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
              {allBookings.length === 0 && (
                <div className="py-20 text-center">
                  <div className="w-16 h-16 bg-black/5 rounded-full flex items-center justify-center mx-auto mb-4 text-black/20">
                    <List size={32} />
                  </div>
                  <p className="text-black/40 font-medium">No booking records found.</p>
                </div>
              )}
              {waResendFeedback && (
                <div className={`mx-6 mb-6 p-4 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
                  waResendFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  <div className="flex items-center gap-2 font-medium">
                    <MessageSquare size={15} className="shrink-0" />
                    <span>{waResendFeedback.text}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {waResendFeedback.whatsappLink && (
                      <a
                        href={waResendFeedback.whatsappLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold hover:bg-emerald-700 transition-colors flex items-center gap-1"
                      >
                        <ExternalLink size={12} /> Open WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setWaResendFeedback(null)}
                      className="p-1 rounded-lg hover:bg-black/5"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        ) : activeView === 'profiles' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Guest Profiles</h2>
                <p className="text-black/40 mt-1">Manage guest history and loyalty.</p>
              </div>
              {(() => {
                const filteredForCsv = guests.filter(g => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  const qDigits = normalizePhoneDigitsLocal(q);
                  const phoneMatch = qDigits.length >= 3 && normalizePhoneDigitsLocal(g.guest_phone).includes(qDigits);
                  return g.guest_name.toLowerCase().includes(q) || String(g.guest_phone || '').toLowerCase().includes(q) || phoneMatch;
                });

                const handleExportGuestCsv = () => {
                  if (filteredForCsv.length === 0) return;

                  const escapeCsvCell = (raw: string, isPhone = false): string => {
                    let val = String(raw ?? '').replace(/\r?\n/g, ' ').trim();
                    if (!isPhone && /^[=+\-@\t\r]/.test(val)) {
                      val = `'${val}`;
                    } else if (isPhone && val && !/^[+\d\s()-]+$/.test(val) && /^[=+\-@\t\r]/.test(val)) {
                      val = `'${val}`;
                    }
                    return `"${val.replace(/"/g, '""')}"`;
                  };

                  const sorted = [...filteredForCsv].sort((a, b) =>
                    String(a.guest_name || '').localeCompare(String(b.guest_name || ''), undefined, { sensitivity: 'base' })
                  );

                  const rows = [
                    ['Name', 'Mobile Number'].map((h) => `"${h}"`).join(','),
                    ...sorted.map((g) => [
                      escapeCsvCell(g.guest_name || ''),
                      escapeCsvCell(g.guest_phone || '', true),
                    ].join(',')),
                  ];

                  // UTF-8 BOM ensures Excel & Google Sheets display Unicode/Bengali names cleanly
                  const csvContent = `\uFEFF${rows.join('\r\n')}`;
                  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const todayIso = getLocalDateString();
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `Guest_Directory_Name_Mobile_${todayIso}.csv`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                };

                return (
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowMarketingModal(true)}
                      className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                      title="Send WhatsApp Marketing Campaign or Review Request"
                    >
                      <MessageSquare size={16} />
                      <span>WhatsApp Marketing</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWizardStep(1);
                        setShowCheckInWizard(true);
                      }}
                      className="h-11 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
                      title="Launch Front Desk Check-in & Checkout Wizard"
                    >
                      <DoorOpen size={16} />
                      <span>Check-In Wizard</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportGuestCsv}
                      disabled={filteredForCsv.length === 0}
                      className="h-11 px-4 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-xs shrink-0 self-start md:self-auto"
                      title="Export Guest Name and Mobile Number as CSV"
                    >
                      <Download size={16} />
                      <span>
                        Export CSV ({filteredForCsv.length})
                      </span>
                    </button>
                  </div>
                );
              })()}
            </div>

            <div className="grid lg:grid-cols-12 gap-8">
              <div className="lg:col-span-4 space-y-4">
                <div className="relative">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-black/30" size={18} />
                  <input 
                    type="text" 
                    placeholder="Search guests by name or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full h-12 pl-12 pr-6 rounded-xl bg-white border border-black/5 focus:border-primary focus:ring-0 transition-all outline-none shadow-sm"
                  />
                </div>
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden divide-y divide-black/5">
                  {guests
                    .filter(g => {
                      const q = searchQuery.trim().toLowerCase();
                      if (!q) return true;
                      const qDigits = normalizePhoneDigitsLocal(q);
                      const phoneMatch = qDigits.length >= 3 && normalizePhoneDigitsLocal(g.guest_phone).includes(qDigits);
                      return g.guest_name.toLowerCase().includes(q) || String(g.guest_phone || '').toLowerCase().includes(q) || phoneMatch;
                    })
                    .map(guest => (
                      <button
                        key={guest.guest_name}
                        onClick={() => {
                          setSelectedGuest(guest.guest_name);
                          fetchGuestBookings(guest.guest_name);
                        }}
                        className={`w-full p-5 text-left hover:bg-black/[0.01] transition-colors flex items-center justify-between group ${selectedGuest === guest.guest_name ? 'bg-primary-light/50' : ''}`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <div className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center font-bold text-sm ${selectedGuest === guest.guest_name ? 'bg-primary text-white' : 'bg-primary-light text-primary-text'}`}>
                            {guest.guest_name.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold truncate">{guest.guest_name}</p>
                            <div className="flex flex-col gap-0.5 text-[10px] text-black/50">
                              <span className="flex items-center gap-1 font-medium text-slate-700"><Phone size={10} /> {guest.guest_phone || 'No phone'}</span>
                              {guest.last_stay && (
                                <span className="flex items-center gap-1">
                                  <Calendar size={10} />
                                  Last: {formatShortDateDMY(guest.last_stay)}
                                  {guest.last_check_out ? ` → ${formatShortDateDMY(guest.last_check_out)}` : ''}
                                </span>
                              )}
                              <p className="flex items-center gap-2">
                                <span>{guest.total_stays || guest.booking_count} {(guest.total_stays || guest.booking_count) === 1 ? 'Stay' : 'Stays'}</span>
                                {Number(guest.last_room_rate) > 0 && (
                                  <span className="font-bold text-emerald-700">· Rs. {guest.last_room_rate}/n</span>
                                )}
                              </p>
                            </div>
                          </div>
                        </div>
                        <ArrowRight size={16} className={`text-black/20 shrink-0 group-hover:text-primary transition-all ${selectedGuest === guest.guest_name ? 'translate-x-0 opacity-100' : '-translate-x-2 opacity-0'}`} />
                      </button>
                    ))}
                  {guests.length === 0 && (
                    <div className="p-12 text-center text-black/30">
                      <User size={32} className="mx-auto mb-2 opacity-20" />
                      <p className="text-sm">No guests found.</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-8">
                <AnimatePresence mode="wait">
                  {selectedGuest ? (
                    <motion.div
                      key={selectedGuest}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="space-y-6"
                    >
                      <div className="bg-white rounded-xl p-6 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-5">
                          <div className="w-16 h-16 rounded-xl bg-primary flex items-center justify-center text-white text-2xl font-semibold">
                            {selectedGuest.charAt(0)}
                          </div>
                          <div>
                            <h3 className="text-2xl font-bold">{selectedGuest}</h3>
                            {(() => {
                              const profile = guests.find((g) => g.guest_name === selectedGuest);
                              return (
                                <div className="text-xs text-black/50 space-y-0.5 mt-1">
                                  <p>
                                    {profile?.guest_phone ? `${profile.guest_phone} · ` : ''}
                                    Member since {guestBookings.length > 0 ? new Date(guestBookings[guestBookings.length - 1].check_in).getFullYear() : 'N/A'}
                                  </p>
                                  {profile?.last_stay && (
                                    <p className="text-emerald-800 font-medium">
                                      Last Stayed: {formatShortDateDMY(profile.last_stay)}
                                      {profile.last_check_out ? ` to ${formatShortDateDMY(profile.last_check_out)}` : ''}
                                      {Number(profile.last_room_rate) > 0 ? ` · Rate: Rs. ${profile.last_room_rate}/n` : ''}
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                        <button 
                          onClick={() => {
                            const profile = guests.find((g) => g.guest_name === selectedGuest);
                            setGuestName(selectedGuest);
                            if (profile?.guest_phone) setGuestPhone(profile.guest_phone);
                            if (profile?.guest_email) setGuestEmail(profile.guest_email);
                            if (profile?.guest_gst) setGuestGST(profile.guest_gst);
                            if (profile?.guest_address) setGuestAddress(profile.guest_address);
                            setActiveView('availability');
                          }}
                          className="h-12 px-6 bg-black text-white rounded-xl font-bold hover:bg-black/80 transition-all flex items-center gap-2"
                        >
                          <Plus size={18} />
                          New Booking
                        </button>
                      </div>

                      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                        <div className="px-8 py-6 border-b border-black/5 bg-black/[0.01]">
                          <h4 className="font-bold">Booking History</h4>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">
                            <thead>
                              <tr className="border-b border-black/5">
                                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Room</th>
                                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Dates</th>
                                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Status</th>
                                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Total</th>
                                <th className="px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-black/5">
                              {guestBookings.map(booking => {
                                const nights = calculateNights(booking.check_in, booking.check_out);
                                return (
                                  <tr key={booking.id} className="hover:bg-black/[0.01]">
                                    <td className="px-8 py-4">
                                      <p className="font-bold text-sm">#{booking.room_number}</p>
                                      <div className="flex items-center gap-1 text-[10px] text-black/40">
                                        <span>{booking.room_type}</span>
                                        <span>•</span>
                                        <span className="flex items-center gap-0.5"><Users size={10} /> {booking.adults}A, {booking.children}C</span>
                                      </div>
                                    </td>
                                    <td className="px-8 py-4">
                                      <p className="text-sm font-medium">{booking.check_in} - {booking.check_out}</p>
                                      <p className="text-[10px] text-black/40">{nights} days</p>
                                    </td>
                                    <td className="px-8 py-4">
                                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${booking.status === 'cancelled' ? 'bg-rose-100 text-rose-700' : 'bg-primary-light text-primary-text'}`}>
                                        {booking.status}
                                      </span>
                                    </td>
                                    <td className="px-8 py-4 font-bold text-sm">Rs. {booking.room_price * nights}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-12 bg-white rounded-xl border border-dashed border-slate-300 min-h-[400px]">
                      <div className="w-20 h-20 bg-white rounded-2xl shadow-sm flex items-center justify-center mb-6 text-black/20">
                        <User size={40} />
                      </div>
                      <h3 className="text-xl font-semibold text-black/40">Select a Guest</h3>
                      <p className="text-black/30 mt-2 max-w-xs">
                        Select a guest from the left to view their detailed booking history and manage their profile.
                      </p>
                    </div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'billing' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Billing Desk</h2>
                <p className="text-black/40 mt-1">
                  Generate Normal Bills and view all saved Guest Bills from Tape Chart & Reservations.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden h-11">
                  <div className="px-3 border-r border-slate-200">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Bill Date</p>
                    <input
                      type="date"
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="text-xs bg-transparent border-none focus:ring-0 p-0"
                    />
                  </div>
                  <div className="px-3 bg-primary/5 h-full flex flex-col justify-center">
                    <p className="text-[10px] font-bold text-primary uppercase tracking-widest">Active Date</p>
                    <p className="text-[10px] font-bold text-primary">{formatDateDDMMYYYY(billDate)}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setManualBillScope('normal');
                    setShowManualBill(true);
                  }}
                  className="h-11 px-5 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary-hover transition-all flex items-center gap-2 shadow-sm"
                >
                  <Plus size={18} />
                  Create Manual Bill
                </button>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Search guest, room, or bill..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-11 pl-10 pr-4 rounded-xl bg-white border border-slate-200 focus:border-primary focus:ring-0 transition-all outline-none w-full sm:w-64 text-sm shadow-xs"
                  />
                </div>
              </div>
            </div>

            {/* Switcher: Normal Bill vs Guest Bills vs Package Bill */}
            <div className="inline-flex p-1 bg-slate-200/70 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setBillingTab('generate')}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all inline-flex items-center gap-2 ${
                  billingTab === 'generate'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Printer size={16} />
                Normal Bill
              </button>
              <button
                type="button"
                onClick={() => setBillingTab('guest_bills')}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition-all inline-flex items-center gap-2 ${
                  billingTab === 'guest_bills'
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Receipt size={16} />
                Guest Bills
                <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary text-[11px] font-bold tabular-nums">
                  {allBills.filter((b) => b.bill_type === 'Normal').length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('package_bill')}
                className="px-5 py-2.5 rounded-lg text-sm font-semibold transition-all inline-flex items-center gap-2 text-slate-600 hover:bg-white/60 hover:text-slate-900"
              >
                <PackageIcon size={16} />
                Package Bill
              </button>
            </div>

            {billingTab === 'generate' && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Generate Normal Bills</h3>
                    <p className="text-xs text-slate-500">
                      Select a confirmed stay to open its folio or generate a normal bill (saved to Guest Bills below).
                    </p>
                  </div>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden divide-y divide-slate-100">
                  {allBookings
                    .filter(
                      (b) =>
                        !b.is_billed &&
                        b.status === 'confirmed' &&
                        (b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          b.room_number.toLowerCase().includes(searchQuery.toLowerCase()))
                    )
                    .sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime())
                    .map((booking) => {
                      const nights = calculateNights(booking.check_in, booking.check_out);
                      const fKey = booking.booking_id || String(booking.id);
                      const folio = folioLedger[fKey];
                      const summary = computeGroupFolioSummary([booking], folio, 'Normal');
                      return (
                        <div key={booking.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 truncate">{booking.guest_name}</p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums">
                                Room #{booking.room_number} · {formatDateDDMMYYYY(booking.check_in)} – {formatDateDDMMYYYY(booking.check_out)} ({nights}n)
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">{formatINR(summary.grandTotal, 0)}</p>
                              <p className={`text-[11px] font-mono tabular-nums ${summary.balanceDue > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                                {summary.balanceDue > 0 ? `Due ${formatINR(summary.balanceDue, 0)}` : 'Paid'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => setFolioBookingKey(fKey)}
                              className="flex-1 min-w-[78px] h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                            >
                              <Wallet size={13} /> Folio
                            </button>
                            <button
                              onClick={() => handleGenerateMoneyReceipt(booking, undefined, folio, 'Normal', billDate)}
                              className="flex-1 min-w-[116px] h-9 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                            >
                              <Receipt size={13} /> Money Receipt
                            </button>
                            <button
                              onClick={() => {
                                downloadReceiptForBooking(booking, false, undefined, false, true, billDate);
                                alert('Normal Bill generated and saved to Guest Bills under Billing Desk.');
                              }}
                              className="w-full h-9 rounded-lg bg-primary text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                            >
                              <Printer size={13} /> Normal Bill
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                        <th className="px-6 py-3">Guest</th>
                        <th className="px-4 py-3">Room</th>
                        <th className="px-4 py-3">Stay Dates</th>
                        <th className="px-4 py-3 text-right">Folio Total (Normal)</th>
                        <th className="px-4 py-3 text-right">Paid / Due</th>
                        <th className="px-6 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {allBookings
                        .filter(
                          (b) =>
                            !b.is_billed &&
                            b.status === 'confirmed' &&
                            (b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                              b.room_number.toLowerCase().includes(searchQuery.toLowerCase()))
                        )
                        .sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime())
                        .map((booking) => {
                          const nights = calculateNights(booking.check_in, booking.check_out);
                          const fKey = booking.booking_id || String(booking.id);
                          const folio = folioLedger[fKey];
                          const summary = computeGroupFolioSummary([booking], folio, 'Normal');
                          return (
                            <tr key={booking.id} className="hover:bg-slate-50/70 transition-colors">
                              <td className="px-6 py-4">
                                <p className="font-semibold text-sm text-slate-900">{booking.guest_name}</p>
                                <p className="text-xs text-slate-500 font-mono tabular-nums">{booking.guest_phone}</p>
                              </td>
                              <td className="px-4 py-4">
                                <p className="font-mono font-semibold text-sm text-slate-900 tabular-nums">#{booking.room_number}</p>
                                <p className="text-xs text-slate-500">{booking.room_type}</p>
                              </td>
                              <td className="px-4 py-4">
                                <p className="text-xs font-mono font-medium text-slate-800 tabular-nums">{formatDateDDMMYYYY(booking.check_in)} – {formatDateDDMMYYYY(booking.check_out)}</p>
                                <p className="text-xs text-slate-500">{nights} {nights === 1 ? 'night' : 'nights'}{summary.extraSubtotal > 0 ? ` · Extras ${formatINR(summary.extraSubtotal, 0)}` : ''}</p>
                              </td>
                              <td className="px-4 py-4 text-right font-mono tabular-nums">
                                <p className="text-sm font-semibold text-slate-900">{formatINR(summary.grandTotal)}</p>
                              </td>
                              <td className="px-4 py-4 text-right font-mono tabular-nums">
                                <p className="text-xs text-emerald-700 font-medium">Paid {formatINR(summary.totalPaid, 0)}</p>
                                <p className={`text-xs font-semibold ${summary.balanceDue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                  Due {formatINR(summary.balanceDue, 0)}
                                </p>
                              </td>
                              <td className="px-6 py-4">
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => setFolioBookingKey(fKey)}
                                    className="px-3 py-1.5 border border-slate-200 bg-white text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <Wallet size={13} />
                                    Folio
                                  </button>
                                  <button
                                    onClick={() => handleGenerateMoneyReceipt(booking, undefined, folio, 'Normal', billDate)}
                                    className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                    title="Download A4 Money Receipt to collect due payment"
                                  >
                                    <Receipt size={13} />
                                    Money Receipt
                                  </button>
                                  <button
                                    onClick={() => {
                                      downloadReceiptForBooking(booking, false, undefined, false, true, billDate);
                                      alert('Normal Bill generated and saved to Guest Bills under Billing Desk.');
                                    }}
                                    className="px-3.5 py-1.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                  >
                                    <Printer size={13} />
                                    Normal Bill
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Guest Bills (Normal bills only) always shown under Billing Desk */}
            {renderPastBillsReportsSection('normal_only')}
          </motion.div>
        ) : activeView === 'package_bill' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <PackageBillView
              hotelSettings={hotelSettings}
              bookings={allBookings}
              todayDate={getLocalDateString()}
              formatDate={formatDateDDMMYYYY}
              getBase64Image={getBase64ImageFromURL}
              canDelete={currentUser?.role === 'MANAGING_DIRECTOR'}
            />
          </motion.div>
        ) : activeView === 'all_bills' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Invoices & Reports</h2>
                <p className="text-black/40 mt-1">
                  Create GST Bills and manage GST-only archives, ZIP exports, and tax reports.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden h-11">
                  <div className="px-3 border-r border-slate-200">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Bill Date</p>
                    <input
                      type="date"
                      value={billDate}
                      onChange={(e) => setBillDate(e.target.value)}
                      className="text-xs bg-transparent border-none focus:ring-0 p-0"
                    />
                  </div>
                  <div className="px-3 bg-primary/5 h-full flex flex-col justify-center">
                    <p className="text-[10px] font-bold text-primary uppercase tracking-widest">Active Date</p>
                    <p className="text-[10px] font-bold text-primary">{formatDateDDMMYYYY(billDate)}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setManualBillScope('gst');
                    setShowManualBill(true);
                  }}
                  className="h-11 px-5 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary-hover transition-all flex items-center gap-2 shadow-sm"
                >
                  <Plus size={18} />
                  Create Manual GST Bill
                </button>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="text"
                    placeholder="Search GST bills..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-11 pl-10 pr-4 rounded-xl bg-white border border-slate-200 focus:border-primary focus:ring-0 transition-all outline-none w-full sm:w-64 text-sm shadow-xs"
                  />
                </div>
              </div>
            </div>

            {/* GST Reports Toolbar, Summary Cards & Saved GST Bills at the top */}
            {renderPastBillsReportsSection('gst_only')}

            {/* GST Billing Generator (moved from Billing Desk — saves strictly to Invoices & Reports) */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Generate GST Bills</h3>
                  <p className="text-xs text-slate-500">
                    Select a confirmed stay to generate a GST tax invoice. Only GST bills created here are saved in Invoices & Reports.
                  </p>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden divide-y divide-slate-100">
                {allBookings
                  .filter(
                    (b) =>
                      !b.is_billed &&
                      b.status === 'confirmed' &&
                      (b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        b.room_number.toLowerCase().includes(searchQuery.toLowerCase()))
                  )
                  .sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime())
                  .map((booking) => {
                    const nights = calculateNights(booking.check_in, booking.check_out);
                    const fKey = booking.booking_id || String(booking.id);
                    const folio = folioLedger[fKey];
                    const summary = computeGroupFolioSummary([booking], folio, 'GST');
                    return (
                      <div key={booking.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-slate-900 truncate">{booking.guest_name}</p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              Room #{booking.room_number} · {formatDateDDMMYYYY(booking.check_in)} – {formatDateDDMMYYYY(booking.check_out)} ({nights}n)
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">{formatINR(summary.grandTotal, 0)}</p>
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">GST {formatINR(summary.totalGst, 0)}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => setFolioBookingKey(fKey)}
                            className="flex-1 min-w-[78px] h-9 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                          >
                            <Wallet size={13} /> Folio
                          </button>
                          <button
                            onClick={() => handleGenerateMoneyReceipt(booking, undefined, folio, 'GST', billDate)}
                            className="flex-1 min-w-[116px] h-9 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                          >
                            <Receipt size={13} /> Money Receipt
                          </button>
                          <button
                            onClick={() => {
                              generateGSTBillPDF(booking, false, undefined, false, true, billDate);
                              alert('GST Bill generated and saved to Invoices & Reports.');
                            }}
                            className="w-full h-9 rounded-lg bg-primary text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                          >
                            <FileText size={13} /> GST Bill
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                      <th className="px-6 py-3">Guest</th>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Stay Dates</th>
                      <th className="px-4 py-3 text-right">Folio Total (GST)</th>
                      <th className="px-4 py-3 text-right">Paid / Due</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allBookings
                      .filter(
                        (b) =>
                          !b.is_billed &&
                          b.status === 'confirmed' &&
                          (b.guest_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            b.room_number.toLowerCase().includes(searchQuery.toLowerCase()))
                      )
                      .sort((a, b) => new Date(b.check_in).getTime() - new Date(a.check_in).getTime())
                      .map((booking) => {
                        const nights = calculateNights(booking.check_in, booking.check_out);
                        const fKey = booking.booking_id || String(booking.id);
                        const folio = folioLedger[fKey];
                        const summary = computeGroupFolioSummary([booking], folio, 'GST');
                        return (
                          <tr key={booking.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="px-6 py-4">
                              <p className="font-semibold text-sm text-slate-900">{booking.guest_name}</p>
                              <p className="text-xs text-slate-500 font-mono tabular-nums">{booking.guest_phone}</p>
                            </td>
                            <td className="px-4 py-4">
                              <p className="font-mono font-semibold text-sm text-slate-900 tabular-nums">#{booking.room_number}</p>
                              <p className="text-xs text-slate-500">{booking.room_type}</p>
                            </td>
                            <td className="px-4 py-4">
                              <p className="text-xs font-mono font-medium text-slate-800 tabular-nums">{formatDateDDMMYYYY(booking.check_in)} – {formatDateDDMMYYYY(booking.check_out)}</p>
                              <p className="text-xs text-slate-500">{nights} {nights === 1 ? 'night' : 'nights'}{summary.extraSubtotal > 0 ? ` · Extras ${formatINR(summary.extraSubtotal, 0)}` : ''}</p>
                            </td>
                            <td className="px-4 py-4 text-right font-mono tabular-nums">
                              <p className="text-sm font-semibold text-slate-900">{formatINR(summary.grandTotal)}</p>
                              <p className="text-[11px] text-slate-500">GST {formatINR(summary.totalGst)}</p>
                            </td>
                            <td className="px-4 py-4 text-right font-mono tabular-nums">
                              <p className="text-xs text-emerald-700 font-medium">Paid {formatINR(summary.totalPaid, 0)}</p>
                              <p className={`text-xs font-semibold ${summary.balanceDue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                                Due {formatINR(summary.balanceDue, 0)}
                              </p>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => setFolioBookingKey(fKey)}
                                  className="px-3 py-1.5 border border-slate-200 bg-white text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <Wallet size={13} />
                                  Folio
                                </button>
                                <button
                                  onClick={() => handleGenerateMoneyReceipt(booking, undefined, folio, 'GST', billDate)}
                                  className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                  title="Download A4 Money Receipt to collect due payment"
                                >
                                  <Receipt size={13} />
                                  Money Receipt
                                </button>
                                <button
                                  onClick={() => {
                                    generateGSTBillPDF(booking, false, undefined, false, true, billDate);
                                    alert('GST Bill generated and saved to Invoices & Reports.');
                                  }}
                                  className="px-3.5 py-1.5 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary-hover transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  <FileText size={13} />
                                  GST Bill
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'ask_review' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <AskForReviewView
              hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
              bookings={allBookings}
              todayDate={getLocalDateString()}
              formatDate={formatDateDDMMYYYY}
              reviewUrl={reviewUrl}
              reviewTemplate={reviewTemplate}
              reviewStatus={reviewStatus}
              savingReviewSettings={savingReviewSettings}
              onSaveReviewSettings={saveReviewSettings}
              onSetReviewSent={setReviewSentStatus}
            />
          </motion.div>
        ) : activeView === 'payment_ledgers' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <PaymentLedgersView
              rooms={rooms}
              bookings={allBookings}
              folioLedger={folioLedger}
              todayDate={getLocalDateString()}
              hotelName={hotelSettings.hotel_name || 'Golden Peacock'}
              formatDate={formatDateDDMMYYYY}
              onOpenFolio={(bookingKey) => setFolioBookingKey(bookingKey)}
            />
          </motion.div>
        ) : activeView === 'expenses' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <ExpensesView
              expenses={expenses}
              bookings={allBookings}
              bills={allBills}
              hotelName={hotelSettings.hotel_name || 'Hotel Golden Peacock'}
              hotelAddress={hotelSettings.hotel_address}
              hotelPhone={hotelSettings.contact_info}
              userRole={currentUser.role}
              onAddExpense={handleAddExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          </motion.div>
        ) : activeView === 'settings' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">System Settings</h2>
                <p className="text-black/40 mt-1">Configure hotel information, rooms, and pricing.</p>
              </div>
            </div>

            <div className="grid lg:grid-cols-3 gap-8">
              <div className="lg:col-span-1 space-y-8">
                <div className="bg-white rounded-xl p-6 border border-slate-200">
                  <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
                    <Settings className="text-primary" size={20} />
                    Hotel Information
                  </h3>
                  <form onSubmit={handleUpdateSettings} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Hotel Name</label>
                      <input 
                        required
                        type="text"
                        value={hotelSettings.hotel_name || ''}
                        onChange={(e) => setHotelSettings({...hotelSettings, hotel_name: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Hotel Address</label>
                      <input 
                        required
                        type="text"
                        value={hotelSettings.hotel_address || ''}
                        onChange={(e) => setHotelSettings({...hotelSettings, hotel_address: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Contact Info</label>
                      <input 
                        required
                        type="text"
                        value={hotelSettings.contact_info || ''}
                        onChange={(e) => setHotelSettings({...hotelSettings, contact_info: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Color Theme</label>
                      <div className="grid grid-cols-5 gap-2">
                        {[
                          { id: 'emerald', color: '#059669' },
                          { id: 'indigo', color: '#4f46e5' },
                          { id: 'rose', color: '#e11d48' },
                          { id: 'amber', color: '#d97706' },
                          { id: 'slate', color: '#475569' }
                        ].map(t => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setHotelSettings({...hotelSettings, theme: t.id})}
                            className={`h-10 rounded-lg border-2 transition-all flex items-center justify-center ${hotelSettings.theme === t.id ? 'border-black' : 'border-transparent'}`}
                            style={{ backgroundColor: t.color }}
                            title={t.id}
                          >
                            {hotelSettings.theme === t.id && <CheckCircle2 size={16} className="text-white" />}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">GST Number</label>
                        <input 
                          type="text"
                          placeholder="Enter GSTIN"
                          value={hotelSettings.gst_number || ''}
                          onChange={(e) => setHotelSettings({...hotelSettings, gst_number: e.target.value})}
                          className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">State Code (2 Digits)</label>
                        <input 
                          type="text"
                          maxLength={2}
                          placeholder="e.g. 19"
                          value={hotelSettings.state_code || ''}
                          onChange={(e) => setHotelSettings({...hotelSettings, state_code: e.target.value})}
                          className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Hotel Logo</label>
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-black/5 rounded-xl flex items-center justify-center overflow-hidden border border-black/5">
                          {hotelSettings.logo_url ? (
                            <img src={hotelSettings.logo_url} alt="Logo" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <Hotel size={20} className="text-black/20" />
                          )}
                        </div>
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="text-[10px] text-black/40 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-[10px] file:font-bold file:bg-primary-light file:text-primary-text hover:file:bg-primary-light/80 cursor-pointer"
                        />
                      </div>
                      <p className="text-[10px] text-slate-500">
                        Also used as your installed mobile app icon. Save settings and re-add to Home Screen on phones to refresh cached icons.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Header & Logo Alignment</label>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'left', label: 'Left Aligned' },
                          { id: 'center', label: 'Centered' },
                          { id: 'right', label: 'Right Aligned' }
                        ].map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setHotelSettings({...hotelSettings, logo_position: pos.id as any})}
                            className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                              (hotelSettings.logo_position || 'left') === pos.id
                                ? 'bg-primary text-white border-primary'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-150'
                            }`}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="pt-6 border-t border-black/5">
                      <h4 className="text-sm font-bold mb-4 flex items-center gap-2">
                        <ShieldCheck size={16} className="text-primary" />
                        GST Verification Status
                      </h4>
                      <div className={`p-4 rounded-2xl border ${gstConfig?.configured ? 'bg-emerald-50 border-emerald-100' : 'bg-orange-50 border-orange-100'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-black/40">Real-time API</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${gstConfig?.configured ? 'bg-emerald-500 text-white' : 'bg-orange-500 text-white'}`}>
                            {gstConfig?.configured ? 'Active' : 'Inactive'}
                          </span>
                        </div>
                        <p className="text-[10px] text-black/60 leading-relaxed">
                          {gstConfig?.configured 
                            ? `Connected to ${Object.entries(gstConfig.providers || {}).filter(([_, v]) => v).map(([k]) => k).join(', ')}. Real data will be fetched.`
                            : 'No API Key found. The system is currently using Demo/Mock data for GST lookups. Add RAZORPAY_KEY_ID or CLEARTAX_AUTH_TOKEN to Settings to enable real data.'}
                        </p>
                      </div>
                    </div>
                    <button 
                      type="submit"
                      disabled={updatingSettings}
                      className="w-full h-12 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover transition-all disabled:opacity-50 mt-4"
                    >
                      {updatingSettings ? 'Updating...' : 'Save Settings'}
                    </button>
                  </form>
                </div>



                <div className="bg-white rounded-xl p-6 border border-slate-200">
                  <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
                    <Info className="text-primary" size={20} />
                    System Information
                  </h3>
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-black/[0.02] rounded-2xl border border-black/5">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-1">Total Rooms</p>
                        <p className="text-2xl font-bold">{rooms.length}</p>
                      </div>
                      <div className="p-4 bg-black/[0.02] rounded-2xl border border-black/5">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-1">Active Bookings</p>
                        <p className="text-2xl font-bold">{allBookings.filter(b => b.status === 'confirmed').length}</p>
                      </div>
                    </div>
                    <div className="p-6 bg-primary-light rounded-2xl border border-primary-light">
                      <h4 className="font-bold text-primary-text mb-2">Database Status</h4>
                      <div className="space-y-4">
                        <p className="text-sm text-primary-text/70 leading-relaxed">
                          Your hotel management system is connected to a Supabase database. 
                          All data is synchronized in real-time across all connected devices.
                        </p>
                        
                        <div className="pt-2">
                          <button
                            onClick={runConnectivityTest}
                            disabled={checkingConnection}
                            className="w-full py-2 px-4 bg-white/50 hover:bg-white/80 text-primary-text text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-2 border border-primary/10"
                          >
                            <Activity size={14} className={checkingConnection ? 'animate-pulse' : ''} />
                            {checkingConnection ? 'Testing...' : 'Test Database Connection'}
                          </button>
                        </div>

                        {connectionInfo && (
                          <div className={`mt-3 p-3 rounded-xl border text-[10px] space-y-1 ${
                            connectionInfo.error || connectionInfo.supabaseConnection?.includes('Failed') 
                              ? 'bg-rose-50 border-rose-100 text-rose-700' 
                              : 'bg-emerald-50 border-emerald-100 text-emerald-700'
                          }`}>
                            <div className="flex justify-between">
                              <span className="font-bold uppercase opacity-50">Status:</span>
                              <span className="font-mono">{connectionInfo.status || 'Error'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="font-bold uppercase opacity-50">Supabase Config:</span>
                              <span className="font-mono">{connectionInfo.supabaseConfigured ? 'Valid' : 'Missing'}</span>
                            </div>
                            <div className="flex justify-between items-start">
                              <span className="font-bold uppercase opacity-50">Connection:</span>
                              <span className="font-mono text-right max-w-[150px] overflow-hidden text-ellipsis">{connectionInfo.supabaseConnection || 'Unknown'}</span>
                            </div>
                            {connectionInfo.supabaseUrlMasked && (
                              <div className="flex justify-between">
                                <span className="font-bold uppercase opacity-50">Target URL:</span>
                                <span className="font-mono">{connectionInfo.supabaseUrlMasked}</span>
                              </div>
                            )}
                            {connectionInfo.error && (
                              <div className="mt-2 p-2 bg-rose-100 rounded text-rose-900 font-medium">
                                {connectionInfo.error}
                              </div>
                            )}
                            {!connectionInfo.error && connectionInfo.supabaseConnection?.includes('Failed') && (
                              <div className="mt-2 p-2 bg-rose-100 rounded text-rose-900">
                                <strong>Connectivity Failed.</strong> This usually means your Supabase project is paused or the URL is incorrect.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                <StaffAccessPanel currentUser={currentUser} />
              </div>

              <div className="lg:col-span-2">
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-8 py-6 border-b border-black/5 bg-black/[0.01]">
                    <h3 className="font-bold">Current Inventory</h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-black/5">
                          <th className="px-4 md:px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Room</th>
                          <th className="px-4 md:px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Type</th>
                          <th className="px-4 md:px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Price</th>
                          <th className="px-4 md:px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40">Plan</th>
                          <th className="px-4 md:px-8 py-4 text-[10px] font-bold uppercase tracking-widest text-black/40 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5">
                        {rooms.map(room => (
                          <tr key={room.id} className="hover:bg-black/[0.01]">
                            <td className="px-4 md:px-8 py-4">
                              <span className="font-bold">#{room.room_number}</span>
                            </td>
                            <td className="px-4 md:px-8 py-4 text-sm text-black/60">{room.type}</td>
                            <td className="px-4 md:px-8 py-4 text-sm font-semibold">Rs. {room.price}</td>
                            <td className="px-4 md:px-8 py-4">
                              <span className="text-[10px] font-bold uppercase px-2 py-1 bg-primary-light text-primary-text rounded">
                                {room.plan || 'Only Room'}
                              </span>
                            </td>
                            <td className="px-4 md:px-8 py-4 text-right flex items-center justify-end gap-2">
                              <button 
                                onClick={() => setEditingRoom(room)}
                                className="p-2 bg-primary-light hover:bg-primary-light/80 rounded-lg text-primary-text transition-all"
                                title="Edit Room"
                              >
                                <Settings size={14} />
                              </button>
                              <button 
                                onClick={() => handleDeleteRoom(room.id)}
                                className="p-2 bg-rose-50 hover:bg-rose-100 rounded-lg text-rose-600 transition-all"
                                title="Delete Room"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* Daily Stay Reminders Section (WhatsApp & Telegram) */}
            <div className="bg-white rounded-xl border border-slate-200 p-8 mt-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-6 border-b border-black/5">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center flex-shrink-0">
                    <MessageSquare size={24} />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">WhatsApp & Telegram Integrations</h3>
                    <p className="text-xs text-black/40 mt-0.5">Daily 6:00 AM Cron Summaries and Guest Booking Bill Auto-Send use completely separate numbers and API credentials.</p>
                  </div>
                </div>
                <div className="flex flex-wrap bg-black/5 p-1 rounded-2xl gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveRemindersTab('whatsapp')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${activeRemindersTab === 'whatsapp' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                  >
                    Daily Summary (WhatsApp)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveRemindersTab('whatsapp_bill')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${activeRemindersTab === 'whatsapp_bill' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                  >
                    Guest Booking Bill (WhatsApp)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveRemindersTab('telegram')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${activeRemindersTab === 'telegram' ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                  >
                    Telegram
                  </button>
                </div>
              </div>

              {activeRemindersTab === 'telegram' ? (
                <>
                  {tgStatusMessage && (
                    <div className={`p-4 rounded-xl mb-6 text-sm flex items-start gap-2.5 border ${
                      tgStatusMessage.type === 'success' 
                        ? 'bg-indigo-50 border-indigo-100 text-indigo-800' 
                        : 'bg-rose-50 border-rose-100 text-rose-800'
                    }`}>
                      <Info size={18} className="flex-shrink-0 mt-0.5" />
                      <p className="font-medium leading-relaxed">{tgStatusMessage.text}</p>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-8 items-start">
                    {/* Telegram Configs Panel */}
                    <div className="space-y-6">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-black/40">Telegram Configuration</h4>
                      
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Telegram Bot Token *</label>
                          <input 
                            required
                            type="password"
                            value={tgToken}
                            onChange={(e) => setTgToken(e.target.value)}
                            className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none font-mono text-xs"
                            placeholder="e.g. 1234567890:ABCdefGhIJKlmNoPQRsTUVwxyZ"
                          />
                          <p className="text-[10px] text-black/40">Enter the API token provided by BotFather on Telegram.</p>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Telegram Chat ID *</label>
                          <input 
                            required
                            type="text"
                            value={tgChatId}
                            onChange={(e) => setTgChatId(e.target.value)}
                            className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none font-bold text-xs"
                            placeholder="e.g. 987654321"
                          />
                          <p className="text-[10px] text-black/40">Enter your numeric Telegram Chat ID or group chat ID.</p>
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                          <input 
                            id="tgForwardToWa"
                            type="checkbox"
                            checked={tgForwardToWa}
                            onChange={(e) => setTgForwardToWa(e.target.checked)}
                            className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 border-black/10 rounded cursor-pointer"
                          />
                          <label htmlFor="tgForwardToWa" className="text-xs font-semibold text-gray-700 cursor-pointer select-none">
                            🔄 Forward daily stay reports automatically to WhatsApp
                          </label>
                        </div>

                        <div className="pt-4 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={handleSaveTgSettings}
                            className="flex-1 h-12 bg-black text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:bg-black/80 transition-all flex items-center justify-center gap-2"
                          >
                            <Save size={15} />
                            <span>Save Local Keys</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleTestTelegram}
                            disabled={tgSendingTest || !tgToken || !tgChatId}
                            className="flex-1 h-12 bg-primary/10 hover:bg-primary/20 text-primary font-bold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                          >
                            <Send size={15} className={tgSendingTest ? 'animate-pulse' : ''} />
                            <span>{tgSendingTest ? 'Sending...' : 'Test Connection'}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleSendDailyTelegramReport}
                          disabled={tgSendingDaily || !tgToken || !tgChatId}
                          className="w-full h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-md shadow-indigo-600/10 transition-all flex items-center justify-center gap-2"
                        >
                          <Sparkles size={15} className={tgSendingDaily ? 'animate-spin' : ''} />
                          <span>{tgSendingDaily ? 'Processing Summary...' : 'Send Today\'s Report Right Now'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Telegram Instructional Guide */}
                    <div className="space-y-6 bg-gray-50/70 p-6 rounded-2xl border border-black/5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-black/60 flex items-center gap-1.5">
                        <HelpCircle size={16} className="text-primary" />
                        How to Setup & Connect Telegram Bot (Free & Fast)
                      </h4>

                      <div className="space-y-4 text-xs text-gray-700 leading-relaxed">
                        <p>Telegram is **100% Free Forever** with no expiration, limits, or complex approvals. Here is the simple 2-minute setup:</p>
                        
                        <div className="space-y-3">
                          <p className="font-bold text-gray-900 border-b border-gray-200 pb-1">Step 1: Create your Bot</p>
                          <ol className="list-decimal list-inside space-y-1.5 pl-1">
                            <li>Open Telegram and search for <span className="font-bold text-indigo-600">@BotFather</span> (the official bot manager).</li>
                            <li>Send the message: <span className="font-semibold text-indigo-700">/newbot</span></li>
                            <li>Choose a name for your bot (e.g., <span className="italic">Golden Peacock Assistant</span>).</li>
                            <li>Choose a username ending in "bot" (e.g., <span className="italic">PeacockHotel_bot</span>).</li>
                            <li>Copy the generated **HTTP API Token** (e.g. <span className="font-mono bg-white px-1 border font-semibold text-gray-800">1234567:AAFF...</span>) and paste it into the form on the left.</li>
                          </ol>
                        </div>

                        <div className="space-y-3 pt-2">
                          <p className="font-bold text-gray-900 border-b border-gray-200 pb-1">Step 2: Get your Chat ID</p>
                          <ol className="list-decimal list-inside space-y-1.5 pl-1">
                            <li>Click on your bot's link from BotFather to open a chat, and press **START** (or send any message like "hi").</li>
                            <li>To instantly get your Chat ID, search for the bot <span className="font-bold text-indigo-600">@userinfobot</span> on Telegram and send it any message. It will reply with your numeric **Id** (e.g., <span className="font-mono bg-white px-1 border font-semibold text-gray-800">987654321</span>).</li>
                            <li>Copy and paste that Chat ID into the form.</li>
                            <li>Click **Save Local Keys**, then click **Test Connection**!</li>
                          </ol>
                        </div>

                        <div className="pt-3 border-t border-gray-200">
                          <p className="font-bold text-gray-900 mb-1">💬 Instant Bot Auto-Reply (Easiest Option)</p>
                          <p className="text-black/60">
                            Simply send <span className="font-semibold text-indigo-700">any message</span> or a date like <span className="font-mono bg-white px-1 border text-gray-800">10-08-2026</span> directly to your Telegram Bot. It will immediately reply back with the hotel stay report for that date!
                          </p>
                        </div>

                        <div className="pt-3 border-t border-gray-200">
                          <p className="text-black/60">
                            Once configured, the server exposes a secure Telegram cron endpoint:
                          </p>
                          <p className="font-mono bg-white p-2 border border-gray-200 rounded mt-1.5 text-[10px] break-all select-all font-bold text-gray-800">
                            {window.location.origin}/api/cron/telegram-reminders
                          </p>
                          <p className="text-black/60 mt-1.5">
                            You can schedule a free cron tool like <a href="https://cron-job.org" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-bold">Cron-Job.org</a> to visit this link every morning at 06:00 AM IST to send the automated summary straight to your Telegram app.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              ) : activeRemindersTab === 'whatsapp_bill' ? (
                <>
                  {waBillStatusMessage && (
                    <div className={`p-4 rounded-xl mb-6 text-sm flex items-start gap-2.5 border ${
                      waBillStatusMessage.type === 'success' 
                        ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                        : 'bg-rose-50 border-rose-100 text-rose-800'
                    }`}>
                      <Info size={18} className="flex-shrink-0 mt-0.5" />
                      <p className="font-medium leading-relaxed">{waBillStatusMessage.text}</p>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-8 items-start">
                    <div className="space-y-6">
                      <div className="space-y-1">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">Guest Booking Bill Auto-Send API (Separate)</h4>
                        <p className="text-[11px] text-black/50">Used only when saving a reservation or clicking &quot;WhatsApp Bill&quot; on a booking. Never touches your Daily Cron API or number.</p>
                      </div>

                      <div className="space-y-4">
                        <label className="flex items-start gap-3 p-4 bg-teal-50/70 rounded-xl border border-teal-200/80 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={waAutoSendBill}
                            onChange={(e) => {
                              setWaAutoSendBill(e.target.checked);
                              setSendBillOnWhatsApp(e.target.checked);
                            }}
                            className="w-4 h-4 mt-0.5 rounded border-teal-400 text-teal-600 focus:ring-teal-500"
                          />
                          <div>
                            <p className="text-xs font-bold text-teal-950">
                              Auto-send booking bill to guest WhatsApp on reservation save
                            </p>
                            <p className="text-[11px] text-teal-800/80 mt-0.5">
                              Sends guest name, phone number, check-in/check-out dates, room type only (no room number), and pricing automatically.
                            </p>
                          </div>
                        </label>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Booking Bill WhatsApp API Provider *</label>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => setWaBillProvider('meta')}
                              className={`h-12 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${waBillProvider === 'meta' ? 'bg-teal-700 text-white border-teal-700 shadow-sm' : 'bg-black/5 border-transparent text-gray-700 hover:bg-black/[0.08]'}`}
                            >
                              <span>Meta Cloud API</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setWaBillProvider('twilio')}
                              className={`h-12 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${waBillProvider === 'twilio' ? 'bg-teal-700 text-white border-teal-700 shadow-sm' : 'bg-black/5 border-transparent text-gray-700 hover:bg-black/[0.08]'}`}
                            >
                              <span>Twilio WhatsApp API</span>
                            </button>
                          </div>
                        </div>

                        {waBillProvider === 'meta' && (
                          <div className="space-y-4 p-5 bg-teal-50/40 rounded-2xl border border-teal-100">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase text-teal-700 bg-teal-100 px-1.5 py-0.5 rounded">Meta Cloud API (Guest Bills)</span>
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Bill Sender Phone Number ID</label>
                              <input
                                type="text"
                                value={waBillMetaPhoneId}
                                onChange={(e) => setWaBillMetaPhoneId(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-teal-600 outline-none text-xs font-mono"
                                placeholder="e.g. 104928172821234"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Bill System User Access Token (Permanent)</label>
                              <input
                                type="password"
                                value={waBillMetaToken}
                                onChange={(e) => setWaBillMetaToken(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-teal-600 outline-none text-xs font-mono"
                                placeholder="EAAGxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                              />
                            </div>
                          </div>
                        )}

                        {waBillProvider === 'twilio' && (
                          <div className="space-y-4 p-5 bg-teal-50/40 rounded-2xl border border-teal-100">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase text-red-600 bg-red-100 px-1.5 py-0.5 rounded">Twilio Method (Guest Bills)</span>
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio Account SID (Bills)</label>
                              <input
                                type="text"
                                value={waBillTwilioSid}
                                onChange={(e) => setWaBillTwilioSid(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-teal-600 outline-none text-xs font-mono"
                                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio Auth Token (Bills)</label>
                              <input
                                type="password"
                                value={waBillTwilioToken}
                                onChange={(e) => setWaBillTwilioToken(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-teal-600 outline-none text-xs font-mono"
                                placeholder="Enter auth token"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio Sender Number (Bills)</label>
                              <input
                                type="text"
                                value={waBillTwilioNumber}
                                onChange={(e) => setWaBillTwilioNumber(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-teal-600 outline-none text-xs font-mono"
                                placeholder="whatsapp:+14155238886"
                              />
                            </div>
                          </div>
                        )}

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Test Recipient Number (For Testing Bill API Only)</label>
                          <input
                            type="text"
                            value={waBillTestPhone}
                            onChange={(e) => setWaBillTestPhone(e.target.value)}
                            className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-teal-600 focus:ring-0 transition-all outline-none font-bold"
                            placeholder="e.g. 9876543210"
                          />
                          <p className="text-[10px] text-black/40">Real booking bills are always sent to each guest&apos;s own phone number entered on the booking form.</p>
                        </div>

                        <div className="pt-2 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={handleSaveWaBillSettings}
                            className="flex-1 h-12 bg-black text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:bg-black/80 transition-all flex items-center justify-center gap-2"
                          >
                            <Save size={15} />
                            <span>Save Bill API Settings</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleTestWhatsAppBill}
                            disabled={waBillSendingTest || !waBillTestPhone}
                            className="flex-1 h-12 bg-teal-100 hover:bg-teal-200 text-teal-800 font-bold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <Send size={15} className={waBillSendingTest ? 'animate-pulse' : ''} />
                            <span>{waBillSendingTest ? 'Sending...' : 'Test Bill API'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4 bg-teal-50/40 p-6 rounded-2xl border border-teal-100 text-xs text-gray-700 leading-relaxed">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-teal-900 flex items-center gap-1.5">
                        <ShieldCheck size={16} className="text-teal-700" />
                        Completely Separate From Daily Cron Job
                      </h4>
                      <ul className="list-disc list-inside space-y-2">
                        <li><strong>Daily Summary (WhatsApp) tab:</strong> Strictly for your 6:00 AM daily check-in/stay cron reports and your management phone number.</li>
                        <li><strong>Guest Booking Bill (WhatsApp) tab:</strong> Strictly for sending reservation confirmation &amp; bills to guests automatically when you save a booking.</li>
                        <li>Both have separate API keys, separate sender phone numbers, and separate test buttons—changing one never affects the other.</li>
                        <li>Room numbers are never included in guest booking bills (only <strong>Room Type</strong> is shown).</li>
                      </ul>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {waStatusMessage && (
                    <div className={`p-4 rounded-xl mb-6 text-sm flex items-start gap-2.5 border ${
                      waStatusMessage.type === 'success' 
                        ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                        : 'bg-rose-50 border-rose-100 text-rose-800'
                    }`}>
                      <Info size={18} className="flex-shrink-0 mt-0.5" />
                      <p className="font-medium leading-relaxed">{waStatusMessage.text}</p>
                    </div>
                  )}

                  <div className="grid md:grid-cols-2 gap-8 items-start">
                    {/* Configurations Panel */}
                    <div className="space-y-6">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-black/40">Reminders Configuration</h4>
                      
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Recipient Phone Number (with Country Code) *</label>
                          <input 
                            required
                            type="text"
                            value={waPhone}
                            onChange={(e) => setWaPhone(e.target.value)}
                            className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none font-bold"
                            placeholder="e.g. 8777264725"
                          />
                          <p className="text-[10px] text-black/40">Reminders will be sent directly to this WhatsApp contact.</p>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">WhatsApp API Provider *</label>
                          <div className="grid grid-cols-2 gap-3">
                            <button
                              type="button"
                              onClick={() => setWaProvider('twilio')}
                              className={`h-12 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${waProvider === 'twilio' ? 'bg-primary text-white border-primary shadow-sm' : 'bg-black/5 border-transparent text-gray-700 hover:bg-black/[0.08]'}`}
                            >
                              <span>Twilio WhatsApp API</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setWaProvider('meta')}
                              className={`h-12 px-4 rounded-xl border font-bold text-xs flex items-center justify-center gap-2 transition-all ${waProvider === 'meta' ? 'bg-primary text-white border-primary shadow-sm' : 'bg-black/5 border-transparent text-gray-700 hover:bg-black/[0.08]'}`}
                            >
                              <span>Meta Cloud API</span>
                            </button>
                          </div>
                        </div>

                        {/* Twilio Specific Fields */}
                        {waProvider === 'twilio' && (
                          <div className="space-y-4 p-5 bg-black/[0.02] rounded-2xl border border-black/5">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase text-red-500 bg-red-100 px-1.5 py-0.5 rounded">Twilio Method</span>
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio Account SID</label>
                              <input 
                                type="text"
                                value={waTwilioSid}
                                onChange={(e) => setWaTwilioSid(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-primary outline-none text-xs font-mono"
                                placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio Auth Token</label>
                              <input 
                                type="password"
                                value={waTwilioToken}
                                onChange={(e) => setWaTwilioToken(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-primary outline-none text-xs font-mono"
                                placeholder="Enter auth token"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">Twilio WhatsApp Sender Phone</label>
                              <input 
                                type="text"
                                value={waTwilioNumber}
                                onChange={(e) => setWaTwilioNumber(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-primary outline-none text-xs font-mono"
                                placeholder="whatsapp:+14155238886"
                              />
                              <p className="text-[9px] text-black/40">Use `whatsapp:+14155238886` if using Twilio's Sandbox.</p>
                            </div>
                          </div>
                        )}

                        {/* Meta Specific Fields */}
                        {waProvider === 'meta' && (
                          <div className="space-y-4 p-5 bg-black/[0.02] rounded-2xl border border-black/5">
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase text-blue-500 bg-blue-100 px-1.5 py-0.5 rounded">Meta Cloud API Method</span>
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">WhatsApp Phone Number ID</label>
                              <input 
                                type="text"
                                value={waMetaPhoneId}
                                onChange={(e) => setWaMetaPhoneId(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-primary outline-none text-xs font-mono"
                                placeholder="e.g. 104928172821234"
                              />
                            </div>
                            <div className="space-y-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 block">System User Access Token (Permanent)</label>
                              <input 
                                type="password"
                                value={waMetaToken}
                                onChange={(e) => setWaMetaToken(e.target.value)}
                                className="w-full h-11 px-4 rounded-xl bg-white border border-black/10 focus:border-primary outline-none text-xs font-mono"
                                placeholder="EAAGxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                              />
                            </div>
                          </div>
                        )}

                        <div className="pt-2 flex flex-col sm:flex-row gap-3">
                          <button
                            type="button"
                            onClick={handleSaveWaSettings}
                            className="flex-1 h-12 bg-black text-white font-bold rounded-xl text-xs uppercase tracking-wider hover:bg-black/80 transition-all flex items-center justify-center gap-2"
                          >
                            <Save size={15} />
                            <span>Save Daily Summary Keys</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleTestWhatsApp}
                            disabled={waSendingTest || !waPhone}
                            className="flex-1 h-12 bg-primary/10 hover:bg-primary/20 text-primary font-bold rounded-xl text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                          >
                            <Send size={15} className={waSendingTest ? 'animate-pulse' : ''} />
                            <span>{waSendingTest ? 'Sending...' : 'Test Connection'}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={handleSendDailyStaysReport}
                          disabled={waSendingDaily || !waPhone}
                          className="w-full h-12 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider shadow-md shadow-emerald-600/10 transition-all flex items-center justify-center gap-2"
                        >
                          <Sparkles size={15} className={waSendingDaily ? 'animate-spin' : ''} />
                          <span>{waSendingDaily ? 'Processing Summary...' : 'Send Today\'s Report Right Now'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Educational Instructional Guides */}
                    <div className="space-y-6 bg-gray-50/70 p-6 rounded-2xl border border-black/5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-black/60 flex items-center gap-1.5">
                        <HelpCircle size={16} className="text-primary" />
                        How to Setup & Connect WhatsApp
                      </h4>

                      <div className="space-y-4 text-xs text-gray-700 leading-relaxed">
                        <p>This setup is <strong>only for your 6:00 AM daily cron summary</strong>. To configure guest booking bill auto-sending separately, open the <strong>Guest Booking Bill (WhatsApp)</strong> tab above.</p>
                        
                        <div className="space-y-3">
                          <p className="font-bold text-gray-900 border-b border-gray-200 pb-1">Option A: Connecting with Twilio (Recommended for quick setup)</p>
                          <ol className="list-decimal list-inside space-y-1.5 pl-1">
                            <li>Go to <a href="https://www.twilio.com" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">Twilio Console</a> & create a free account.</li>
                            <li>Copy your <span className="font-mono bg-white px-1 border font-semibold">Account SID</span> and <span className="font-mono bg-white px-1 border font-semibold">Auth Token</span> and paste them in the settings panel here.</li>
                            <li>Activate the **Twilio Sandbox for WhatsApp** by scanning the QR code or texting <span className="font-semibold text-emerald-700">"join [sandbox-keyword]"</span> to <span className="font-bold">+1 415 523 8886</span> on your mobile phone (<span className="font-bold">{waPhone}</span>).</li>
                            <li>Click **Save Local Keys** and then **Test Connection** to receive your first automated summary!</li>
                          </ol>
                        </div>

                        <div className="space-y-3 pt-2">
                          <p className="font-bold text-gray-900 border-b border-gray-200 pb-1">Option B: Connecting with Meta WhatsApp Cloud API</p>
                          <ol className="list-decimal list-inside space-y-1.5 pl-1">
                            <li>Go to <a href="https://developers.facebook.com" target="_blank" rel="noopener noreferrer" className="text-primary font-bold hover:underline">Meta for Developers</a> dashboard.</li>
                            <li>Add the **WhatsApp** product to your Meta application.</li>
                            <li>Copy your generated **Phone Number ID** and **System User Access Token** (generate a Permanent/Never Expire token for continuous cron support).</li>
                            <li>Paste them here, click **Save Local Keys**, and trigger a **Test Connection**.</li>
                          </ol>
                        </div>

                        <div className="pt-3 border-t border-gray-200">
                          <p className="font-bold text-gray-900 mb-1">⏰ Daily Morning Cron Automation (At 06:00 AM)</p>
                          <p className="text-black/60">
                            Once you save your credentials in the main deployment `.env`, the server exposes a secure webhook URL:
                          </p>
                          <p className="font-mono bg-white p-2 border border-gray-200 rounded mt-1.5 text-[10px] break-all select-all font-bold text-gray-800">
                            {window.location.origin}/api/cron/whatsapp-reminders
                          </p>
                          <p className="text-black/60 mt-1.5">
                            You can configure a free service like <a href="https://cron-job.org" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-bold">Cron-Job.org</a> or Google Cloud Scheduler to hit this URL every day at 06:00 AM IST to fully automate stays reporting.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        ) : activeView === 'inventory' ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-12"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Room Inventory</h2>
                <p className="text-black/40 mt-1">Manage your rooms, types, and base pricing.</p>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-12">
              <div className="lg:col-span-4">
                <div className="bg-white rounded-xl p-6 border border-slate-200 sticky top-24">
                  <h3 className="text-xl font-semibold mb-6 flex items-center gap-2">
                    <Plus className="text-primary" size={20} />
                    {editingRoom ? 'Edit Room' : 'Add New Room'}
                  </h3>
                  <form onSubmit={editingRoom ? handleUpdateRoom : handleAddRoom} className="space-y-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Room Number</label>
                      <input 
                        required
                        type="text"
                        value={(editingRoom ? editingRoom.room_number : newRoom.room_number) || ''}
                        onChange={(e) => editingRoom ? setEditingRoom({...editingRoom, room_number: e.target.value}) : setNewRoom({...newRoom, room_number: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                        placeholder="e.g. 101"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Room Type</label>
                      <select 
                        value={(editingRoom ? editingRoom.type : newRoom.type) || 'Double Bed Room'}
                        onChange={(e) => editingRoom ? setEditingRoom({...editingRoom, type: e.target.value}) : setNewRoom({...newRoom, type: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      >
                        <option>Double Bed Room</option>
                        <option>Double Bed Room (Balcony)</option>
                        <option>Four Bed Standard Room</option>
                        <option>Four Bed Deluxe Room</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Price per Day (Rs.)</label>
                      <input 
                        required
                        type="number"
                        value={(editingRoom ? editingRoom.price : newRoom.price) ?? ''}
                        onChange={(e) => editingRoom ? setEditingRoom({...editingRoom, price: parseFloat(e.target.value) || 0}) : setNewRoom({...newRoom, price: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Default Plan</label>
                      <select 
                        value={(editingRoom ? editingRoom.plan : newRoom.plan) || 'Only Room'}
                        onChange={(e) => editingRoom ? setEditingRoom({...editingRoom, plan: e.target.value}) : setNewRoom({...newRoom, plan: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      >
                        <option>Only Room</option>
                        <option>Room With Breakfast</option>
                        <option>Food Package</option>
                      </select>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Description</label>
                      <textarea 
                        value={(editingRoom ? editingRoom.description : newRoom.description) || ''}
                        onChange={(e) => editingRoom ? setEditingRoom({...editingRoom, description: e.target.value}) : setNewRoom({...newRoom, description: e.target.value})}
                        className="w-full h-24 px-4 py-3 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none resize-none"
                        placeholder="Room features..."
                      />
                    </div>
                    <div className="flex gap-3">
                      {editingRoom && (
                        <button 
                          type="button"
                          onClick={() => setEditingRoom(null)}
                          className="flex-1 h-12 bg-black/5 text-black rounded-xl font-bold hover:bg-black/10 transition-all"
                        >
                          Cancel
                        </button>
                      )}
                      <button 
                        type="submit"
                        disabled={addingRoom}
                        className="flex-[2] h-12 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover transition-all disabled:opacity-50"
                      >
                        {addingRoom ? 'Saving...' : editingRoom ? 'Update Room' : 'Add Room'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="grid md:grid-cols-2 gap-5">
                  {rooms
                    .slice()
                    .sort((a, b) => String(a.room_number).localeCompare(String(b.room_number), undefined, { numeric: true }))
                    .map(room => (
                    <motion.div 
                      key={room.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white rounded-xl overflow-hidden border border-slate-200 group hover:border-primary/60 transition-colors flex flex-col"
                    >
                      <div className="relative aspect-[16/9] bg-slate-100 overflow-hidden">
                        <RoomImage
                          roomType={room.type}
                          customUrl={room.image_url}
                          alt={`Room ${room.room_number} — ${room.type}`}
                          className="w-full h-full group-hover:scale-[1.02] transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" aria-hidden="true" />
                        <div className="absolute top-3 right-3 flex gap-1.5">
                          <button 
                            onClick={() => setEditingRoom(room)}
                            className="p-2 bg-white/95 hover:bg-white rounded-lg text-slate-700 shadow-xs transition-colors"
                            title="Edit Room"
                          >
                            <Settings size={14} />
                          </button>
                          <button 
                            onClick={() => handleDeleteRoom(room.id)}
                            className="p-2 bg-white/95 hover:bg-rose-50 rounded-lg text-rose-600 shadow-xs transition-colors"
                            title="Delete Room"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
                          <h4 className="font-mono text-xl font-semibold tracking-tight tabular-nums">
                            Room {room.room_number}
                          </h4>
                          <span className="font-mono text-sm font-semibold tabular-nums">
                            ₹{Number(room.price || 0).toLocaleString('en-IN')}/night
                          </span>
                        </div>
                      </div>
                      <div className="p-4 flex items-center justify-between gap-4 border-t border-slate-100">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">{room.type}</p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">{room.description || 'Standard room amenities'}</p>
                        </div>
                        <span className="text-xs font-medium text-slate-600 shrink-0 whitespace-nowrap">
                          {room.plan || 'Only Room'}
                        </span>
                      </div>
                      {(() => {
                        const todayIso = getLocalDateString();
                        const roomBlocks = maintenanceBlocks
                          .filter(
                            (m) =>
                              (Number(m.room_id) === Number(room.id) || String(m.room_number) === String(room.room_number)) &&
                              m.end_date > todayIso
                          )
                          .sort((a, b) => a.start_date.localeCompare(b.start_date));
                        if (roomBlocks.length === 0) return null;
                        return (
                          <div className="px-4 py-2.5 bg-rose-50/80 border-t border-rose-200/80 space-y-1.5">
                            {roomBlocks.map((blk) => (
                              <div key={blk.id} className="flex items-center justify-between gap-2 text-xs text-rose-800">
                                <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                                  <Wrench size={12} className="shrink-0 text-rose-600" />
                                  <span className="truncate">{blk.reason || 'Out of Order'}</span>
                                  <span className="font-mono text-[10px] text-rose-600 shrink-0">
                                    ({formatDateDDMMYYYY(blk.start_date)} – {formatDateDDMMYYYY(blk.end_date)})
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMaintenanceBlock(blk.id)}
                                  className="p-1 rounded hover:bg-rose-200/70 text-rose-700 shrink-0"
                                  title="Clear maintenance block"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : activeView === 'ai_chatbot' ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-8 max-w-5xl mx-auto"
          >
            {/* Quick Booking Desk Header */}
            <div className="bg-white rounded-xl p-6 border border-slate-200">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
                <div className="flex items-start gap-4">
                  <div className="w-11 h-11 bg-primary-light text-primary rounded-lg flex items-center justify-center flex-shrink-0 border border-primary/15">
                    <MessageSquare size={20} strokeWidth={1.75} />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                      Quick Booking Desk
                    </h2>
                    <p className="text-sm text-slate-500 mt-1 max-w-2xl">
                      Enter stay details in plain text (for example, <span className="font-medium text-slate-800">"Book Room 101 for Sankha Suvra Pal from 2026-08-10 to 2026-08-12 at Rs. 2000/night"</span>) to create the reservation and save its invoice automatically.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                  <button
                    onClick={() => setShowQuickForm(!showQuickForm)}
                    className={`flex-1 md:flex-none h-11 px-4 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${showQuickForm ? 'bg-primary text-white shadow-md' : 'bg-white text-gray-700 hover:bg-gray-50 border border-gray-200'}`}
                  >
                    <List size={16} />
                    <span>{showQuickForm ? 'Switch to Chat' : 'Quick Form Mode'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setAiMessages([{
                        id: Date.now().toString(),
                        sender: 'ai',
                        text: "👋 Chat reset! How can I help you with room bookings or bill generation today?",
                        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      }]);
                    }}
                    className="h-11 px-3 bg-white text-gray-500 hover:text-gray-900 rounded-xl border border-gray-200 hover:bg-gray-50 transition-all text-xs font-semibold flex items-center gap-1"
                    title="Reset Chat"
                  >
                    <RefreshCw size={15} />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                </div>
              </div>

              {/* Quick Prompt Chips */}
              <div className="mt-6 pt-6 border-t border-gray-200/60">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                  <Sparkles size={12} className="text-primary" />
                  Try 1-Click Prompt Suggestions:
                </p>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    onClick={() => handleSendAiMessage("Book Room 101 Standard for Sankha Suvra Pal, check-in 2026-08-10, check-out 2026-08-12 at Rs. 2000/night and generate bill")}
                    className="text-xs bg-white/90 hover:bg-white text-gray-800 hover:text-primary px-3.5 py-2 rounded-xl border border-gray-200 hover:border-primary/40 shadow-2xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 flex-shrink-0"
                  >
                    <span>✨ "Book Room 101 for Sankha Suvra Pal (10-12 Aug) @ 2000/night"</span>
                  </button>
                  <button
                    onClick={() => handleSendAiMessage("Create GST bill for Abhijit Patra, Deluxe Room 103, check-in 2026-08-15, check-out 2026-08-18, price 3500")}
                    className="text-xs bg-white/90 hover:bg-white text-gray-800 hover:text-primary px-3.5 py-2 rounded-xl border border-gray-200 hover:border-primary/40 shadow-2xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 flex-shrink-0"
                  >
                    <span>✨ "Create GST bill for Abhijit Patra (Room 103 @ 3500)"</span>
                  </button>
                  <button
                    onClick={() => handleSendAiMessage("View bookings for Sankha Suvra Pal")}
                    className="text-xs bg-white/90 hover:bg-white text-gray-800 hover:text-primary px-3.5 py-2 rounded-xl border border-gray-200 hover:border-primary/40 shadow-2xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 flex-shrink-0"
                  >
                    <span>🔍 "View bookings for Sankha Suvra Pal"</span>
                  </button>
                  <button
                    onClick={() => handleSendAiMessage("Check room availability for 2026-08-20 to 2026-08-22")}
                    className="text-xs bg-white/90 hover:bg-white text-gray-800 hover:text-primary px-3.5 py-2 rounded-xl border border-gray-200 hover:border-primary/40 shadow-2xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5 flex-shrink-0"
                  >
                    <span>🏨 "Check room availability for next week"</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Form Mode */}
            {showQuickForm ? (
              <div className="bg-white rounded-xl p-6 md:p-8 border border-slate-200">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
                  <h3 className="text-xl font-bold flex items-center gap-2">
                    <List className="text-primary" size={22} />
                    AI Instant Booking & Bill Generator Form
                  </h3>
                  <span className="text-xs text-gray-400">Fills all details into AI engine instantly</span>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendAiMessage(undefined, {
                      ...aiQuickForm,
                      rooms: [{
                        room_number: aiQuickForm.room_number,
                        room_type: aiQuickForm.room_type,
                        price_per_night: Number(aiQuickForm.price_per_night) || 2000
                      }]
                    });
                    setShowQuickForm(false);
                  }}
                  className="space-y-6"
                >
                  <div className="grid md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Guest Name *</label>
                      <input
                        required
                        type="text"
                        value={aiQuickForm.guest_name}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, guest_name: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-medium"
                        placeholder="e.g. Sankha Suvra Pal"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Phone Number</label>
                      <input
                        type="tel"
                        value={aiQuickForm.guest_phone}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, guest_phone: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm"
                        placeholder="e.g. 9876543210"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">GST Number (Optional)</label>
                      <input
                        type="text"
                        value={aiQuickForm.guest_gst}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, guest_gst: e.target.value, bill_type: e.target.value ? 'GST' : aiQuickForm.bill_type})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm uppercase font-mono"
                        placeholder="e.g. 19ABCDE1234F1Z5"
                      />
                    </div>
                  </div>

                  <div className="grid md:grid-cols-4 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Check-In Date *</label>
                      <input
                        required
                        type="date"
                        value={aiQuickForm.check_in}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, check_in: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-medium"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Check-Out Date *</label>
                      <input
                        required
                        type="date"
                        value={aiQuickForm.check_out}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, check_out: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-medium"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Room Number *</label>
                      <input
                        required
                        type="text"
                        value={aiQuickForm.room_number}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, room_number: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-medium"
                        placeholder="e.g. 101"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Price/Night (Rs) *</label>
                      <input
                        required
                        type="number"
                        value={aiQuickForm.price_per_night}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, price_per_night: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-bold text-primary"
                        placeholder="2000"
                      />
                    </div>
                  </div>

                  <div className="grid md:grid-cols-3 gap-4 pt-2">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Bill Type</label>
                      <select
                        value={aiQuickForm.bill_type}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, bill_type: e.target.value as any})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm font-semibold"
                      >
                        <option value="GST">GST Bill (5% Tax)</option>
                        <option value="Normal">Normal Bill (0% Tax)</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-600 uppercase tracking-wider">Advance Paid (Rs)</label>
                      <input
                        type="number"
                        value={aiQuickForm.advance_payment}
                        onChange={(e) => setAiQuickForm({...aiQuickForm, advance_payment: e.target.value})}
                        className="w-full h-11 px-4 bg-gray-50 rounded-xl border border-gray-200 focus:bg-white focus:border-primary outline-none transition-all text-sm"
                        placeholder="0"
                      />
                    </div>
                  </div>

                  <div className="pt-4 flex gap-4">
                    <button
                      type="button"
                      onClick={() => setShowQuickForm(false)}
                      className="flex-1 h-12 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all text-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={aiLoading}
                      className="flex-[2] h-12 bg-primary hover:bg-primary-hover text-white rounded-xl font-bold shadow-lg shadow-primary/20 transition-all text-sm flex items-center justify-center gap-2"
                    >
                      <Sparkles size={18} />
                      <span>{aiLoading ? 'Auto-Generating...' : 'Generate Booking & Bill Now'}</span>
                    </button>
                  </div>
                </form>
              </div>
            ) : null}

            {/* Chat Container */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col h-[600px]">
              {/* Chat Messages */}
              <div className="flex-1 p-6 overflow-y-auto space-y-6 bg-gray-50/50">
                {aiMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-2 mb-1 px-1">
                      {msg.sender === 'ai' ? (
                        <span className="text-xs font-bold text-primary flex items-center gap-1">
                          <Sparkles size={12} /> Golden Peacock AI Assistant
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-gray-500">You</span>
                      )}
                      <span className="text-[10px] text-gray-400">{msg.timestamp}</span>
                    </div>

                    <div
                      className={`max-w-2xl rounded-2xl p-4 shadow-2xs text-sm leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-primary text-white rounded-tr-none'
                          : 'bg-white text-gray-800 border border-gray-200 rounded-tl-none'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>

                      {/* Render Confirmation Card if Booking + Bill created */}
                      {msg.billDetails && msg.bookingDetails && (
                        <div className="mt-4 pt-4 border-t border-gray-100 bg-emerald-50/80 rounded-xl p-4 border border-emerald-200 text-gray-900 space-y-3">
                          <div className="flex items-center justify-between border-b border-emerald-200/60 pb-2">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                              <CheckCircle2 size={16} className="text-emerald-600" />
                              Generated Bill & Booking Record
                            </span>
                            <span className="font-mono text-xs font-bold bg-emerald-200/60 text-emerald-900 px-2.5 py-0.5 rounded-full">
                              {msg.billDetails.invoice_id}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-3 text-xs">
                            <div>
                              <p className="text-gray-500 font-medium">Guest Name:</p>
                              <p className="font-bold text-gray-900">{msg.bookingDetails.guest_name}</p>
                            </div>
                            <div>
                              <p className="text-gray-500 font-medium">Booking Reference:</p>
                              <p className="font-mono font-bold text-gray-900">{msg.bookingDetails.booking_id}</p>
                            </div>
                            <div>
                              <p className="text-gray-500 font-medium">Check-In - Check-Out:</p>
                              <p className="font-semibold text-gray-900">
                                {formatDateDDMMYYYY(msg.bookingDetails.check_in)} to {formatDateDDMMYYYY(msg.bookingDetails.check_out)} ({msg.bookingDetails.nights} Night{msg.bookingDetails.nights > 1 ? 's' : ''})
                              </p>
                            </div>
                            <div>
                              <p className="text-gray-500 font-medium">Total Bill Amount:</p>
                              <p className="font-extrabold text-primary text-sm">
                                Rs. {msg.billDetails.total_amount?.toLocaleString('en-IN')}
                              </p>
                            </div>
                          </div>

                          <div className="pt-2 border-t border-emerald-200/60 flex items-center gap-2 flex-wrap">
                            <button
                              onClick={() => {
                                setSearchQuery(msg.bookingDetails.guest_name);
                                setActiveView('bookings');
                              }}
                              className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-900 rounded-lg text-xs font-bold border border-emerald-300 shadow-2xs transition-all flex items-center gap-1"
                            >
                              <ExternalLink size={12} />
                              View in View Bookings
                            </button>
                            <button
                              onClick={() => {
                                setSearchQuery(msg.billDetails.invoice_id);
                                setActiveView('all_bills');
                              }}
                              className="px-3 py-1.5 bg-white hover:bg-emerald-100 text-emerald-900 rounded-lg text-xs font-bold border border-emerald-300 shadow-2xs transition-all flex items-center gap-1"
                            >
                              <FileText size={12} />
                              View in All Bills
                            </button>
                            <button
                              onClick={() => downloadBillFromHistory(msg.billDetails)}
                              className="px-3 py-1.5 bg-primary text-white hover:bg-primary-hover rounded-lg text-xs font-bold shadow-2xs transition-all flex items-center gap-1"
                            >
                              <Download size={12} />
                              Download Bill PDF
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Render Bookings List if query resulted in search */}
                      {msg.bookingsList && msg.bookingsList.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
                          <p className="text-xs font-bold text-gray-700">Matching Bookings in View Bookings:</p>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto">
                            {msg.bookingsList.map((bk: any) => (
                              <div key={bk.id} className="bg-gray-50 p-2.5 rounded-xl border border-gray-200 text-xs flex items-center justify-between">
                                <div>
                                  <p className="font-bold text-gray-900">{bk.guest_name} (Room {bk.room_number || 'N/A'})</p>
                                  <p className="text-gray-500">{bk.check_in} to {bk.check_out} | {bk.booking_id}</p>
                                </div>
                                <button
                                  onClick={() => {
                                    setSearchQuery(bk.guest_name);
                                    setActiveView('bookings');
                                  }}
                                  className="px-2.5 py-1 bg-primary text-white text-[11px] font-bold rounded-lg hover:bg-primary-hover"
                                >
                                  View
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {aiLoading && (
                  <div className="flex items-center gap-3 p-4 bg-white rounded-2xl border border-gray-200 max-w-sm shadow-2xs">
                    <Sparkles size={18} className="animate-spin text-primary" />
                    <span className="text-xs font-medium text-gray-600">Golden Peacock AI is parsing stay details & generating bill...</span>
                  </div>
                )}
              </div>

              {/* Chat Input Bar */}
              <div className="p-4 bg-white border-t border-gray-200">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendAiMessage();
                  }}
                  className="flex items-center gap-3"
                >
                  <input
                    type="text"
                    value={aiInputText}
                    onChange={(e) => setAiInputText(e.target.value)}
                    disabled={aiLoading}
                    placeholder="Type stay details e.g., 'Book Room 101 for Sankha Suvra Pal from 2026-08-10 to 2026-08-12 at 2000/night'"
                    className="flex-1 h-12 px-4 bg-gray-50 rounded-2xl border border-gray-200 focus:bg-white focus:border-primary outline-none text-sm transition-all placeholder:text-gray-400"
                  />
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    disabled={aiLoading}
                    className={`h-12 w-12 rounded-2xl border transition-all flex items-center justify-center flex-shrink-0 ${isListening ? 'bg-red-500 text-white animate-pulse border-red-600' : 'bg-gray-50 text-gray-600 hover:bg-gray-100 border-gray-200'}`}
                    title={isListening ? "Listening... Speak now" : "Voice Input (Speak your stay details)"}
                  >
                    <Mic size={18} />
                  </button>
                  <button
                    type="submit"
                    disabled={aiLoading || !aiInputText.trim()}
                    className="h-12 px-6 bg-primary hover:bg-primary-hover disabled:opacity-40 text-white font-bold rounded-2xl shadow-md transition-all flex items-center gap-2"
                  >
                    <Send size={18} />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        ) : null}
      </main>

      {/* Booking Review Modal */}
      <AnimatePresence>
        {showManualBill && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
              exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setShowManualBill(false)}
              className="absolute inset-0 bg-slate-900/55"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="relative w-full max-w-2xl bg-white rounded-[32px] overflow-hidden shadow-2xl"
            >
              <div className="p-8 max-h-[90vh] overflow-y-auto no-scrollbar">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-bold flex items-center gap-3">
                    <FileText className="text-primary" size={24} />
                    Create Manual Bill
                  </h2>
                  <button 
                    onClick={() => setShowManualBill(false)}
                    className="p-2 hover:bg-black/5 rounded-full transition-all"
                  >
                    <X size={20} />
                  </button>
                </div>

                <div className="space-y-6">
                  {/* Pre-calculated Invoice ID & Month Selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-widest text-primary">Invoice Number</div>
                        <div className="text-base font-mono font-bold text-black">{manualInvoiceId || 'Calculating...'}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] font-bold uppercase tracking-widest text-black/40">Status</div>
                        <div className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-0.5 rounded-full inline-block">Sequential</div>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-black/5 border border-black/5 flex flex-col justify-center">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-1">Select Billing Month (Back-date)</label>
                      <input 
                        type="month"
                        value={manualBillData.bill_date ? manualBillData.bill_date.slice(0, 7) : getLocalDateString().slice(0, 7)}
                        onChange={(e) => {
                          const m = e.target.value; // YYYY-MM
                          if (m) {
                            setManualBillData({
                              ...manualBillData, 
                              bill_date: `${m}-01`,
                              check_in: `${m}-01`,
                              check_out: `${m}-02`
                            });
                          }
                        }}
                        className="w-full h-10 px-3 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none font-semibold text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Guest GST Number</label>
                      <div className="relative">
                        <input 
                          type="text"
                          placeholder="15-digit GSTIN"
                          value={manualBillData.guest_gst}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            setManualBillData({...manualBillData, guest_gst: val});
                            if (val.length === 15) fetchGSTDetails(val);
                          }}
                          className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-2">
                          {fetchingGST && (
                            <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                          )}
                          <button
                            type="button"
                            onClick={() => window.open(`https://services.gst.gov.in/services/searchtp?gstin=${manualBillData.guest_gst}`, '_blank')}
                            className="p-2 hover:bg-black/5 rounded-lg text-black/30 hover:text-primary transition-all"
                            title="Verify on Official GST Portal"
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </div>
                      {fetchingAI && (
                        <p className="text-[10px] text-primary font-medium mt-1 flex items-center gap-1 animate-pulse">
                          <Sparkles size={10} /> Searching with AI...
                        </p>
                      )}
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Guest Name</label>
                      <input 
                        type="text"
                        value={manualBillData.guest_name}
                        onChange={(e) => setManualBillData({...manualBillData, guest_name: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Guest Address</label>
                    <input 
                      type="text"
                      value={manualBillData.guest_address}
                      onChange={(e) => setManualBillData({...manualBillData, guest_address: e.target.value})}
                      className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                    />
                  </div>

                  {/* Corporate/Company Details Option */}
                  <div className="p-4 rounded-2xl bg-black/5 border border-black/5 space-y-4">
                    <div className="flex items-center gap-3">
                      <input 
                        type="checkbox"
                        id="corporate_billing"
                        checked={manualBillData.show_company}
                        onChange={(e) => setManualBillData({...manualBillData, show_company: e.target.checked})}
                        className="w-5 h-5 rounded border-black/10 text-primary focus:ring-primary"
                      />
                      <label htmlFor="corporate_billing" className="text-sm font-bold text-black/70 cursor-pointer flex items-center gap-1">
                        Corporate / Company Billing Details (Optional)
                      </label>
                    </div>

                    {manualBillData.show_company && (
                      <div className="grid grid-cols-2 gap-4 pt-2 border-t border-black/5">
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Company Name</label>
                          <input 
                            type="text"
                            placeholder="e.g. Acme Corporation"
                            value={manualBillData.company_name}
                            onChange={(e) => setManualBillData({...manualBillData, company_name: e.target.value})}
                            className="w-full h-12 px-4 rounded-xl bg-white border-transparent focus:border-primary focus:ring-0 transition-all outline-none"
                          />
                        </div>
                        <div className="space-y-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Company Address</label>
                          <input 
                            type="text"
                            placeholder="e.g. 101 Corporate Blvd, New Delhi"
                            value={manualBillData.company_address}
                            onChange={(e) => setManualBillData({...manualBillData, company_address: e.target.value})}
                            className="w-full h-12 px-4 rounded-xl bg-white border-transparent focus:border-primary focus:ring-0 transition-all outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Phone Number</label>
                      <div className="relative">
                        <input 
                          type="text"
                          placeholder="e.g. 9876543210"
                          value={manualBillData.guest_phone}
                          onChange={(e) => setManualBillData({...manualBillData, guest_phone: e.target.value})}
                          className="w-full h-12 px-4 pr-10 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                        />
                        {manualPhoneLookupLoading && (
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Email Address</label>
                      <input 
                        type="email"
                        value={manualBillData.guest_email}
                        onChange={(e) => setManualBillData({...manualBillData, guest_email: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                  </div>
                  {manualPhoneLookupResult?.found && manualPhoneLookupResult.guest && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-emerald-950">{manualPhoneLookupResult.guest.guest_name}</span>
                        <span className="text-emerald-800 ml-2">
                          Last stayed: {formatShortDateDMY(manualPhoneLookupResult.guest.last_check_in)} → {formatShortDateDMY(manualPhoneLookupResult.guest.last_check_out)}
                          {Number(manualPhoneLookupResult.guest.last_room_rate) > 0 && ` · Rs. ${manualPhoneLookupResult.guest.last_room_rate}/n`}
                        </span>
                      </div>
                      {Number(manualPhoneLookupResult.guest.last_room_rate) > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const rate = Number(manualPhoneLookupResult.guest.last_room_rate);
                            setManualBillData((prev) => ({
                              ...prev,
                              rooms: prev.rooms.map((r) => ({ ...r, room_price: rate }))
                            }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold hover:bg-emerald-800 transition-colors"
                        >
                          Apply Rs. {manualPhoneLookupResult.guest.last_room_rate}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Check-in Date</label>
                      <input 
                        type="date"
                        value={manualBillData.check_in}
                        onChange={(e) => setManualBillData({...manualBillData, check_in: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Check-out Date</label>
                      <input 
                        type="date"
                        value={manualBillData.check_out}
                        onChange={(e) => setManualBillData({...manualBillData, check_out: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-primary">Bill Date</label>
                      <input 
                        type="date"
                        value={manualBillData.bill_date}
                        onChange={(e) => setManualBillData({...manualBillData, bill_date: e.target.value})}
                        className="w-full h-12 px-4 rounded-xl bg-primary/5 border-primary/20 focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none font-bold text-primary"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Rooms & Prices</label>
                      <button 
                        onClick={() => setManualBillData({
                          ...manualBillData, 
                          rooms: [...manualBillData.rooms, { room_number: '', room_type: '', room_price: 0, ac_type: 'Non-AC', geyser_type: 'Non Geyser' }]
                        })}
                        className="text-xs font-bold text-primary flex items-center gap-1 hover:underline"
                      >
                        <Plus size={14} /> Add Room
                      </button>
                    </div>
                    {manualBillData.rooms.map((room, index) => (
                      <div key={index} className="p-5 rounded-2xl bg-black/5 border border-black/5 space-y-4 relative">
                        <div className="flex justify-between items-center pb-2 border-b border-black/5">
                          <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-0.5 rounded-md">
                            Room #{index + 1}
                          </span>
                          {manualBillData.rooms.length > 1 && (
                            <button 
                              onClick={() => {
                                const newRooms = manualBillData.rooms.filter((_, i) => i !== index);
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="p-1 text-black/40 hover:text-red-500 transition-all flex items-center gap-1 text-xs font-bold"
                            >
                              <X size={14} /> Remove Room
                            </button>
                          )}
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Room No</label>
                            <input 
                              type="text"
                              placeholder="e.g. 101"
                              value={room.room_number}
                              onChange={(e) => {
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].room_number = e.target.value;
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none text-sm"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Room Type</label>
                            <input 
                              type="text"
                              placeholder="e.g. Deluxe Room"
                              value={room.room_type}
                              onChange={(e) => {
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].room_type = e.target.value;
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none text-sm"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 font-semibold">Base Price (Per Night)</label>
                            <input 
                              type="number"
                              placeholder="Base rate"
                              value={room.room_price || ''}
                              onChange={(e) => {
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].room_price = parseFloat(e.target.value) || 0;
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none text-sm"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40 font-semibold text-primary">Total Fare (Incl. GST)</label>
                            <input 
                              type="number"
                              placeholder="Enter total fare"
                              onChange={(e) => {
                                const totalFare = parseFloat(e.target.value) || 0;
                                let basePrice = totalFare;
                                if (totalFare >= 8850) basePrice = totalFare / 1.18;
                                else if (totalFare >= 1050) basePrice = totalFare / 1.05;
                                
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].room_price = parseFloat(basePrice.toFixed(2));
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-primary/20 focus:border-primary focus:ring-0 transition-all outline-none text-sm font-semibold"
                            />
                          </div>
                        </div>

                        {/* AC and Geyser Options */}
                        <div className="grid grid-cols-2 gap-4 pt-1 border-t border-black/5">
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">AC Option</label>
                            <select
                              value={room.ac_type || 'Non-AC'}
                              onChange={(e) => {
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].ac_type = e.target.value as any;
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none text-sm font-semibold text-slate-800"
                            >
                              <option value="AC">AC</option>
                              <option value="Non-AC">Non-AC</option>
                            </select>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Geyser Option</label>
                            <select
                              value={room.geyser_type || 'Non Geyser'}
                              onChange={(e) => {
                                const newRooms = [...manualBillData.rooms];
                                newRooms[index].geyser_type = e.target.value as any;
                                setManualBillData({...manualBillData, rooms: newRooms});
                              }}
                              className="w-full h-11 px-3.5 rounded-xl bg-white border border-black/10 focus:border-primary focus:ring-0 transition-all outline-none text-sm font-semibold text-slate-800"
                            >
                              <option value="Geyser">Geyser</option>
                              <option value="Non Geyser">Non Geyser</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-3 pt-4">
                    <div className="flex gap-3">
                      <button 
                        onClick={() => {
                          const bookingId = manualBookingId || `MANUAL-${Date.now()}`;
                          const mockBookings: any[] = manualBillData.rooms.map((room, idx) => ({
                            id: Date.now() + idx,
                            booking_id: bookingId,
                            invoice_id: manualInvoiceId || undefined,
                            guest_name: manualBillData.guest_name,
                            guest_phone: manualBillData.guest_phone,
                            guest_email: manualBillData.guest_email,
                            guest_address: manualBillData.guest_address,
                            guest_gst: manualBillData.guest_gst,
                            company_name: manualBillData.show_company ? manualBillData.company_name : undefined,
                            company_address: manualBillData.show_company ? manualBillData.company_address : undefined,
                            room_number: room.room_number,
                            room_type: room.room_type,
                            room_price: room.room_price,
                            ac_type: room.ac_type || 'Non-AC',
                            geyser_type: room.geyser_type || 'Non Geyser',
                            check_in: manualBillData.check_in,
                            check_out: manualBillData.check_out,
                            dsda_charge: 0,
                            advance_payment: 0,
                            adults: 1,
                            children: 0
                          }));
                          downloadReceiptForBooking(mockBookings[0], false, mockBookings, false, false, manualBillData.bill_date);
                          alert("Manual Normal Bill saved to Guest Bills under Billing Desk & downloaded.");
                          const nextId = `MANUAL-${Date.now()}`;
                          setManualBookingId(nextId);
                          setManualInvoiceId(getInvoiceId({ booking_id: nextId, check_in: manualBillData.check_in, check_out: manualBillData.check_out }, manualBillData.bill_date));
                          fetchBills();
                        }}
                        className={`flex-1 h-14 bg-black/5 text-black rounded-2xl font-bold hover:bg-black/10 transition-all items-center justify-center gap-2 ${manualBillScope === 'gst' ? 'hidden' : 'flex'}`}
                      >
                        <Printer size={20} />
                        Save & Print Normal
                      </button>
                      <button 
                        onClick={() => {
                          const bookingId = manualBookingId || `MANUAL-${Date.now()}`;
                          const mockBookings: any[] = manualBillData.rooms.map((room, idx) => ({
                            id: Date.now() + idx,
                            booking_id: bookingId,
                            invoice_id: manualInvoiceId || undefined,
                            guest_name: manualBillData.guest_name,
                            guest_phone: manualBillData.guest_phone,
                            guest_email: manualBillData.guest_email,
                            guest_address: manualBillData.guest_address,
                            guest_gst: manualBillData.guest_gst,
                            company_name: manualBillData.show_company ? manualBillData.company_name : undefined,
                            company_address: manualBillData.show_company ? manualBillData.company_address : undefined,
                            room_number: room.room_number,
                            room_type: room.room_type,
                            room_price: room.room_price,
                            ac_type: room.ac_type || 'Non-AC',
                            geyser_type: room.geyser_type || 'Non Geyser',
                            check_in: manualBillData.check_in,
                            check_out: manualBillData.check_out,
                            dsda_charge: 0,
                            advance_payment: 0,
                            adults: 1,
                            children: 0
                          }));
                          generateGSTBillPDF(mockBookings[0], false, mockBookings, false, false, manualBillData.bill_date);
                          alert("Manual GST Bill saved to Invoices & Reports & downloaded.");
                          const nextId = `MANUAL-${Date.now()}`;
                          setManualBookingId(nextId);
                          setManualInvoiceId(getInvoiceId({ booking_id: nextId, check_in: manualBillData.check_in, check_out: manualBillData.check_out }, manualBillData.bill_date));
                          fetchBills();
                        }}
                        className={`flex-1 h-14 bg-primary text-white rounded-2xl font-bold hover:bg-primary-hover transition-all items-center justify-center gap-2 shadow-lg shadow-primary/20 ${manualBillScope === 'normal' ? 'hidden' : 'flex'}`}
                      >
                        <FileText size={20} />
                        Save & Print GST
                      </button>
                    </div>

                    <div className="flex gap-3">
                      <button 
                        onClick={() => {
                          const bookingId = manualBookingId || `MANUAL-${Date.now()}`;
                          const mockBookings: any[] = manualBillData.rooms.map((room, idx) => ({
                            id: Date.now() + idx,
                            booking_id: bookingId,
                            invoice_id: manualInvoiceId || undefined,
                            guest_name: manualBillData.guest_name,
                            guest_phone: manualBillData.guest_phone,
                            guest_email: manualBillData.guest_email,
                            guest_address: manualBillData.guest_address,
                            guest_gst: manualBillData.guest_gst,
                            company_name: manualBillData.show_company ? manualBillData.company_name : undefined,
                            company_address: manualBillData.show_company ? manualBillData.company_address : undefined,
                            room_number: room.room_number,
                            room_type: room.room_type,
                            room_price: room.room_price,
                            check_in: manualBillData.check_in,
                            check_out: manualBillData.check_out,
                            dsda_charge: 0,
                            advance_payment: 0,
                            adults: 1,
                            children: 0
                          }));
                          downloadReceiptForBooking(mockBookings[0], false, mockBookings, false, true, manualBillData.bill_date);
                          alert("Manual Normal Bill saved to Guest Bills under Billing Desk (without download).");
                          const nextId = `MANUAL-${Date.now()}`;
                          setManualBookingId(nextId);
                          setManualInvoiceId(getInvoiceId({ booking_id: nextId, check_in: manualBillData.check_in, check_out: manualBillData.check_out }, manualBillData.bill_date));
                          fetchBills();
                        }}
                        className={`flex-1 h-12 bg-black/5 text-black/70 rounded-xl font-semibold hover:bg-black/10 transition-all items-center justify-center gap-2 text-sm ${manualBillScope === 'gst' ? 'hidden' : 'flex'}`}
                      >
                        Save Normal (No Download)
                      </button>
                      <button 
                        onClick={() => {
                          const bookingId = manualBookingId || `MANUAL-${Date.now()}`;
                          const mockBookings: any[] = manualBillData.rooms.map((room, idx) => ({
                            id: Date.now() + idx,
                            booking_id: bookingId,
                            invoice_id: manualInvoiceId || undefined,
                            guest_name: manualBillData.guest_name,
                            guest_phone: manualBillData.guest_phone,
                            guest_email: manualBillData.guest_email,
                            guest_address: manualBillData.guest_address,
                            guest_gst: manualBillData.guest_gst,
                            company_name: manualBillData.show_company ? manualBillData.company_name : undefined,
                            company_address: manualBillData.show_company ? manualBillData.company_address : undefined,
                            room_number: room.room_number,
                            room_type: room.room_type,
                            room_price: room.room_price,
                            check_in: manualBillData.check_in,
                            check_out: manualBillData.check_out,
                            dsda_charge: 0,
                            advance_payment: 0,
                            adults: 1,
                            children: 0
                          }));
                          generateGSTBillPDF(mockBookings[0], false, mockBookings, false, true, manualBillData.bill_date);
                          alert("Manual GST Bill saved to Invoices & Reports (without download).");
                          const nextId = `MANUAL-${Date.now()}`;
                          setManualBookingId(nextId);
                          setManualInvoiceId(getInvoiceId({ booking_id: nextId, check_in: manualBillData.check_in, check_out: manualBillData.check_out }, manualBillData.bill_date));
                          fetchBills();
                        }}
                        className={`flex-1 h-12 bg-primary/10 text-primary rounded-xl font-semibold hover:bg-primary/20 transition-all items-center justify-center gap-2 text-sm ${manualBillScope === 'normal' ? 'hidden' : 'flex'}`}
                      >
                        Save GST (No Download)
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showReview && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
              exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setShowReview(false)}
              className="absolute inset-0 bg-slate-900/55"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
            >
              <div className="bg-primary p-8 text-white">
                <h3 className="text-2xl font-bold">Review Your Booking</h3>
                <p className="text-white/80 opacity-80 mt-1">Please confirm the details below before finalizing your reservation.</p>
              </div>
              
              <div className="p-8 space-y-8 max-h-[70vh] overflow-y-auto">
                <div className="grid md:grid-cols-2 gap-8">
                  <div className="space-y-6">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-2">Guest Information</p>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-primary-light text-primary-text flex items-center justify-center font-bold">
                          {guestName.charAt(0)}
                        </div>
                        <div>
                          <p className="font-bold text-lg">{guestName}</p>
                          <p className="text-sm text-black/40">{guestEmail} • {guestPhone}</p>
                          <p className="text-sm text-black/40">{(() => {
                            const totals = getBatchGuestTotals(selectedRoomIds);
                            return `${totals.adults} ${totals.adults === 1 ? 'Adult' : 'Adults'}, ${totals.children} ${totals.children === 1 ? 'Child' : 'Children'}`;
                          })()}</p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-2">Stay Details</p>
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 text-sm">
                          <Calendar className="text-primary" size={16} />
                          <span className="font-medium">{checkIn} to {checkOut}</span>
                          <span className="px-2 py-0.5 bg-black/5 rounded text-[10px] font-bold uppercase">{calculateNights(checkIn, checkOut)} Days</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm">
                          <Clock className="text-primary" size={16} />
                          <span className="font-medium">Check-in: 10:30 AM | Check-out: {formatTime12Hour(departureTime, '09:30 AM')}</span>
                        </div>
                        <div className="flex items-center gap-3 text-sm">
                          <Filter className="text-primary" size={16} />
                          <span className="font-medium">Selected Plan: {selectedPlan}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-black/40 mb-2">Selected Rooms</p>
                      <div className="space-y-2">
                        {rooms.filter(r => selectedRoomIds.includes(r.id)).map(room => {
                          const rg = getRoomGuestCount(room.id);
                          const sharedNum = parseFloat(sameRateValue);
                          const rate = sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0
                            ? sharedNum
                            : (customPrices[room.id] ?? room.price);
                          return (
                            <div key={room.id} className="flex items-center justify-between p-3 bg-black/[0.02] rounded-xl border border-black/5">
                              <div>
                                <p className="text-sm font-bold">Room {room.room_number}</p>
                                <p className="text-[10px] text-black/50">
                                  {room.type} • {roomAcTypes[room.id] || 'Non-AC'} • {rg.adults}A{rg.children > 0 ? ` ${rg.children}C` : ''} • Rs. {rate}/n
                                </p>
                              </div>
                              <p className="text-sm font-bold">Rs. {rate * calculateNights(checkIn, checkOut)}</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {(() => {
                  const nightsCount = calculateNights(checkIn, checkOut);
                  const sharedNum = parseFloat(sameRateValue);
                  const totalDue = rooms
                    .filter(r => selectedRoomIds.includes(r.id))
                    .reduce((acc, curr) => {
                      const rate = sameRateEnabled && Number.isFinite(sharedNum) && sharedNum > 0
                        ? sharedNum
                        : (customPrices[curr.id] ?? curr.price);
                      return acc + rate * nightsCount;
                    }, 0);
                  return (
                    <div className="pt-8 border-t border-black/5 flex justify-between items-end">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-black/40">Total Amount Due</p>
                        <div className="flex flex-col">
                          <p className="text-4xl font-bold text-primary">
                            Rs. {totalDue}
                          </p>
                          {parseFloat(advancePayment) > 0 && (
                            <p className="text-[10px] text-emerald-600 font-bold mt-1">Advance Payment: Rs. {advancePayment}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right text-[10px] text-black/30">
                        <p>Balance to pay: Rs. {totalDue - parseFloat(advancePayment || '0')}</p>
                        <p>Prices include all applicable taxes</p>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="px-8 pt-4 bg-black/[0.02] border-t border-black/5">
                <label className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={sendBillOnWhatsApp}
                    onChange={(e) => setSendBillOnWhatsApp(e.target.checked)}
                    className="w-4 h-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <MessageSquare size={15} className="text-emerald-700 shrink-0" />
                  <span className="text-xs font-semibold text-emerald-950">
                    Send bill automatically to guest&apos;s WhatsApp{guestPhone ? ` (${guestPhone})` : ''}
                  </span>
                </label>
              </div>

              <div className="p-8 pt-4 bg-black/[0.02] flex gap-4">
                <button
                  onClick={() => setShowReview(false)}
                  className="flex-1 h-14 bg-white border border-black/10 text-black rounded-2xl font-bold hover:bg-white/80 transition-all"
                >
                  Back to Edit
                </button>
                <button
                  onClick={handleBooking}
                  disabled={loading}
                  className="flex-[2] h-14 bg-primary text-white rounded-2xl font-bold hover:bg-primary-hover transition-all shadow-lg shadow-primary-light flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? 'Processing...' : 'Finalize Reservation'}
                  {!loading && <CheckCircle2 size={20} />}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white/60">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-2.5 text-slate-500">
            {hotelSettings.logo_url ? (
              <img src={hotelSettings.logo_url} alt="Logo" className="w-5 h-5 object-cover rounded" referrerPolicy="no-referrer" />
            ) : (
              <Hotel size={15} />
            )}
            <span className="text-xs font-medium">© {new Date().getFullYear()} {hotelSettings.hotel_name || 'Golden Peacock'} Property Management System</span>
          </div>
          {hotelSettings.contact_info && (
            <p className="text-xs text-slate-400">{hotelSettings.contact_info}</p>
          )}
        </div>
      </footer>
      </div>{/* End Right Workspace Column */}
      {/* Edit Booking Modal */}
      <AnimatePresence>
        {editingBooking && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
            <motion.div
              initial={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              animate={{ opacity: 1, backdropFilter: 'blur(8px)' }}
              exit={{ opacity: 0, backdropFilter: 'blur(0px)' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={() => setEditingBooking(null)}
              className="absolute inset-0 bg-slate-900/55"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
              className="relative w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200"
            >
              <div className="bg-primary p-5 text-white shrink-0">
                <h3 className="text-lg font-bold">Change Booking Details</h3>
                <p className="text-white/80 text-xs mt-0.5">
                  Update guest info, stay dates, and room amenities (AC / Geyser) for this booking.
                </p>
              </div>
              
              <form onSubmit={handleUpdateBooking} className="p-5 space-y-4 overflow-y-auto pms-scroll">
                {editBookingError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {editBookingError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Guest Name</label>
                  <input 
                    required
                    type="text"
                    value={editGuestName}
                    onChange={(e) => setEditGuestName(e.target.value)}
                    className="w-full h-11 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Phone Number</label>
                    <input 
                      required
                      type="text"
                      value={editGuestPhone}
                      onChange={(e) => setEditGuestPhone(e.target.value)}
                      className="w-full h-11 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none text-sm font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-black/40">Email Address</label>
                    <input 
                      type="email"
                      placeholder="Optional"
                      value={editGuestEmail}
                      onChange={(e) => setEditGuestEmail(e.target.value)}
                      className="w-full h-11 px-4 rounded-xl bg-black/5 border-transparent focus:bg-white focus:border-primary focus:ring-0 transition-all outline-none text-sm"
                    />
                  </div>
                </div>

                {/* Stay Dates */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600">Stay Dates</span>
                    {editCheckIn && editCheckOut && editCheckOut > editCheckIn && (
                      <span className="text-[11px] font-mono font-semibold text-primary tabular-nums">
                        {calculateNights(editCheckIn, editCheckOut)}{' '}
                        {calculateNights(editCheckIn, editCheckOut) === 1 ? 'night' : 'nights'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-500">Check-in Date</label>
                      <input
                        required
                        type="date"
                        value={editCheckIn}
                        onChange={(e) => setEditCheckIn(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary focus:ring-0 outline-none text-sm font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-500">Check-out Date</label>
                      <input
                        required
                        type="date"
                        min={editCheckIn || undefined}
                        value={editCheckOut}
                        onChange={(e) => setEditCheckOut(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg bg-white border border-slate-200 focus:border-primary focus:ring-0 outline-none text-sm font-mono"
                      />
                    </div>
                  </div>
                </div>

                {/* Per-room AC / Non-AC & Geyser / Non Geyser */}
                {(() => {
                  const groupRows = allBookings.filter(
                    b =>
                      b.status === 'confirmed' &&
                      (b.booking_id || String(b.id)) === (editingBooking.booking_id || String(editingBooking.id))
                  );
                  const activeRows = groupRows.length > 0 ? groupRows : [editingBooking];
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-slate-600">
                          Room Amenities ({activeRows.length} {activeRows.length === 1 ? 'room' : 'rooms'})
                        </label>
                        {activeRows.length > 1 && (
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                const next = { ...editRoomAmenities };
                                activeRows.forEach(r => {
                                  next[r.id] = { ...(next[r.id] || { ac_type: 'Non-AC', geyser_type: 'Non Geyser' }), ac_type: 'AC' };
                                });
                                setEditRoomAmenities(next);
                              }}
                              className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200"
                            >
                              All AC
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const next = { ...editRoomAmenities };
                                activeRows.forEach(r => {
                                  next[r.id] = { ...(next[r.id] || { ac_type: 'Non-AC', geyser_type: 'Non Geyser' }), geyser_type: 'Geyser' };
                                });
                                setEditRoomAmenities(next);
                              }}
                              className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200"
                            >
                              All Geyser
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="space-y-2 max-h-48 overflow-y-auto pms-scroll pr-0.5">
                        {activeRows.map(r => {
                          const current = editRoomAmenities[r.id] || {
                            ac_type: (r as any).ac_type === 'AC' ? 'AC' : 'Non-AC',
                            geyser_type: (r as any).geyser_type === 'Geyser' ? 'Geyser' : 'Non Geyser',
                          };
                          const currentRoomId = editRoomAssignments[r.id] ?? r.room_id;
                          return (
                            <div
                              key={r.id}
                              className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-900">
                                  Room #{r.room_number} · {r.room_type}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Change Room:
                                  </label>
                                  <select
                                    value={currentRoomId}
                                    onChange={(e) => {
                                      const nextId = Number(e.target.value);
                                      setEditRoomAssignments(prev => ({ ...prev, [r.id]: nextId }));
                                    }}
                                    className="h-8 px-2 rounded-lg bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                                  >
                                    {rooms.map(rm => (
                                      <option key={rm.id} value={rm.id}>
                                        Room #{rm.room_number} ({rm.type} - ₹{rm.price}/n)
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                <div className="space-y-1">
                                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Nightly Fare (₹)</label>
                                  <input
                                    type="number"
                                    value={editRoomPrices[r.id] ?? r.room_price}
                                    onChange={(e) => {
                                      const val = Number(e.target.value) || 0;
                                      setEditRoomPrices(prev => ({ ...prev, [r.id]: val }));
                                    }}
                                    className="w-full h-8 px-2 rounded-lg bg-slate-50 border border-slate-300 text-xs font-semibold text-slate-800 outline-none focus:border-primary"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-2 col-span-2">
                                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100">
                                    {(['AC', 'Non-AC'] as const).map(opt => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          setEditRoomAmenities(prev => ({
                                            ...prev,
                                            [r.id]: { ...current, ac_type: opt },
                                          }))
                                        }
                                        className={`h-8 rounded-md text-[11px] font-bold transition-colors ${
                                          current.ac_type === opt
                                            ? opt === 'AC'
                                              ? 'bg-sky-600 text-white shadow-xs'
                                              : 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100">
                                    {(['Geyser', 'Non Geyser'] as const).map(opt => (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          setEditRoomAmenities(prev => ({
                                            ...prev,
                                            [r.id]: { ...current, geyser_type: opt },
                                          }))
                                        }
                                        className={`h-8 rounded-md text-[10px] font-bold transition-colors leading-tight px-1 ${
                                          current.geyser_type === opt
                                            ? opt === 'Geyser'
                                              ? 'bg-amber-600 text-white shadow-xs'
                                              : 'bg-white text-slate-900 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Add Another Room Section */}
                        <div className="pt-3 border-t border-slate-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                              Add Additional Room
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const unassigned = rooms.find(
                                  rm => !activeRows.some((ar: any) => Number(ar.room_id) === rm.id) &&
                                        !editAddedRooms.some(ar => ar.roomId === rm.id)
                                );
                                const defaultRmId = unassigned ? unassigned.id : (rooms[0]?.id || 1);
                                const defaultRmPrice = rooms.find(rm => rm.id === defaultRmId)?.price || 1500;
                                setEditAddedRooms(prev => [...prev, { roomId: defaultRmId, price: Number(defaultRmPrice) }]);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-primary text-white text-[11px] font-bold hover:bg-primary-hover inline-flex items-center gap-1"
                            >
                              <Plus size={13} /> Add Room
                            </button>
                          </div>

                          {editAddedRooms.map((addEntry, addIdx) => (
                            <div key={addIdx} className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <select
                                  value={addEntry.roomId}
                                  onChange={(e) => {
                                    const nextId = Number(e.target.value);
                                    const matchPrice = rooms.find(rm => rm.id === nextId)?.price || 1500;
                                    setEditAddedRooms(prev =>
                                      prev.map((item, idx) => (idx === addIdx ? { ...item, roomId: nextId, price: Number(matchPrice) } : item))
                                    );
                                  }}
                                  className="flex-1 h-9 px-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 outline-none"
                                >
                                  {rooms.map(rm => (
                                    <option key={rm.id} value={rm.id}>
                                      Room #{rm.room_number} ({rm.type} - ₹{rm.price}/n)
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => setEditAddedRooms(prev => prev.filter((_, idx) => idx !== addIdx))}
                                  className="h-9 w-9 rounded-lg bg-white text-rose-600 border border-slate-200 hover:bg-rose-50 flex items-center justify-center shrink-0"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              <div className="flex items-center gap-2">
                                <label className="text-[11px] font-bold text-slate-600 shrink-0">Nightly Rate (₹):</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={addEntry.price}
                                  onChange={(e) => {
                                    const p = Math.max(0, parseFloat(e.target.value) || 0);
                                    setEditAddedRooms(prev =>
                                      prev.map((item, idx) => (idx === addIdx ? { ...item, price: p } : item))
                                    );
                                  }}
                                  className="w-full h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs font-bold font-mono text-slate-900 outline-none"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })()}
                
                <div className="flex gap-3 pt-2">
                  <button 
                    type="button"
                    onClick={() => setEditingBooking(null)}
                    className="flex-1 h-11 bg-black/5 text-black rounded-xl font-bold hover:bg-black/10 transition-all text-sm"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={updatingBooking}
                    className="flex-[2] h-11 bg-primary text-white rounded-xl font-bold hover:bg-primary-hover transition-all disabled:opacity-50 text-sm"
                  >
                    {updatingBooking ? 'Updating...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Stay Folio & Payment Ledger Drawer */}
      {folioBookingKey && (() => {
        const groupBookings = allBookings.filter(
          b => b.status === 'confirmed' && (b.booking_id || String(b.id)) === folioBookingKey
        );
        if (groupBookings.length === 0) return null;
        return (
          <StayFolioDrawer
            groupBookings={groupBookings}
            folio={folioLedger[folioBookingKey]}
            formatDate={formatDateDDMMYYYY}
            saving={savingFolio}
            onClose={() => setFolioBookingKey(null)}
            onSaveFolio={saveFolioToDb}
            onEditGuest={(bk) => {
              setFolioBookingKey(null);
              handleEditBooking(bk);
            }}
            onGenerateNormalBill={(lead, grp) => {
              downloadReceiptForBooking(lead, false, grp, false, true, billDate);
              alert("Normal Bill generated and saved to Guest Bills under Billing Desk.");
            }}
            onGenerateGstBill={(lead, grp) => {
              generateGSTBillPDF(lead, false, grp, false, true, billDate);
              alert("GST Bill generated and saved to Invoices & Reports.");
            }}
            onGenerateMoneyReceipt={(lead, grp, folio, mode) => {
              handleGenerateMoneyReceipt(lead, grp, folio, mode, billDate);
            }}
            onShareConfirmationSlip={(grp, folio) => {
              shareBookingSlipOnWhatsApp(getSlipDataForBookingGroup(grp, folio));
            }}
            onDownloadConfirmationSlipPdf={(grp, folio) => {
              if (grp.length > 0) {
                downloadBookingConfirmationForBooking(grp[0], grp, folio);
              }
            }}
            onAskForReview={(lead, grp) => {
              sendReviewRequestWhatsApp(lead, grp);
            }}
            onCheckoutBooking={handleCheckoutBooking}
          />
        );
      })()}

      {/* Safe In-Place Invoice Editor Modal */}
      {editingBill && (
        <InvoiceEditorModal
          bill={editingBill}
          hotelStateCode={hotelSettings.state_code || '19'}
          onClose={() => setEditingBill(null)}
          onSave={saveUpdatedInvoice}
        />
      )}

      {/* CRM WhatsApp Marketing Campaign Modal */}
      {showMarketingModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowMarketingModal(false)} />
          <div className="relative w-full max-w-xl bg-white rounded-3xl p-8 shadow-2xl space-y-6 z-10">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold flex items-center gap-2">
                <MessageSquare className="text-emerald-600" size={22} />
                WhatsApp Marketing & Review Campaign
              </h3>
              <button onClick={() => setShowMarketingModal(false)} className="p-2 hover:bg-slate-100 rounded-full">
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Campaign Template</label>
                <select
                  value={campaignTemplateType}
                  onChange={(e: any) => setCampaignTemplateType(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                >
                  <option value="review">Google Review Request (with link https://g.page/r/CbaAqHdWLgkwEBM/review)</option>
                  <option value="festive">Festive Season Special Offer (15% Off Next Stay)</option>
                  <option value="loyalty">Valued Guest Loyalty Return Bonus</option>
                </select>
              </div>
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
                <p className="font-bold">Message Preview:</p>
                <p className="italic">
                  {campaignTemplateType === 'review'
                    ? `Dear Guest, thank you for staying with us at Hotel Golden Peacock! We would love your feedback. Please leave us a review at: https://g.page/r/CbaAqHdWLgkwEBM/review`
                    : campaignTemplateType === 'festive'
                    ? `Dear Guest, celebrate this festive season with Hotel Golden Peacock! Enjoy 15% off on your next direct booking with us.`
                    : `Dear Guest, as a valued returning guest at Hotel Golden Peacock, enjoy complimentary room upgrade on your next stay!`}
                </p>
              </div>
              <div className="text-xs text-slate-500">
                Total reach: <span className="font-bold text-slate-900">{guests.length} saved guests</span> in directory.
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowMarketingModal(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const samplePhone = guests[0]?.guest_phone || '8777264725';
                  const text = campaignTemplateType === 'review'
                    ? `Dear Guest, thank you for staying with Hotel Golden Peacock! Please review us here: https://g.page/r/CbaAqHdWLgkwEBM/review`
                    : `Dear Guest, enjoy special benefits on your next stay at Hotel Golden Peacock!`;
                  window.open(`https://wa.me/${samplePhone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, '_blank');
                  setShowMarketingModal(false);
                }}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center gap-2"
              >
                <Send size={16} /> Broadcast via WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Front Desk Check-in & Checkout Wizard Modal */}
      {showCheckInWizard && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowCheckInWizard(false)} />
          <div className="relative w-full max-w-xl bg-white rounded-3xl p-8 shadow-2xl space-y-6 z-10">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold flex items-center gap-2">
                <DoorOpen className="text-sky-600" size={22} />
                Front Desk Check-In & Checkout Wizard
              </h3>
              <button onClick={() => setShowCheckInWizard(false)} className="p-2 hover:bg-slate-100 rounded-full">
                <X size={18} />
              </button>
            </div>

            {/* Stepper */}
            <div className="flex items-center justify-between px-4 py-2 bg-slate-50 rounded-2xl text-xs font-bold text-slate-600">
              <span className={wizardStep === 1 ? 'text-sky-600 underline' : ''}>1. Guest Info</span>
              <span>→</span>
              <span className={wizardStep === 2 ? 'text-sky-600 underline' : ''}>2. Room & Dates</span>
              <span>→</span>
              <span className={wizardStep === 3 ? 'text-sky-600 underline' : ''}>3. Payment & Advance</span>
              <span>→</span>
              <span className={wizardStep === 4 ? 'text-sky-600 underline' : ''}>4. Complete</span>
            </div>

            {wizardStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Guest Full Name</label>
                  <input
                    type="text"
                    value={wizardData.guest_name}
                    onChange={(e) => setWizardData({...wizardData, guest_name: e.target.value})}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Mobile Number</label>
                  <input
                    type="text"
                    value={wizardData.guest_phone}
                    onChange={(e) => setWizardData({...wizardData, guest_phone: e.target.value})}
                    placeholder="e.g. 9876543210"
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Room Number</label>
                  <input
                    type="text"
                    value={wizardData.room_number}
                    onChange={(e) => setWizardData({...wizardData, room_number: e.target.value})}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Check-in Date</label>
                    <input
                      type="date"
                      value={wizardData.check_in}
                      onChange={(e) => setWizardData({...wizardData, check_in: e.target.value})}
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Check-out Date</label>
                    <input
                      type="date"
                      value={wizardData.check_out}
                      onChange={(e) => setWizardData({...wizardData, check_out: e.target.value})}
                      className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                    />
                  </div>
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Nightly Rate (Rs.)</label>
                  <input
                    type="number"
                    value={wizardData.rate}
                    onChange={(e) => setWizardData({...wizardData, rate: e.target.value})}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1 block">Advance Payment Collected (Rs.)</label>
                  <input
                    type="number"
                    value={wizardData.advance}
                    onChange={(e) => setWizardData({...wizardData, advance: e.target.value})}
                    className="w-full h-11 px-4 rounded-xl border border-slate-200 bg-slate-50 font-semibold text-sm outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="p-6 rounded-2xl bg-sky-50 border border-sky-200 text-center space-y-3">
                <div className="w-12 h-12 bg-sky-600 text-white rounded-full flex items-center justify-center mx-auto text-xl font-bold">✓</div>
                <h4 className="font-bold text-sky-900 text-lg">Ready to Check-in Guest</h4>
                <p className="text-xs text-sky-800">
                  Guest: <span className="font-bold">{wizardData.guest_name || 'Guest'}</span> · Room #{wizardData.room_number} · Rate: Rs. {wizardData.rate}/night · Advance: Rs. {wizardData.advance}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-slate-100">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep(prev => (prev - 1) as any)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50"
                >
                  Back
                </button>
              ) : <div />}

              {wizardStep < 4 ? (
                <button
                  type="button"
                  onClick={() => setWizardStep(prev => (prev + 1) as any)}
                  className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-sm"
                >
                  Next Step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    alert(`Check-in completed successfully for ${wizardData.guest_name || 'Guest'} in Room #${wizardData.room_number}!`);
                    setShowCheckInWizard(false);
                    setWizardStep(1);
                  }}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm flex items-center gap-2"
                >
                  <CheckCircle2 size={16} /> Complete Check-In
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Quick Navigation (hidden for single-view House Keeping) */}

      {!isHouseKeeping && (
        <MobileBottomNav
          activeView={activeView}
          allowedViews={allowedViews}
          onNavigate={(view) => setActiveView(view)}
          onOpenMenu={() => setMobileNavOpen(true)}
        />
      )}
    </div>
  );
}
