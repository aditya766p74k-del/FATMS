import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Route,
  Truck,
  Users,
  Scale,
  PackageCheck,
  FileText,
  Wallet,
  BarChart3,
  Sparkles,
  Settings,
  Search,
  Bell,
  Plus,
  ChevronRight,
  ChevronLeft,
  Calendar,
  MapPin,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileCheck,
  Upload,
  Download,
  Eye,
  X,
  Menu,
  Filter,
  SlidersHorizontal,
  Building2,
  Phone,
  ShieldCheck,
  IndianRupee,
  Fuel,
  Wrench,
  Receipt,
  Send,
  RotateCcw,
  Check,
  Info,
  Camera,
  Paperclip,
  ArrowRight,
  CircleDot,
  LayoutGrid,
  List,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

type NavSection =
  | 'overview'
  | 'trips'
  | 'fleet'
  | 'drivers'
  | 'weighbridge'
  | 'deliveries'
  | 'invoices'
  | 'expenses'
  | 'reports'
  | 'ai'
  | 'settings';

type TripStage =
  | 'Created'
  | 'Loading'
  | 'In Transit'
  | 'Delivered'
  | 'Verified'
  | 'Billed';

type VerificationRule =
  | 'Lower of Loading & Unloading Net Weight'
  | 'Destination Weighbridge Net Weight'
  | 'Loading Net Weight (±1.5% Tolerance)';

interface StageRecord {
  stage: TripStage;
  timestamp: string;
  note: string;
  document?: string;
}

interface Trip {
  id: string;
  truckNumber: string;
  driverName: string;
  driverId: string;
  source: string;
  destination: string;
  clientProject: string;
  expectedQty: number; // MT
  loadingNetWeight?: number; // MT
  unloadingNetWeight?: number; // MT
  verifiedBillableQty?: number; // MT
  ratePerMT: number; // INR
  verificationRule: VerificationRule;
  status: TripStage;
  date: string; // YYYY-MM-DD
  notes: string;
  deliverySlip?: string;
  receiverName?: string;
  receiverDesignation?: string;
  deliveredAt?: string;
  hasDeliveryPhoto?: boolean;
  timeline: StageRecord[];
}

interface Vehicle {
  id: string;
  regNumber: string;
  type: '35 MT Bulker' | '32 MT Bulker' | '28 MT Tipper' | '25 MT Hyva';
  capacityMT: number;
  assignedDriver: string;
  status: 'Available' | 'On Trip' | 'Maintenance';
  insuranceExpiry: string;
  fitnessExpiry: string;
  pucExpiry: string;
  odometerKm: number;
  lastServiceDate: string;
}

interface Driver {
  id: string;
  name: string;
  phone: string;
  licenceNumber: string;
  licenceExpiry: string;
  assignedTruck: string;
  status: 'On Duty' | 'Available' | 'On Leave';
  experienceYears: number;
  tripsCompleted: number;
  joinedDate: string;
}

interface WeighbridgeRecord {
  id: string;
  tripId: string;
  truckNumber: string;
  grossWeight: number;
  tareWeight: number;
  netWeight: number;
  unloadingNetWeight?: number;
  location: string;
  recordedAt: string;
  slipName: string;
  verificationRule: VerificationRule;
}

interface Invoice {
  id: string;
  clientProject: string;
  tripId: string;
  billingBasis: VerificationRule;
  billableQty: number;
  rate: number;
  totalAmount: number;
  invoiceDate: string;
  dueDate: string;
  status: 'Paid' | 'Pending' | 'Overdue';
  paidDate?: string;
}

interface Expense {
  id: string;
  category: 'Fuel' | 'Driver Allowance' | 'Vehicle Maintenance' | 'Toll Charges' | 'Other';
  truckNumber: string;
  tripId?: string;
  amount: number;
  date: string;
  description: string;
  receiptRef: string;
}

interface ActivityItem {
  id: string;
  type: 'trip' | 'weighbridge' | 'delivery' | 'invoice' | 'payment' | 'fleet' | 'expense';
  title: string;
  description: string;
  timestamp: string;
  entityId?: string;
}

interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  metrics?: { label: string; value: string; tone?: 'default' | 'green' | 'amber' | 'red' }[];
  actionLink?: { label: string; target: NavSection };
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

const formatINR = (amount: number): string => {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return '₹' + safe.toLocaleString('en-IN');
};

const formatMT = (mt: number | undefined): string => {
  if (mt === undefined || !Number.isFinite(mt)) return '—';
  return `${mt.toFixed(2)} MT`;
};

const daysUntil = (dateStr: string): number => {
  const ref = new Date('2026-11-27T00:00:00');
  const target = new Date(dateStr + 'T00:00:00');
  return Math.ceil((target.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24));
};

const computeBillableQty = (
  rule: VerificationRule,
  loadingNet?: number,
  unloadingNet?: number,
  expected?: number
): number => {
  const l = loadingNet ?? expected ?? 0;
  const u = unloadingNet ?? l;
  if (rule === 'Lower of Loading & Unloading Net Weight') {
    return Number(Math.min(l, u).toFixed(2));
  }
  if (rule === 'Destination Weighbridge Net Weight') {
    return Number(u.toFixed(2));
  }
  // Loading Net Weight (±1.5% Tolerance): if unloading shortfall > 1.5%, bill unloading; else loading
  if (l > 0 && (l - u) / l > 0.015) {
    return Number(u.toFixed(2));
  }
  return Number(l.toFixed(2));
};

const STAGE_ORDER: TripStage[] = [
  'Created',
  'Loading',
  'In Transit',
  'Delivered',
  'Verified',
  'Billed',
];

const SOURCES = [
  'NTPC Farakka STPS',
  'DVC Mejia TPS',
  'Kolaghat Thermal Power Station',
  'Bakreswar Thermal Power Plant',
  'Sagardighi Thermal Power Project',
  'CESC Budge Budge Plant',
];

const DESTINATIONS: { name: string; client: string; defaultRate: number; rule: VerificationRule }[] = [
  {
    name: 'UltraTech Cement — Durgapur Unit',
    client: 'UltraTech Cement Ltd.',
    defaultRate: 640,
    rule: 'Lower of Loading & Unloading Net Weight',
  },
  {
    name: 'Ambuja Cement — Sankrail Grinding',
    client: 'Ambuja Cements Ltd.',
    defaultRate: 710,
    rule: 'Destination Weighbridge Net Weight',
  },
  {
    name: 'Shree Cement — Purulia Plant',
    client: 'Shree Cement Ltd.',
    defaultRate: 590,
    rule: 'Loading Net Weight (±1.5% Tolerance)',
  },
  {
    name: 'NH-19 Highway Expansion — Panagarh',
    client: 'NHAI / L&T Infra Package-4',
    defaultRate: 520,
    rule: 'Lower of Loading & Unloading Net Weight',
  },
  {
    name: 'Dalmia Bharat Cement — Medinipur',
    client: 'Dalmia Cement (Bharat) Ltd.',
    defaultRate: 680,
    rule: 'Destination Weighbridge Net Weight',
  },
  {
    name: 'ACC Cement — Damodar Works',
    client: 'ACC Limited',
    defaultRate: 615,
    rule: 'Lower of Loading & Unloading Net Weight',
  },
];

// ============================================================================
// INITIAL REALISTIC INDIAN SAMPLE DATASET
// (Calibrated so initial KPIs read: 15 Trucks, 08 Active Trips, 124 Completed
// Trips [118 historical + 6 billed], and ₹2,40,000 Pending Payments)
// ============================================================================

const HISTORICAL_COMPLETED_TRIPS_BASE = 118;

const INITIAL_FLEET: Vehicle[] = [
  { id: 'VEH-01', regNumber: 'WB-39-C-4821', type: '35 MT Bulker', capacityMT: 35, assignedDriver: 'Ramesh Mondal', status: 'On Trip', insuranceExpiry: '2027-04-18', fitnessExpiry: '2027-06-10', pucExpiry: '2027-01-22', odometerKm: 142850, lastServiceDate: '2026-10-14' },
  { id: 'VEH-02', regNumber: 'WB-41-H-9034', type: '32 MT Bulker', capacityMT: 32, assignedDriver: 'Suresh Mahato', status: 'On Trip', insuranceExpiry: '2026-12-12', fitnessExpiry: '2027-03-19', pucExpiry: '2027-02-05', odometerKm: 118400, lastServiceDate: '2026-10-28' },
  { id: 'VEH-03', regNumber: 'JH-10-BF-2188', type: '28 MT Tipper', capacityMT: 28, assignedDriver: 'Bikash Yadav', status: 'On Trip', insuranceExpiry: '2027-05-20', fitnessExpiry: '2026-12-08', pucExpiry: '2027-03-14', odometerKm: 164210, lastServiceDate: '2026-09-30' },
  { id: 'VEH-04', regNumber: 'WB-37-D-6612', type: '35 MT Bulker', capacityMT: 35, assignedDriver: 'Arjun Roy', status: 'On Trip', insuranceExpiry: '2027-07-02', fitnessExpiry: '2027-08-15', pucExpiry: '2026-12-15', odometerKm: 96320, lastServiceDate: '2026-11-04' },
  { id: 'VEH-05', regNumber: 'WB-23-E-7405', type: '28 MT Tipper', capacityMT: 28, assignedDriver: 'Manoj Hansda', status: 'On Trip', insuranceExpiry: '2027-02-28', fitnessExpiry: '2027-05-11', pucExpiry: '2027-01-30', odometerKm: 131900, lastServiceDate: '2026-10-19' },
  { id: 'VEH-06', regNumber: 'WB-39-F-1190', type: '32 MT Bulker', capacityMT: 32, assignedDriver: 'Dilip Sardar', status: 'On Trip', insuranceExpiry: '2027-08-14', fitnessExpiry: '2027-09-20', pucExpiry: '2027-04-12', odometerKm: 84500, lastServiceDate: '2026-11-10' },
  { id: 'VEH-07', regNumber: 'WB-53-B-8832', type: '25 MT Hyva', capacityMT: 25, assignedDriver: 'Pradip Bauri', status: 'On Trip', insuranceExpiry: '2027-03-09', fitnessExpiry: '2027-04-22', pucExpiry: '2027-02-18', odometerKm: 158700, lastServiceDate: '2026-10-08' },
  { id: 'VEH-08', regNumber: 'JH-09-AK-5504', type: '35 MT Bulker', capacityMT: 35, assignedDriver: 'Santosh Tiwari', status: 'On Trip', insuranceExpiry: '2027-06-30', fitnessExpiry: '2027-07-14', pucExpiry: '2027-03-01', odometerKm: 109640, lastServiceDate: '2026-11-01' },
  { id: 'VEH-09', regNumber: 'WB-39-G-3047', type: '32 MT Bulker', capacityMT: 32, assignedDriver: 'Tapas Ghosh', status: 'Available', insuranceExpiry: '2027-09-12', fitnessExpiry: '2027-10-05', pucExpiry: '2027-04-28', odometerKm: 72110, lastServiceDate: '2026-11-15' },
  { id: 'VEH-10', regNumber: 'WB-41-J-7721', type: '28 MT Tipper', capacityMT: 28, assignedDriver: 'Subrata Das', status: 'Available', insuranceExpiry: '2027-01-25', fitnessExpiry: '2027-06-18', pucExpiry: '2027-02-10', odometerKm: 127450, lastServiceDate: '2026-11-12' },
  { id: 'VEH-11', regNumber: 'WB-37-K-4198', type: '35 MT Bulker', capacityMT: 35, assignedDriver: 'Kishore Murmu', status: 'Available', insuranceExpiry: '2027-05-03', fitnessExpiry: '2027-08-29', pucExpiry: '2027-03-21', odometerKm: 65900, lastServiceDate: '2026-11-18' },
  { id: 'VEH-12', regNumber: 'WB-25-M-6209', type: '25 MT Hyva', capacityMT: 25, assignedDriver: 'Raju Paswan', status: 'Available', insuranceExpiry: '2027-04-11', fitnessExpiry: '2027-05-30', pucExpiry: '2027-01-19', odometerKm: 149200, lastServiceDate: '2026-11-06' },
  { id: 'VEH-13', regNumber: 'WB-39-H-9914', type: '32 MT Bulker', capacityMT: 32, assignedDriver: 'Anupam Chatterjee', status: 'Available', insuranceExpiry: '2027-07-24', fitnessExpiry: '2027-09-10', pucExpiry: '2027-04-04', odometerKm: 91300, lastServiceDate: '2026-11-20' },
  { id: 'VEH-14', regNumber: 'JH-10-CD-3381', type: '28 MT Tipper', capacityMT: 28, assignedDriver: 'Deepak Oraon', status: 'Maintenance', insuranceExpiry: '2027-02-14', fitnessExpiry: '2027-03-27', pucExpiry: '2026-12-04', odometerKm: 176540, lastServiceDate: '2026-11-25' },
  { id: 'VEH-15', regNumber: 'WB-53-C-1450', type: '35 MT Bulker', capacityMT: 35, assignedDriver: 'Sujit Pal', status: 'Maintenance', insuranceExpiry: '2027-06-08', fitnessExpiry: '2027-07-21', pucExpiry: '2027-03-11', odometerKm: 112800, lastServiceDate: '2026-11-26' },
];

const INITIAL_DRIVERS: Driver[] = [
  { id: 'DRV-01', name: 'Ramesh Mondal', phone: '+91 98321 44102', licenceNumber: 'WB39-2016004821', licenceExpiry: '2028-05-14', assignedTruck: 'WB-39-C-4821', status: 'On Duty', experienceYears: 11, tripsCompleted: 28, joinedDate: '2021-03-10' },
  { id: 'DRV-02', name: 'Suresh Mahato', phone: '+91 94340 88219', licenceNumber: 'WB41-2017009134', licenceExpiry: '2027-09-22', assignedTruck: 'WB-41-H-9034', status: 'On Duty', experienceYears: 9, tripsCompleted: 24, joinedDate: '2021-08-15' },
  { id: 'DRV-03', name: 'Bikash Yadav', phone: '+91 99311 72045', licenceNumber: 'JH10-2015003382', licenceExpiry: '2026-12-19', assignedTruck: 'JH-10-BF-2188', status: 'On Duty', experienceYears: 12, tripsCompleted: 31, joinedDate: '2020-11-01' },
  { id: 'DRV-04', name: 'Arjun Roy', phone: '+91 97320 55418', licenceNumber: 'WB37-2018006612', licenceExpiry: '2028-02-11', assignedTruck: 'WB-37-D-6612', status: 'On Duty', experienceYears: 8, tripsCompleted: 19, joinedDate: '2022-04-20' },
  { id: 'DRV-05', name: 'Manoj Hansda', phone: '+91 98004 31907', licenceNumber: 'WB23-2017007405', licenceExpiry: '2027-11-30', assignedTruck: 'WB-23-E-7405', status: 'On Duty', experienceYears: 7, tripsCompleted: 22, joinedDate: '2022-01-12' },
  { id: 'DRV-06', name: 'Dilip Sardar', phone: '+91 94741 62830', licenceNumber: 'WB39-2019001190', licenceExpiry: '2029-01-08', assignedTruck: 'WB-39-F-1190', status: 'On Duty', experienceYears: 6, tripsCompleted: 17, joinedDate: '2023-02-01' },
  { id: 'DRV-07', name: 'Pradip Bauri', phone: '+91 96472 19084', licenceNumber: 'WB53-2016008832', licenceExpiry: '2027-07-17', assignedTruck: 'WB-53-B-8832', status: 'On Duty', experienceYears: 10, tripsCompleted: 26, joinedDate: '2021-06-18' },
  { id: 'DRV-08', name: 'Santosh Tiwari', phone: '+91 91234 50912', licenceNumber: 'JH09-2018005504', licenceExpiry: '2028-08-25', assignedTruck: 'JH-09-AK-5504', status: 'On Duty', experienceYears: 8, tripsCompleted: 21, joinedDate: '2022-07-05' },
  { id: 'DRV-09', name: 'Tapas Ghosh', phone: '+91 98324 77611', licenceNumber: 'WB39-2019003047', licenceExpiry: '2028-11-12', assignedTruck: 'WB-39-G-3047', status: 'Available', experienceYears: 6, tripsCompleted: 15, joinedDate: '2023-05-14' },
  { id: 'DRV-10', name: 'Subrata Das', phone: '+91 94342 11890', licenceNumber: 'WB41-2017007721', licenceExpiry: '2027-04-03', assignedTruck: 'WB-41-J-7721', status: 'Available', experienceYears: 9, tripsCompleted: 23, joinedDate: '2021-10-22' },
  { id: 'DRV-11', name: 'Kishore Murmu', phone: '+91 97331 84520', licenceNumber: 'WB37-2020004198', licenceExpiry: '2029-06-19', assignedTruck: 'WB-37-K-4198', status: 'Available', experienceYears: 5, tripsCompleted: 14, joinedDate: '2023-09-01' },
  { id: 'DRV-12', name: 'Raju Paswan', phone: '+91 98008 40217', licenceNumber: 'WB25-2016006209', licenceExpiry: '2027-01-15', assignedTruck: 'WB-25-M-6209', status: 'Available', experienceYears: 11, tripsCompleted: 29, joinedDate: '2020-09-12' },
  { id: 'DRV-13', name: 'Anupam Chatterjee', phone: '+91 94750 33194', licenceNumber: 'WB39-2018009914', licenceExpiry: '2028-04-27', assignedTruck: 'WB-39-H-9914', status: 'Available', experienceYears: 7, tripsCompleted: 18, joinedDate: '2022-11-08' },
  { id: 'DRV-14', name: 'Deepak Oraon', phone: '+91 99315 60482', licenceNumber: 'JH10-2017003381', licenceExpiry: '2027-10-09', assignedTruck: 'JH-10-CD-3381', status: 'On Leave', experienceYears: 8, tripsCompleted: 20, joinedDate: '2022-03-15' },
  { id: 'DRV-15', name: 'Sujit Pal', phone: '+91 96470 92311', licenceNumber: 'WB53-2019001450', licenceExpiry: '2028-12-01', assignedTruck: 'WB-53-C-1450', status: 'Available', experienceYears: 6, tripsCompleted: 16, joinedDate: '2023-01-20' },
];

const INITIAL_TRIPS: Trip[] = [
  // 8 ACTIVE TRIPS (Status != Billed)
  {
    id: 'TRP-2026-1048',
    truckNumber: 'WB-39-C-4821',
    driverName: 'Ramesh Mondal',
    driverId: 'DRV-01',
    source: 'DVC Mejia TPS',
    destination: 'UltraTech Cement — Durgapur Unit',
    clientProject: 'UltraTech Cement Ltd.',
    expectedQty: 34.0,
    loadingNetWeight: 33.85,
    ratePerMT: 640,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'In Transit',
    date: '2026-11-27',
    notes: 'Priority dry fly ash bulker dispatch for Silo-3.',
    timeline: [
      { stage: 'Created', timestamp: '27 Nov 2026, 06:15 AM', note: 'Trip scheduled for Mejia Silo-2 dry ash dispatch.' },
      { stage: 'Loading', timestamp: '27 Nov 2026, 07:40 AM', note: 'Loaded 33.85 MT net at DVC Mejia Weighbridge #2.', document: 'WB-SLIP-1048.pdf' },
      { stage: 'In Transit', timestamp: '27 Nov 2026, 08:05 AM', note: 'Departed Mejia Gate-3 via NH-19 towards Durgapur.' },
    ],
  },
  {
    id: 'TRP-2026-1047',
    truckNumber: 'WB-41-H-9034',
    driverName: 'Suresh Mahato',
    driverId: 'DRV-02',
    source: 'Kolaghat Thermal Power Station',
    destination: 'Ambuja Cement — Sankrail Grinding',
    clientProject: 'Ambuja Cements Ltd.',
    expectedQty: 31.5,
    loadingNetWeight: 31.4,
    ratePerMT: 710,
    verificationRule: 'Destination Weighbridge Net Weight',
    status: 'In Transit',
    date: '2026-11-27',
    notes: 'Gate pass valid till 06:00 PM at Sankrail.',
    timeline: [
      { stage: 'Created', timestamp: '27 Nov 2026, 05:50 AM', note: 'Dispatched against PO #AMB-26-441.' },
      { stage: 'Loading', timestamp: '27 Nov 2026, 07:10 AM', note: 'Loaded 31.40 MT net at KTPS Weighbridge-1.', document: 'WB-SLIP-1047.pdf' },
      { stage: 'In Transit', timestamp: '27 Nov 2026, 07:35 AM', note: 'Crossed Uluberia toll plaza on NH-16.' },
    ],
  },
  {
    id: 'TRP-2026-1046',
    truckNumber: 'JH-10-BF-2188',
    driverName: 'Bikash Yadav',
    driverId: 'DRV-03',
    source: 'Bakreswar Thermal Power Plant',
    destination: 'Shree Cement — Purulia Plant',
    clientProject: 'Shree Cement Ltd.',
    expectedQty: 27.5,
    ratePerMT: 590,
    verificationRule: 'Loading Net Weight (±1.5% Tolerance)',
    status: 'Loading',
    date: '2026-11-27',
    notes: 'Queued at Bakreswar Ash Pond Bay-4.',
    timeline: [
      { stage: 'Created', timestamp: '27 Nov 2026, 07:20 AM', note: 'Trip assigned for morning shift.' },
      { stage: 'Loading', timestamp: '27 Nov 2026, 08:45 AM', note: 'Vehicle positioned under dry ash hopper; tare weight recorded.' },
    ],
  },
  {
    id: 'TRP-2026-1045',
    truckNumber: 'WB-37-D-6612',
    driverName: 'Arjun Roy',
    driverId: 'DRV-04',
    source: 'NTPC Farakka STPS',
    destination: 'NH-19 Highway Expansion — Panagarh',
    clientProject: 'NHAI / L&T Infra Package-4',
    expectedQty: 34.5,
    loadingNetWeight: 34.2,
    unloadingNetWeight: 33.9,
    ratePerMT: 520,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Delivered',
    date: '2026-11-26',
    notes: 'Embankment fill section KM-514; awaiting QA verification.',
    deliverySlip: 'POD-1045-LNT.pdf',
    receiverName: 'Sandeep Kulkarni',
    receiverDesignation: 'Site Logistics Engineer',
    deliveredAt: '26 Nov 2026, 04:40 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '26 Nov 2026, 06:00 AM', note: 'Scheduled for NH-19 embankment batch.' },
      { stage: 'Loading', timestamp: '26 Nov 2026, 07:30 AM', note: 'Loaded 34.20 MT at NTPC Farakka WB-3.', document: 'WB-SLIP-1045.pdf' },
      { stage: 'In Transit', timestamp: '26 Nov 2026, 08:00 AM', note: 'En route via NH-12 & Panagarh bypass.' },
      { stage: 'Delivered', timestamp: '26 Nov 2026, 04:40 PM', note: 'Unloaded 33.90 MT; signed by Sandeep Kulkarni.', document: 'POD-1045-LNT.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1044',
    truckNumber: 'WB-23-E-7405',
    driverName: 'Manoj Hansda',
    driverId: 'DRV-05',
    source: 'DVC Mejia TPS',
    destination: 'ACC Cement — Damodar Works',
    clientProject: 'ACC Limited',
    expectedQty: 27.0,
    loadingNetWeight: 26.8,
    unloadingNetWeight: 26.75,
    verifiedBillableQty: 26.75,
    ratePerMT: 615,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Verified',
    date: '2026-11-26',
    notes: 'Quantity reconciled; ready for billing.',
    deliverySlip: 'POD-1044-ACC.pdf',
    receiverName: 'Prakash Nair',
    receiverDesignation: 'Plant Dispatch Supervisor',
    deliveredAt: '26 Nov 2026, 02:15 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '26 Nov 2026, 06:30 AM', note: 'Assigned to WB-23-E-7405.' },
      { stage: 'Loading', timestamp: '26 Nov 2026, 08:05 AM', note: 'Loaded 26.80 MT at Mejia WB-1.', document: 'WB-SLIP-1044.pdf' },
      { stage: 'In Transit', timestamp: '26 Nov 2026, 08:30 AM', note: 'In transit to Damodar Works.' },
      { stage: 'Delivered', timestamp: '26 Nov 2026, 02:15 PM', note: 'Delivered 26.75 MT; POD signed.', document: 'POD-1044-ACC.pdf' },
      { stage: 'Verified', timestamp: '26 Nov 2026, 05:10 PM', note: 'Verified billable qty 26.75 MT per tender rule.', document: 'RECON-1044.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1043',
    truckNumber: 'WB-39-F-1190',
    driverName: 'Dilip Sardar',
    driverId: 'DRV-06',
    source: 'Sagardighi Thermal Power Project',
    destination: 'Dalmia Bharat Cement — Medinipur',
    clientProject: 'Dalmia Cement (Bharat) Ltd.',
    expectedQty: 31.0,
    loadingNetWeight: 31.2,
    ratePerMT: 680,
    verificationRule: 'Destination Weighbridge Net Weight',
    status: 'In Transit',
    date: '2026-11-27',
    notes: 'Tarpaulin sealed; ETA 03:30 PM.',
    timeline: [
      { stage: 'Created', timestamp: '27 Nov 2026, 05:30 AM', note: 'Created for Dalmia Medinipur weekly allocation.' },
      { stage: 'Loading', timestamp: '27 Nov 2026, 06:55 AM', note: 'Loaded 31.20 MT at Sagardighi WB-2.', document: 'WB-SLIP-1043.pdf' },
      { stage: 'In Transit', timestamp: '27 Nov 2026, 07:20 AM', note: 'Departed plant towards Medinipur.' },
    ],
  },
  {
    id: 'TRP-2026-1042',
    truckNumber: 'WB-53-B-8832',
    driverName: 'Pradip Bauri',
    driverId: 'DRV-07',
    source: 'CESC Budge Budge Plant',
    destination: 'Ambuja Cement — Sankrail Grinding',
    clientProject: 'Ambuja Cements Ltd.',
    expectedQty: 24.5,
    loadingNetWeight: 24.4,
    unloadingNetWeight: 23.85,
    ratePerMT: 710,
    verificationRule: 'Destination Weighbridge Net Weight',
    status: 'Delivered',
    date: '2026-11-26',
    notes: 'Unloading weight discrepancy flagged (-0.55 MT); POD slip pending upload.',
    receiverName: 'Rohan Sen',
    receiverDesignation: 'Yard In-Charge',
    deliveredAt: '26 Nov 2026, 06:10 PM',
    hasDeliveryPhoto: false,
    timeline: [
      { stage: 'Created', timestamp: '26 Nov 2026, 09:00 AM', note: 'Short-haul dry ash dispatch.' },
      { stage: 'Loading', timestamp: '26 Nov 2026, 10:25 AM', note: 'Loaded 24.40 MT at Budge Budge WB-1.', document: 'WB-SLIP-1042.pdf' },
      { stage: 'In Transit', timestamp: '26 Nov 2026, 10:50 AM', note: 'En route to Sankrail.' },
      { stage: 'Delivered', timestamp: '26 Nov 2026, 06:10 PM', note: 'Unloaded 23.85 MT; signed slip scan awaited.' },
    ],
  },
  {
    id: 'TRP-2026-1041',
    truckNumber: 'JH-09-AK-5504',
    driverName: 'Santosh Tiwari',
    driverId: 'DRV-08',
    source: 'DVC Mejia TPS',
    destination: 'UltraTech Cement — Durgapur Unit',
    clientProject: 'UltraTech Cement Ltd.',
    expectedQty: 34.0,
    ratePerMT: 640,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Loading',
    date: '2026-11-27',
    notes: 'Gate entry completed; waiting for pneumatic silo hose.',
    timeline: [
      { stage: 'Created', timestamp: '27 Nov 2026, 08:10 AM', note: 'Trip created by Rajesh Sharma.' },
      { stage: 'Loading', timestamp: '27 Nov 2026, 09:20 AM', note: 'Vehicle at Mejia Silo-1 bay.' },
    ],
  },
  // 6 COMPLETED / BILLED TRIPS (118 historical + 6 = 124 Completed Trips)
  {
    id: 'TRP-2026-1040',
    truckNumber: 'WB-39-G-3047',
    driverName: 'Tapas Ghosh',
    driverId: 'DRV-09',
    source: 'DVC Mejia TPS',
    destination: 'UltraTech Cement — Durgapur Unit',
    clientProject: 'UltraTech Cement Ltd.',
    expectedQty: 32.0,
    loadingNetWeight: 31.8,
    unloadingNetWeight: 31.75,
    verifiedBillableQty: 31.75,
    ratePerMT: 640,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Billed',
    date: '2026-11-24',
    notes: 'Billed under monthly contract cycle.',
    deliverySlip: 'POD-1040-UTC.pdf',
    receiverName: 'A. Bhattacharya',
    receiverDesignation: 'Materials Officer',
    deliveredAt: '24 Nov 2026, 03:20 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '24 Nov 2026, 06:00 AM', note: 'Trip scheduled.' },
      { stage: 'Loading', timestamp: '24 Nov 2026, 07:30 AM', note: 'Loaded 31.80 MT.', document: 'WB-SLIP-1040.pdf' },
      { stage: 'In Transit', timestamp: '24 Nov 2026, 08:00 AM', note: 'Departed Mejia.' },
      { stage: 'Delivered', timestamp: '24 Nov 2026, 03:20 PM', note: 'Unloaded 31.75 MT.', document: 'POD-1040-UTC.pdf' },
      { stage: 'Verified', timestamp: '24 Nov 2026, 05:00 PM', note: 'Reconciled at 31.75 MT.' },
      { stage: 'Billed', timestamp: '25 Nov 2026, 10:15 AM', note: 'Invoice INV-2026-094 generated.', document: 'INV-2026-094.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1039',
    truckNumber: 'WB-41-J-7721',
    driverName: 'Subrata Das',
    driverId: 'DRV-10',
    source: 'Kolaghat Thermal Power Station',
    destination: 'Ambuja Cement — Sankrail Grinding',
    clientProject: 'Ambuja Cements Ltd.',
    expectedQty: 28.0,
    loadingNetWeight: 27.9,
    unloadingNetWeight: 27.8,
    verifiedBillableQty: 27.8,
    ratePerMT: 710,
    verificationRule: 'Destination Weighbridge Net Weight',
    status: 'Billed',
    date: '2026-11-23',
    notes: 'Delivered on schedule.',
    deliverySlip: 'POD-1039-AMB.pdf',
    receiverName: 'Rohan Sen',
    receiverDesignation: 'Yard In-Charge',
    deliveredAt: '23 Nov 2026, 04:10 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '23 Nov 2026, 06:15 AM', note: 'Trip scheduled.' },
      { stage: 'Loading', timestamp: '23 Nov 2026, 07:50 AM', note: 'Loaded 27.90 MT.', document: 'WB-SLIP-1039.pdf' },
      { stage: 'In Transit', timestamp: '23 Nov 2026, 08:15 AM', note: 'Departed KTPS.' },
      { stage: 'Delivered', timestamp: '23 Nov 2026, 04:10 PM', note: 'Unloaded 27.80 MT.', document: 'POD-1039-AMB.pdf' },
      { stage: 'Verified', timestamp: '23 Nov 2026, 06:00 PM', note: 'Verified at 27.80 MT.' },
      { stage: 'Billed', timestamp: '24 Nov 2026, 11:00 AM', note: 'Invoice INV-2026-093 generated.', document: 'INV-2026-093.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1038',
    truckNumber: 'WB-37-K-4198',
    driverName: 'Kishore Murmu',
    driverId: 'DRV-11',
    source: 'NTPC Farakka STPS',
    destination: 'NH-19 Highway Expansion — Panagarh',
    clientProject: 'NHAI / L&T Infra Package-4',
    expectedQty: 35.0,
    loadingNetWeight: 34.8,
    unloadingNetWeight: 34.6,
    verifiedBillableQty: 34.6,
    ratePerMT: 520,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Billed',
    date: '2026-11-21',
    notes: 'Package-4 batch verified.',
    deliverySlip: 'POD-1038-LNT.pdf',
    receiverName: 'Sandeep Kulkarni',
    receiverDesignation: 'Site Logistics Engineer',
    deliveredAt: '21 Nov 2026, 05:30 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '21 Nov 2026, 05:45 AM', note: 'Trip created.' },
      { stage: 'Loading', timestamp: '21 Nov 2026, 07:10 AM', note: 'Loaded 34.80 MT.', document: 'WB-SLIP-1038.pdf' },
      { stage: 'In Transit', timestamp: '21 Nov 2026, 07:45 AM', note: 'In transit.' },
      { stage: 'Delivered', timestamp: '21 Nov 2026, 05:30 PM', note: 'Unloaded 34.60 MT.', document: 'POD-1038-LNT.pdf' },
      { stage: 'Verified', timestamp: '22 Nov 2026, 09:30 AM', note: 'Verified at 34.60 MT.' },
      { stage: 'Billed', timestamp: '22 Nov 2026, 12:00 PM', note: 'Invoice INV-2026-092 generated.', document: 'INV-2026-092.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1037',
    truckNumber: 'WB-25-M-6209',
    driverName: 'Raju Paswan',
    driverId: 'DRV-12',
    source: 'Bakreswar Thermal Power Plant',
    destination: 'Shree Cement — Purulia Plant',
    clientProject: 'Shree Cement Ltd.',
    expectedQty: 25.0,
    loadingNetWeight: 24.9,
    unloadingNetWeight: 24.8,
    verifiedBillableQty: 24.9,
    ratePerMT: 590,
    verificationRule: 'Loading Net Weight (±1.5% Tolerance)',
    status: 'Billed',
    date: '2026-11-18',
    notes: 'Within 1.5% tolerance; billed on loading net weight.',
    deliverySlip: 'POD-1037-SHR.pdf',
    receiverName: 'Vikas Jain',
    receiverDesignation: 'Commercial Executive',
    deliveredAt: '18 Nov 2026, 03:45 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '18 Nov 2026, 06:00 AM', note: 'Trip created.' },
      { stage: 'Loading', timestamp: '18 Nov 2026, 07:20 AM', note: 'Loaded 24.90 MT.', document: 'WB-SLIP-1037.pdf' },
      { stage: 'In Transit', timestamp: '18 Nov 2026, 07:50 AM', note: 'In transit.' },
      { stage: 'Delivered', timestamp: '18 Nov 2026, 03:45 PM', note: 'Unloaded 24.80 MT.', document: 'POD-1037-SHR.pdf' },
      { stage: 'Verified', timestamp: '18 Nov 2026, 05:30 PM', note: 'Variance 0.40% within tolerance.' },
      { stage: 'Billed', timestamp: '19 Nov 2026, 10:00 AM', note: 'Invoice INV-2026-091 generated.', document: 'INV-2026-091.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1036',
    truckNumber: 'WB-39-H-9914',
    driverName: 'Anupam Chatterjee',
    driverId: 'DRV-13',
    source: 'Sagardighi Thermal Power Project',
    destination: 'Dalmia Bharat Cement — Medinipur',
    clientProject: 'Dalmia Cement (Bharat) Ltd.',
    expectedQty: 32.0,
    loadingNetWeight: 31.7,
    unloadingNetWeight: 31.5,
    verifiedBillableQty: 31.5,
    ratePerMT: 680,
    verificationRule: 'Destination Weighbridge Net Weight',
    status: 'Billed',
    date: '2026-11-15',
    notes: 'Completed & settled.',
    deliverySlip: 'POD-1036-DLM.pdf',
    receiverName: 'K. Banerjee',
    receiverDesignation: 'Logistics Manager',
    deliveredAt: '15 Nov 2026, 05:15 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '15 Nov 2026, 05:30 AM', note: 'Trip created.' },
      { stage: 'Loading', timestamp: '15 Nov 2026, 07:00 AM', note: 'Loaded 31.70 MT.', document: 'WB-SLIP-1036.pdf' },
      { stage: 'In Transit', timestamp: '15 Nov 2026, 07:30 AM', note: 'In transit.' },
      { stage: 'Delivered', timestamp: '15 Nov 2026, 05:15 PM', note: 'Unloaded 31.50 MT.', document: 'POD-1036-DLM.pdf' },
      { stage: 'Verified', timestamp: '16 Nov 2026, 09:00 AM', note: 'Verified at 31.50 MT.' },
      { stage: 'Billed', timestamp: '16 Nov 2026, 11:30 AM', note: 'Invoice INV-2026-090 generated.', document: 'INV-2026-090.pdf' },
    ],
  },
  {
    id: 'TRP-2026-1035',
    truckNumber: 'WB-39-C-4821',
    driverName: 'Ramesh Mondal',
    driverId: 'DRV-01',
    source: 'DVC Mejia TPS',
    destination: 'ACC Cement — Damodar Works',
    clientProject: 'ACC Limited',
    expectedQty: 34.0,
    loadingNetWeight: 33.9,
    unloadingNetWeight: 33.8,
    verifiedBillableQty: 33.8,
    ratePerMT: 615,
    verificationRule: 'Lower of Loading & Unloading Net Weight',
    status: 'Billed',
    date: '2026-11-12',
    notes: 'Completed & settled.',
    deliverySlip: 'POD-1035-ACC.pdf',
    receiverName: 'Prakash Nair',
    receiverDesignation: 'Plant Dispatch Supervisor',
    deliveredAt: '12 Nov 2026, 02:50 PM',
    hasDeliveryPhoto: true,
    timeline: [
      { stage: 'Created', timestamp: '12 Nov 2026, 06:00 AM', note: 'Trip created.' },
      { stage: 'Loading', timestamp: '12 Nov 2026, 07:25 AM', note: 'Loaded 33.90 MT.', document: 'WB-SLIP-1035.pdf' },
      { stage: 'In Transit', timestamp: '12 Nov 2026, 07:50 AM', note: 'In transit.' },
      { stage: 'Delivered', timestamp: '12 Nov 2026, 02:50 PM', note: 'Unloaded 33.80 MT.', document: 'POD-1035-ACC.pdf' },
      { stage: 'Verified', timestamp: '12 Nov 2026, 04:45 PM', note: 'Verified at 33.80 MT.' },
      { stage: 'Billed', timestamp: '13 Nov 2026, 10:00 AM', note: 'Invoice INV-2026-089 generated.', document: 'INV-2026-089.pdf' },
    ],
  },
];

const INITIAL_WEIGHBRIDGE: WeighbridgeRecord[] = [
  {
    id: 'WB-9048',
    tripId: 'TRP-2026-1048',
    truckNumber: 'WB-39-C-4821',
    grossWeight: 48.25,
    tareWeight: 14.4,
    netWeight: 33.85,
    location: 'DVC Mejia Weighbridge #2',
    recordedAt: '27 Nov 2026, 07:40 AM',
    slipName: 'WB-SLIP-1048.pdf',
    verificationRule: 'Lower of Loading & Unloading Net Weight',
  },
  {
    id: 'WB-9047',
    tripId: 'TRP-2026-1047',
    truckNumber: 'WB-41-H-9034',
    grossWeight: 45.2,
    tareWeight: 13.8,
    netWeight: 31.4,
    location: 'Kolaghat TPS Weighbridge #1',
    recordedAt: '27 Nov 2026, 07:10 AM',
    slipName: 'WB-SLIP-1047.pdf',
    verificationRule: 'Destination Weighbridge Net Weight',
  },
  {
    id: 'WB-9045',
    tripId: 'TRP-2026-1045',
    truckNumber: 'WB-37-D-6612',
    grossWeight: 48.7,
    tareWeight: 14.5,
    netWeight: 34.2,
    unloadingNetWeight: 33.9,
    location: 'NTPC Farakka WB #3',
    recordedAt: '26 Nov 2026, 07:30 AM',
    slipName: 'WB-SLIP-1045.pdf',
    verificationRule: 'Lower of Loading & Unloading Net Weight',
  },
  {
    id: 'WB-9044',
    tripId: 'TRP-2026-1044',
    truckNumber: 'WB-23-E-7405',
    grossWeight: 39.6,
    tareWeight: 12.8,
    netWeight: 26.8,
    unloadingNetWeight: 26.75,
    location: 'DVC Mejia Weighbridge #1',
    recordedAt: '26 Nov 2026, 08:05 AM',
    slipName: 'WB-SLIP-1044.pdf',
    verificationRule: 'Lower of Loading & Unloading Net Weight',
  },
  {
    id: 'WB-9042',
    tripId: 'TRP-2026-1042',
    truckNumber: 'WB-53-B-8832',
    grossWeight: 36.1,
    tareWeight: 11.7,
    netWeight: 24.4,
    unloadingNetWeight: 23.85,
    location: 'CESC Budge Budge WB #1',
    recordedAt: '26 Nov 2026, 10:25 AM',
    slipName: 'WB-SLIP-1042.pdf',
    verificationRule: 'Destination Weighbridge Net Weight',
  },
];

// Unpaid (Pending + Overdue) sum = 82,000 + 68,000 + 90,000 = ₹2,40,000 exact!
const INITIAL_INVOICES: Invoice[] = [
  {
    id: 'INV-2026-094',
    clientProject: 'UltraTech Cement Ltd. (Batch #11-B)',
    tripId: 'TRP-2026-1040',
    billingBasis: 'Lower of Loading & Unloading Net Weight',
    billableQty: 128.125,
    rate: 640,
    totalAmount: 82000,
    invoiceDate: '2026-11-25',
    dueDate: '2026-12-10',
    status: 'Pending',
  },
  {
    id: 'INV-2026-093',
    clientProject: 'Ambuja Cements Ltd. (Batch #11-A)',
    tripId: 'TRP-2026-1039',
    billingBasis: 'Destination Weighbridge Net Weight',
    billableQty: 95.77,
    rate: 710,
    totalAmount: 68000,
    invoiceDate: '2026-11-24',
    dueDate: '2026-12-09',
    status: 'Pending',
  },
  {
    id: 'INV-2026-088',
    clientProject: 'NHAI / L&T Infra Package-4',
    tripId: 'TRP-2026-1038',
    billingBasis: 'Lower of Loading & Unloading Net Weight',
    billableQty: 173.08,
    rate: 520,
    totalAmount: 90000,
    invoiceDate: '2026-10-28',
    dueDate: '2026-11-12',
    status: 'Overdue',
  },
  {
    id: 'INV-2026-091',
    clientProject: 'Shree Cement Ltd.',
    tripId: 'TRP-2026-1037',
    billingBasis: 'Loading Net Weight (±1.5% Tolerance)',
    billableQty: 142.37,
    rate: 590,
    totalAmount: 84000,
    invoiceDate: '2026-11-19',
    dueDate: '2026-12-04',
    status: 'Paid',
    paidDate: '2026-11-24',
  },
  {
    id: 'INV-2026-090',
    clientProject: 'Dalmia Cement (Bharat) Ltd.',
    tripId: 'TRP-2026-1036',
    billingBasis: 'Destination Weighbridge Net Weight',
    billableQty: 185.29,
    rate: 680,
    totalAmount: 126000,
    invoiceDate: '2026-11-16',
    dueDate: '2026-12-01',
    status: 'Paid',
    paidDate: '2026-11-22',
  },
  {
    id: 'INV-2026-089',
    clientProject: 'ACC Limited',
    tripId: 'TRP-2026-1035',
    billingBasis: 'Lower of Loading & Unloading Net Weight',
    billableQty: 214.63,
    rate: 615,
    totalAmount: 132000,
    invoiceDate: '2026-11-13',
    dueDate: '2026-11-28',
    status: 'Paid',
    paidDate: '2026-11-20',
  },
];

const INITIAL_EXPENSES: Expense[] = [
  { id: 'EXP-401', category: 'Fuel', truckNumber: 'WB-39-C-4821', tripId: 'TRP-2026-1048', amount: 18400, date: '2026-11-27', description: '200L High-Speed Diesel at Durgapur IOCL Pump', receiptRef: 'IOCL-8821' },
  { id: 'EXP-402', category: 'Fuel', truckNumber: 'WB-41-H-9034', tripId: 'TRP-2026-1047', amount: 16200, date: '2026-11-27', description: '175L Diesel refill at Kolaghat Highway HPCL', receiptRef: 'HPCL-4410' },
  { id: 'EXP-403', category: 'Driver Allowance', truckNumber: 'WB-37-D-6612', tripId: 'TRP-2026-1045', amount: 2400, date: '2026-11-26', description: 'Bhatta & overnight halt allowance (Farakka–Panagarh)', receiptRef: 'VCH-219' },
  { id: 'EXP-404', category: 'Toll Charges', truckNumber: 'WB-41-H-9034', tripId: 'TRP-2026-1047', amount: 1650, date: '2026-11-27', description: 'FASTag deduction — Debra & Jaladhulagori Toll', receiptRef: 'FTG-9920' },
  { id: 'EXP-405', category: 'Vehicle Maintenance', truckNumber: 'JH-10-CD-3381', amount: 24800, date: '2026-11-25', description: 'Pneumatic compressor valve overhaul & brake liners', receiptRef: 'SRV-774' },
  { id: 'EXP-406', category: 'Fuel', truckNumber: 'WB-39-F-1190', tripId: 'TRP-2026-1043', amount: 19500, date: '2026-11-26', description: '210L Diesel refill at Sagardighi BPCL', receiptRef: 'BPCL-3302' },
  { id: 'EXP-407', category: 'Vehicle Maintenance', truckNumber: 'WB-53-C-1450', amount: 31200, date: '2026-11-26', description: '2 Rear MRF radial tyres replacement + wheel alignment', receiptRef: 'TYR-112' },
  { id: 'EXP-408', category: 'Toll Charges', truckNumber: 'WB-39-C-4821', tripId: 'TRP-2026-1048', amount: 1280, date: '2026-11-27', description: 'FASTag deduction — Panagarh & Banskopa Plazas', receiptRef: 'FTG-9914' },
  { id: 'EXP-409', category: 'Driver Allowance', truckNumber: 'WB-23-E-7405', tripId: 'TRP-2026-1044', amount: 1800, date: '2026-11-26', description: 'Trip allowance & loading labour tip', receiptRef: 'VCH-214' },
  { id: 'EXP-410', category: 'Other', truckNumber: 'WB-39-G-3047', amount: 3500, date: '2026-11-24', description: 'Tarpaulin waterproofing & weighbridge calibration fee', receiptRef: 'MISC-091' },
];

const INITIAL_ACTIVITIES: ActivityItem[] = [
  { id: 'ACT-1', type: 'trip', title: 'New trip created', description: 'TRP-2026-1041 assigned to JH-09-AK-5504 (DVC Mejia → UltraTech Durgapur)', timestamp: 'Today, 08:10 AM', entityId: 'TRP-2026-1041' },
  { id: 'ACT-2', type: 'weighbridge', title: 'Loading weight recorded', description: 'WB-39-C-4821 weighed 33.85 MT net at DVC Mejia Weighbridge #2', timestamp: 'Today, 07:40 AM', entityId: 'TRP-2026-1048' },
  { id: 'ACT-3', type: 'delivery', title: 'Delivery confirmed', description: 'TRP-2026-1045 unloaded 33.90 MT at NH-19 Panagarh (POD signed)', timestamp: 'Yesterday, 04:40 PM', entityId: 'TRP-2026-1045' },
  { id: 'ACT-4', type: 'invoice', title: 'Invoice generated', description: 'INV-2026-094 raised for UltraTech Cement Ltd. (₹82,000)', timestamp: '25 Nov, 10:15 AM', entityId: 'INV-2026-094' },
  { id: 'ACT-5', type: 'payment', title: 'Payment received', description: '₹84,000 settled by Shree Cement Ltd. via NEFT (INV-2026-091)', timestamp: '24 Nov, 02:30 PM', entityId: 'INV-2026-091' },
];

const PERF_DATA_7D = [
  { label: '21 Nov', trips: 11, tonnes: 338 },
  { label: '22 Nov', trips: 14, tonnes: 429 },
  { label: '23 Nov', trips: 12, tonnes: 374 },
  { label: '24 Nov', trips: 15, tonnes: 468 },
  { label: '25 Nov', trips: 13, tonnes: 406 },
  { label: '26 Nov', trips: 16, tonnes: 498 },
  { label: '27 Nov', trips: 14, tonnes: 441 },
];

const PERF_DATA_30D = [
  { label: 'W1 Nov', trips: 68, tonnes: 2110 },
  { label: 'W2 Nov', trips: 74, tonnes: 2305 },
  { label: 'W3 Nov', trips: 81, tonnes: 2540 },
  { label: 'W4 Nov', trips: 79, tonnes: 2475 },
];

const PERF_DATA_90D = [
  { label: 'Sep 2026', trips: 264, tonnes: 8180 },
  { label: 'Oct 2026', trips: 289, tonnes: 9015 },
  { label: 'Nov 2026', trips: 302, tonnes: 9430 },
];

const MONTHLY_FINANCE_DATA = [
  { month: 'Jun', revenue: 1420000, expenses: 910000, tonnes: 2280 },
  { month: 'Jul', revenue: 1360000, expenses: 885000, tonnes: 2190 },
  { month: 'Aug', revenue: 1510000, expenses: 940000, tonnes: 2410 },
  { month: 'Sep', revenue: 1680000, expenses: 1020000, tonnes: 2690 },
  { month: 'Oct', revenue: 1790000, expenses: 1095000, tonnes: 2860 },
  { month: 'Nov', revenue: 1920000, expenses: 1140000, tonnes: 3040 },
];

// ============================================================================
// STATUS BADGE HELPER
// ============================================================================

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const styles: Record<string, string> = {
    Created: 'bg-slate-100 text-slate-700 border-slate-200',
    Loading: 'bg-amber-50 text-amber-700 border-amber-200',
    'In Transit': 'bg-blue-50 text-blue-700 border-blue-200',
    Delivered: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Verified: 'bg-teal-50 text-teal-700 border-teal-200',
    Billed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Available: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'On Trip': 'bg-blue-50 text-blue-700 border-blue-200',
    'On Duty': 'bg-blue-50 text-blue-700 border-blue-200',
    Maintenance: 'bg-amber-50 text-amber-700 border-amber-200',
    'On Leave': 'bg-slate-100 text-slate-600 border-slate-200',
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Pending: 'bg-amber-50 text-amber-700 border-amber-200',
    Overdue: 'bg-red-50 text-red-700 border-red-200',
    Matched: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    'Within Tolerance': 'bg-blue-50 text-blue-700 border-blue-200',
    'Discrepancy Flagged': 'bg-red-50 text-red-700 border-red-200',
  };

  const dotColors: Record<string, string> = {
    Created: 'bg-slate-400',
    Loading: 'bg-amber-500',
    'In Transit': 'bg-blue-600',
    Delivered: 'bg-indigo-500',
    Verified: 'bg-teal-600',
    Billed: 'bg-emerald-600',
    Completed: 'bg-emerald-600',
    Available: 'bg-emerald-600',
    'On Trip': 'bg-blue-600',
    'On Duty': 'bg-blue-600',
    Maintenance: 'bg-amber-500',
    'On Leave': 'bg-slate-400',
    Paid: 'bg-emerald-600',
    Pending: 'bg-amber-500',
    Overdue: 'bg-red-600',
    Matched: 'bg-emerald-600',
    'Within Tolerance': 'bg-blue-600',
    'Discrepancy Flagged': 'bg-red-600',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${
        styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColors[status] || 'bg-slate-400'}`} />
      {status}
    </span>
  );
};

// ============================================================================
// MAIN APPLICATION
// ============================================================================

const STORAGE_KEY = 'fatms_demo_state_v1';

export default function App() {
  // Navigation & UI state
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadNotifs, setUnreadNotifs] = useState(3);
  const [dateScope, setDateScope] = useState<'today' | 'week' | 'month'>('today');
  const [perfRange, setPerfRange] = useState<'7d' | '30d' | '90d'>('7d');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Core Domain State (persisted safely in localStorage)
  const [trips, setTrips] = useState<Trip[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.trips)) return parsed.trips;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_TRIPS;
  });

  const [fleet, setFleet] = useState<Vehicle[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.fleet)) return parsed.fleet;
      }
    } catch {
      // ignore
    }
    return INITIAL_FLEET;
  });

  const [drivers, setDrivers] = useState<Driver[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.drivers)) return parsed.drivers;
      }
    } catch {
      // ignore
    }
    return INITIAL_DRIVERS;
  });

  const [weighbridgeRecords, setWeighbridgeRecords] = useState<WeighbridgeRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.weighbridgeRecords)) return parsed.weighbridgeRecords;
      }
    } catch {
      // ignore
    }
    return INITIAL_WEIGHBRIDGE;
  });

  const [invoices, setInvoices] = useState<Invoice[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.invoices)) return parsed.invoices;
      }
    } catch {
      // ignore
    }
    return INITIAL_INVOICES;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.expenses)) return parsed.expenses;
      }
    } catch {
      // ignore
    }
    return INITIAL_EXPENSES;
  });

  const [activities, setActivities] = useState<ActivityItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.activities)) return parsed.activities;
      }
    } catch {
      // ignore
    }
    return INITIAL_ACTIVITIES;
  });

  const [companySettings, setCompanySettings] = useState({
    companyName: 'Sharma Bulk Logistics Pvt. Ltd.',
    ownerName: 'Rajesh Sharma',
    gstin: '19AABCS4821K1Z4',
    baseCity: 'Durgapur, West Bengal',
    defaultRule: 'Lower of Loading & Unloading Net Weight' as VerificationRule,
  });

  // Modals state
  const [createTripOpen, setCreateTripOpen] = useState(false);
  const [addVehicleOpen, setAddVehicleOpen] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [addDriverOpen, setAddDriverOpen] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [addWeighbridgeOpen, setAddWeighbridgeOpen] = useState(false);
  const [previewSlip, setPreviewSlip] = useState<WeighbridgeRecord | null>(null);
  const [confirmDeliveryTrip, setConfirmDeliveryTrip] = useState<Trip | null>(null);
  const [generateInvoiceOpen, setGenerateInvoiceOpen] = useState(false);
  const [preselectedInvoiceTripId, setPreselectedInvoiceTripId] = useState<string>('');
  const [viewInvoice, setViewInvoice] = useState<Invoice | null>(null);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);

  // Module-specific filters
  const [overviewSearch, setOverviewSearch] = useState('');
  const [overviewStatusFilter, setOverviewStatusFilter] = useState<string>('All');
  const [overviewPage, setOverviewPage] = useState(1);

  const [tripSearch, setTripSearch] = useState('');
  const [tripStatusFilter, setTripStatusFilter] = useState<string>('All');
  const [tripDateFilter, setTripDateFilter] = useState<string>('');

  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetStatusFilter, setFleetStatusFilter] = useState<string>('All');
  const [fleetViewMode, setFleetViewMode] = useState<'grid' | 'table'>('grid');

  const [driverSearch, setDriverSearch] = useState('');
  const [driverViewMode, setDriverViewMode] = useState<'grid' | 'table'>('grid');

  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<string>('All');
  const [expenseSearch, setExpenseSearch] = useState('');

  const [reportTruckFilter, setReportTruckFilter] = useState<string>('All');
  const [reportDriverFilter, setReportDriverFilter] = useState<string>('All');
  const [reportProjectFilter, setReportProjectFilter] = useState<string>('All');
  const [reportDateRange, setReportDateRange] = useState<'30d' | '90d' | 'ytd'>('30d');

  // AI Assistant Chat state
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      id: 'ai-welcome',
      role: 'assistant',
      text: 'Hello Rajesh. I can summarize your live demo operations—tonnage transported, overdue invoices, available trucks, or missing delivery slips. Choose a suggested question below or type your own.',
      timestamp: 'Just now',
    },
  ]);
  const [aiInput, setAiInput] = useState('');

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          trips,
          fleet,
          drivers,
          weighbridgeRecords,
          invoices,
          expenses,
          activities,
        })
      );
    } catch {
      // ignore quota/sandbox errors
    }
  }, [trips, fleet, drivers, weighbridgeRecords, invoices, expenses, activities]);

  // Toast helper
  const showToast = (
    title: string,
    description?: string,
    variant: ToastMessage['variant'] = 'success'
  ) => {
    const id = 'toast-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const addActivity = (
    type: ActivityItem['type'],
    title: string,
    description: string,
    entityId?: string
  ) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    setActivities((prev) => [
      {
        id: 'ACT-' + Date.now(),
        type,
        title,
        description,
        timestamp: `Today, ${timeStr}`,
        entityId,
      },
      ...prev.slice(0, 19),
    ]);
  };

  const resetDemoData = () => {
    setTrips(INITIAL_TRIPS);
    setFleet(INITIAL_FLEET);
    setDrivers(INITIAL_DRIVERS);
    setWeighbridgeRecords(INITIAL_WEIGHBRIDGE);
    setInvoices(INITIAL_INVOICES);
    setExpenses(INITIAL_EXPENSES);
    setActivities(INITIAL_ACTIVITIES);
    setSelectedTripId(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast('Demo data reset', 'All records restored to initial presentation state.', 'info');
  };

  // ============================================================================
  // DERIVED KPIs & ANALYTICS
  // ============================================================================

  const kpis = useMemo(() => {
    const totalFleet = fleet.length;
    const activeTrips = trips.filter((t) => t.status !== 'Billed').length;
    const billedInState = trips.filter((t) => t.status === 'Billed').length;
    const completedTrips = HISTORICAL_COMPLETED_TRIPS_BASE + billedInState;
    const pendingPayments = invoices
      .filter((inv) => inv.status === 'Pending' || inv.status === 'Overdue')
      .reduce((sum, inv) => sum + inv.totalAmount, 0);
    const overdueCount = invoices.filter((inv) => inv.status === 'Overdue').length;
    const availableTrucks = fleet.filter((v) => v.status === 'Available').length;
    const totalInvoiced = invoices.reduce((sum, i) => sum + i.totalAmount, 0);
    const amountReceived = invoices
      .filter((i) => i.status === 'Paid')
      .reduce((sum, i) => sum + i.totalAmount, 0);

    return {
      totalFleet,
      activeTrips,
      completedTrips,
      pendingPayments,
      overdueCount,
      availableTrucks,
      totalInvoiced,
      amountReceived,
    };
  }, [fleet, trips, invoices]);

  const statusDistribution = useMemo(() => {
    const inTransit = trips.filter((t) => t.status === 'In Transit').length;
    const loading = trips.filter((t) => t.status === 'Loading' || t.status === 'Created').length;
    const delivered = trips.filter((t) => t.status === 'Delivered' || t.status === 'Verified').length;
    const completed = trips.filter((t) => t.status === 'Billed').length;
    return [
      { name: 'In Transit', value: inTransit, color: '#2563EB' },
      { name: 'Loading', value: loading, color: '#F59E0B' },
      { name: 'Delivered', value: delivered, color: '#6366F1' },
      { name: 'Completed', value: completed, color: '#16A34A' },
    ];
  }, [trips]);

  const perfChartData = useMemo(() => {
    if (perfRange === '7d') return PERF_DATA_7D;
    if (perfRange === '30d') return PERF_DATA_30D;
    return PERF_DATA_90D;
  }, [perfRange]);

  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: { type: string; label: string; sub: string; onSelect: () => void }[] = [];
    trips
      .filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.truckNumber.toLowerCase().includes(q) ||
          t.driverName.toLowerCase().includes(q) ||
          t.destination.toLowerCase().includes(q)
      )
      .slice(0, 4)
      .forEach((t) =>
        results.push({
          type: 'Trip',
          label: `${t.id} · ${t.truckNumber}`,
          sub: `${t.source} → ${t.destination} (${t.status})`,
          onSelect: () => {
            setSelectedTripId(t.id);
            setActiveNav('trips');
            setGlobalSearch('');
            setSearchFocused(false);
          },
        })
      );
    fleet
      .filter((v) => v.regNumber.toLowerCase().includes(q) || v.assignedDriver.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((v) =>
        results.push({
          type: 'Truck',
          label: v.regNumber,
          sub: `${v.type} · ${v.status} · ${v.assignedDriver}`,
          onSelect: () => {
            setActiveNav('fleet');
            setSelectedVehicle(v);
            setGlobalSearch('');
            setSearchFocused(false);
          },
        })
      );
    invoices
      .filter((inv) => inv.id.toLowerCase().includes(q) || inv.clientProject.toLowerCase().includes(q))
      .slice(0, 3)
      .forEach((inv) =>
        results.push({
          type: 'Invoice',
          label: `${inv.id} · ${formatINR(inv.totalAmount)}`,
          sub: `${inv.clientProject} (${inv.status})`,
          onSelect: () => {
            setActiveNav('invoices');
            setViewInvoice(inv);
            setGlobalSearch('');
            setSearchFocused(false);
          },
        })
      );
    return results;
  }, [globalSearch, trips, fleet, invoices]);

  // ============================================================================
  // MUTATION HANDLERS
  // ============================================================================

  const handleCreateTrip = (payload: {
    truckNumber: string;
    driverName: string;
    source: string;
    destination: string;
    clientProject: string;
    expectedQty: number;
    ratePerMT: number;
    verificationRule: VerificationRule;
    date: string;
    notes: string;
  }) => {
    const maxNum = trips.reduce((acc, t) => {
      const m = t.id.match(/(\d+)$/);
      return m ? Math.max(acc, parseInt(m[1], 10)) : acc;
    }, 1048);
    const newId = `TRP-2026-${maxNum + 1}`;
    const driverObj = drivers.find((d) => d.name === payload.driverName);
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const newTrip: Trip = {
      id: newId,
      truckNumber: payload.truckNumber,
      driverName: payload.driverName,
      driverId: driverObj?.id || 'DRV-01',
      source: payload.source,
      destination: payload.destination,
      clientProject: payload.clientProject,
      expectedQty: payload.expectedQty,
      ratePerMT: payload.ratePerMT,
      verificationRule: payload.verificationRule,
      status: 'Created',
      date: payload.date,
      notes: payload.notes || 'Dispatched via FATMS dashboard.',
      timeline: [
        {
          stage: 'Created',
          timestamp: `27 Nov 2026, ${nowTime}`,
          note: `Trip scheduled for ${payload.expectedQty} MT (${payload.source} → ${payload.destination}).`,
        },
      ],
    };

    setTrips((prev) => [newTrip, ...prev]);
    setFleet((prev) =>
      prev.map((v) =>
        v.regNumber === payload.truckNumber ? { ...v, status: 'On Trip', assignedDriver: payload.driverName } : v
      )
    );
    setDrivers((prev) =>
      prev.map((d) => (d.name === payload.driverName ? { ...d, status: 'On Duty' } : d))
    );
    addActivity(
      'trip',
      'New trip created',
      `${newId} assigned to ${payload.truckNumber} (${payload.source} → ${payload.destination})`,
      newId
    );
    setCreateTripOpen(false);
    setSelectedTripId(newId);
    setActiveNav('trips');
    showToast('Trip created successfully', `${newId} is ready for loading dispatch.`);
  };

  const handleAdvanceTripStage = (trip: Trip) => {
    const idx = STAGE_ORDER.indexOf(trip.status);
    if (idx === -1 || idx >= STAGE_ORDER.length - 1) return;
    const nextStage = STAGE_ORDER[idx + 1];

    // If advancing to Delivered, open the Confirm Delivery modal for realistic workflow
    if (nextStage === 'Delivered') {
      setConfirmDeliveryTrip(trip);
      return;
    }

    // If advancing to Billed, open Generate Invoice modal preselected for this trip
    if (nextStage === 'Billed') {
      setPreselectedInvoiceTripId(trip.id);
      setGenerateInvoiceOpen(true);
      return;
    }

    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    let updatedTrip: Trip = { ...trip, status: nextStage };

    if (nextStage === 'Loading') {
      updatedTrip.timeline = [
        ...trip.timeline,
        {
          stage: 'Loading',
          timestamp: `27 Nov 2026, ${nowTime}`,
          note: `Vehicle positioned at ${trip.source} loading bay.`,
        },
      ];
      addActivity('trip', 'Loading started', `${trip.id} (${trip.truckNumber}) entered loading bay at ${trip.source}.`, trip.id);
      showToast('Stage updated to Loading', `${trip.id} is now loading at ${trip.source}.`);
    } else if (nextStage === 'In Transit') {
      const net = trip.loadingNetWeight ?? Number((trip.expectedQty - 0.15).toFixed(2));
      const tare = 14.2;
      const gross = Number((net + tare).toFixed(2));
      const slipName = `WB-SLIP-${trip.id.slice(-4)}.pdf`;
      updatedTrip.loadingNetWeight = net;
      updatedTrip.timeline = [
        ...trip.timeline,
        {
          stage: 'In Transit',
          timestamp: `27 Nov 2026, ${nowTime}`,
          note: `Loading weight ${net.toFixed(2)} MT recorded; vehicle departed for ${trip.destination}.`,
          document: slipName,
        },
      ];
      // Add weighbridge record if not present
      if (!weighbridgeRecords.some((w) => w.tripId === trip.id)) {
        setWeighbridgeRecords((prev) => [
          {
            id: 'WB-' + (9049 + prev.length),
            tripId: trip.id,
            truckNumber: trip.truckNumber,
            grossWeight: gross,
            tareWeight: tare,
            netWeight: net,
            location: `${trip.source} Weighbridge`,
            recordedAt: `27 Nov 2026, ${nowTime}`,
            slipName,
            verificationRule: trip.verificationRule,
          },
          ...prev,
        ]);
      }
      addActivity('weighbridge', 'Loading weight recorded', `${trip.truckNumber} weighed ${net.toFixed(2)} MT net and dispatched (${trip.id}).`, trip.id);
      showToast('Dispatched — In Transit', `Loading weight ${net.toFixed(2)} MT logged for ${trip.id}.`);
    } else if (nextStage === 'Verified') {
      const billable = computeBillableQty(
        trip.verificationRule,
        trip.loadingNetWeight,
        trip.unloadingNetWeight,
        trip.expectedQty
      );
      updatedTrip.verifiedBillableQty = billable;
      updatedTrip.timeline = [
        ...trip.timeline,
        {
          stage: 'Verified',
          timestamp: `27 Nov 2026, ${nowTime}`,
          note: `Reconciled billable quantity: ${billable.toFixed(2)} MT under "${trip.verificationRule}".`,
          document: `RECON-${trip.id.slice(-4)}.pdf`,
        },
      ];
      addActivity('delivery', 'Quantity verified', `${trip.id} reconciled at ${billable.toFixed(2)} MT billable.`, trip.id);
      showToast('Trip verified for billing', `Billable quantity locked at ${billable.toFixed(2)} MT.`);
    }

    setTrips((prev) => prev.map((t) => (t.id === trip.id ? updatedTrip : t)));
  };

  const handleRecordWeighbridge = (payload: {
    tripId: string;
    grossWeight: number;
    tareWeight: number;
    unloadingNetWeight?: number;
    location: string;
    slipName: string;
  }) => {
    const trip = trips.find((t) => t.id === payload.tripId);
    if (!trip) return;
    const net = Number(Math.max(0, payload.grossWeight - payload.tareWeight).toFixed(2));
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const newRecord: WeighbridgeRecord = {
      id: 'WB-' + (9050 + weighbridgeRecords.length),
      tripId: trip.id,
      truckNumber: trip.truckNumber,
      grossWeight: payload.grossWeight,
      tareWeight: payload.tareWeight,
      netWeight: net,
      unloadingNetWeight: payload.unloadingNetWeight,
      location: payload.location,
      recordedAt: `27 Nov 2026, ${nowTime}`,
      slipName: payload.slipName || `WB-SLIP-${trip.id.slice(-4)}.pdf`,
      verificationRule: trip.verificationRule,
    };

    setWeighbridgeRecords((prev) => [newRecord, ...prev]);
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== trip.id) return t;
        const shouldAdvance = t.status === 'Created' || t.status === 'Loading';
        return {
          ...t,
          loadingNetWeight: net,
          unloadingNetWeight: payload.unloadingNetWeight ?? t.unloadingNetWeight,
          status: shouldAdvance ? 'In Transit' : t.status,
          timeline: shouldAdvance
            ? [
                ...t.timeline,
                {
                  stage: 'In Transit',
                  timestamp: `27 Nov 2026, ${nowTime}`,
                  note: `Weighbridge recorded ${net.toFixed(2)} MT net at ${payload.location}.`,
                  document: newRecord.slipName,
                },
              ]
            : t.timeline,
        };
      })
    );
    addActivity('weighbridge', 'Loading weight recorded', `${trip.truckNumber} recorded ${net.toFixed(2)} MT net at ${payload.location}.`, trip.id);
    setAddWeighbridgeOpen(false);
    showToast('Weighbridge slip saved', `Net weight ${net.toFixed(2)} MT recorded for ${trip.id}.`);
  };

  const handleConfirmDelivery = (payload: {
    tripId: string;
    deliveredQty: number;
    receiverName: string;
    receiverDesignation: string;
    slipName: string;
  }) => {
    const trip = trips.find((t) => t.id === payload.tripId);
    if (!trip) return;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const deliveredAt = `27 Nov 2026, ${nowTime}`;

    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== trip.id) return t;
        const alreadyHasDelivered = t.timeline.some((s) => s.stage === 'Delivered');
        return {
          ...t,
          unloadingNetWeight: payload.deliveredQty,
          receiverName: payload.receiverName,
          receiverDesignation: payload.receiverDesignation,
          deliverySlip: payload.slipName,
          deliveredAt,
          hasDeliveryPhoto: true,
          status: 'Delivered',
          timeline: alreadyHasDelivered
            ? t.timeline.map((s) =>
                s.stage === 'Delivered'
                  ? {
                      ...s,
                      timestamp: deliveredAt,
                      note: `Unloaded ${payload.deliveredQty.toFixed(2)} MT; acknowledged by ${payload.receiverName}.`,
                      document: payload.slipName,
                    }
                  : s
              )
            : [
                ...t.timeline,
                {
                  stage: 'Delivered',
                  timestamp: deliveredAt,
                  note: `Unloaded ${payload.deliveredQty.toFixed(2)} MT; acknowledged by ${payload.receiverName}.`,
                  document: payload.slipName,
                },
              ],
        };
      })
    );

    // Sync unloading weight into weighbridge record if exists
    setWeighbridgeRecords((prev) =>
      prev.map((w) => (w.tripId === trip.id ? { ...w, unloadingNetWeight: payload.deliveredQty } : w))
    );

    // Free up truck & driver
    setFleet((prev) =>
      prev.map((v) => (v.regNumber === trip.truckNumber ? { ...v, status: 'Available' } : v))
    );
    setDrivers((prev) =>
      prev.map((d) =>
        d.name === trip.driverName ? { ...d, status: 'Available', tripsCompleted: d.tripsCompleted + 1 } : d
      )
    );

    addActivity(
      'delivery',
      'Delivery confirmed',
      `${trip.id} delivered ${payload.deliveredQty.toFixed(2)} MT to ${trip.destination} (Signed by ${payload.receiverName}).`,
      trip.id
    );
    setConfirmDeliveryTrip(null);
    showToast('Delivery confirmed', `${trip.id} marked Delivered and ${trip.truckNumber} is now Available.`);
  };

  const handleGenerateInvoice = (tripId: string) => {
    const trip = trips.find((t) => t.id === tripId);
    if (!trip) return;
    const billableQty =
      trip.verifiedBillableQty ??
      computeBillableQty(trip.verificationRule, trip.loadingNetWeight, trip.unloadingNetWeight, trip.expectedQty);
    const totalAmount = Math.round(billableQty * trip.ratePerMT);
    const newInvId = `INV-2026-0${95 + invoices.length - INITIAL_INVOICES.length}`;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

    const newInvoice: Invoice = {
      id: newInvId,
      clientProject: trip.clientProject,
      tripId: trip.id,
      billingBasis: trip.verificationRule,
      billableQty,
      rate: trip.ratePerMT,
      totalAmount,
      invoiceDate: '2026-11-27',
      dueDate: '2026-12-12',
      status: 'Pending',
    };

    setInvoices((prev) => [newInvoice, ...prev]);
    setTrips((prev) =>
      prev.map((t) => {
        if (t.id !== trip.id) return t;
        const timeline = [...t.timeline];
        if (!timeline.some((s) => s.stage === 'Verified')) {
          timeline.push({
            stage: 'Verified',
            timestamp: `27 Nov 2026, ${nowTime}`,
            note: `Verified ${billableQty.toFixed(2)} MT under ${trip.verificationRule}.`,
          });
        }
        timeline.push({
          stage: 'Billed',
          timestamp: `27 Nov 2026, ${nowTime}`,
          note: `Invoice ${newInvId} raised for ${formatINR(totalAmount)}.`,
          document: `${newInvId}.pdf`,
        });
        return {
          ...t,
          verifiedBillableQty: billableQty,
          status: 'Billed',
          timeline,
        };
      })
    );
    setFleet((prev) =>
      prev.map((v) => (v.regNumber === trip.truckNumber ? { ...v, status: 'Available' } : v))
    );

    addActivity(
      'invoice',
      'Invoice generated',
      `${newInvId} raised for ${trip.clientProject} (${formatINR(totalAmount)}) on ${trip.id}.`,
      newInvId
    );
    setGenerateInvoiceOpen(false);
    setPreselectedInvoiceTripId('');
    showToast('Invoice generated', `${newInvId} for ${formatINR(totalAmount)} added to Receivables.`);
  };

  const handleMarkInvoicePaid = (invoiceId: string) => {
    const target = invoices.find((i) => i.id === invoiceId);
    if (!target || target.status === 'Paid') return;
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === invoiceId ? { ...inv, status: 'Paid', paidDate: '2026-11-27' } : inv
      )
    );
    if (viewInvoice?.id === invoiceId) {
      setViewInvoice({ ...target, status: 'Paid', paidDate: '2026-11-27' });
    }
    addActivity(
      'payment',
      'Payment received',
      `${formatINR(target.totalAmount)} received from ${target.clientProject} (${target.id}).`,
      target.id
    );
    showToast('Payment recorded', `${target.id} (${formatINR(target.totalAmount)}) marked as Paid.`);
  };

  const handleDownloadInvoiceDoc = (inv: Invoice) => {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${inv.id}</title>
    <style>body{font-family:Inter,Arial,sans-serif;color:#172033;padding:40px;max-width:760px;margin:auto}
    .hdr{display:flex;justify-content:space-between;border-bottom:2px solid #172B4D;padding-bottom:16px;margin-bottom:24px}
    h1{margin:0;color:#172B4D;font-size:22px}table{width:100%;border-collapse:collapse;margin-top:20px}
    th,td{border:1px solid #E5EAF1;padding:10px;text-align:left;font-size:13px}th{background:#F5F7FA}
    .total{font-size:18px;font-weight:700;text-align:right;margin-top:20px;color:#172B4D}</style></head>
    <body><div class="hdr"><div><h1>${companySettings.companyName}</h1><p style="margin:4px 0;color:#64748B;font-size:12px">GSTIN: ${companySettings.gstin} · ${companySettings.baseCity}</p></div>
    <div style="text-align:right"><strong>TAX INVOICE (DEMO)</strong><br/>${inv.id}<br/>Date: ${inv.invoiceDate}</div></div>
    <p><strong>Billed To:</strong> ${inv.clientProject}<br/><strong>Trip Reference:</strong> ${inv.tripId}<br/><strong>Contract Billing Basis:</strong> ${inv.billingBasis}<br/><strong>Status:</strong> ${inv.status}</p>
    <table><thead><tr><th>Description</th><th>Verified Billable Qty</th><th>Contract Rate</th><th>Amount (INR)</th></tr></thead>
    <tbody><tr><td>Fly Ash Bulk Transportation (${inv.tripId})</td><td>${inv.billableQty.toFixed(2)} MT</td><td>₹${inv.rate}/MT</td><td>${formatINR(inv.totalAmount)}</td></tr></tbody></table>
    <div class="total">Total Payable: ${formatINR(inv.totalAmount)}</div>
    <p style="margin-top:32px;font-size:11px;color:#64748B">Generated via FATMS Demo Mode — Illustrative document for demonstration purposes.</p></body></html>`;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.id}-FATMS-Demo.html`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Demo invoice downloaded', `${inv.id}-FATMS-Demo.html saved to your device.`, 'info');
  };

  const handleAddVehicle = (v: Omit<Vehicle, 'id' | 'odometerKm' | 'lastServiceDate'>) => {
    const newV: Vehicle = {
      ...v,
      id: 'VEH-' + (fleet.length + 1),
      odometerKm: 12400,
      lastServiceDate: '2026-11-20',
    };
    setFleet((prev) => [newV, ...prev]);
    addActivity('fleet', 'Vehicle added to fleet', `${v.regNumber} (${v.type}, ${v.capacityMT} MT) registered.`, newV.id);
    setAddVehicleOpen(false);
    showToast('Truck added to fleet', `${v.regNumber} is now visible in Fleet Management.`);
  };

  const handleAddDriver = (d: Omit<Driver, 'id' | 'tripsCompleted' | 'joinedDate'>) => {
    const newD: Driver = {
      ...d,
      id: 'DRV-' + (drivers.length + 1),
      tripsCompleted: 0,
      joinedDate: '2026-11-27',
    };
    setDrivers((prev) => [newD, ...prev]);
    addActivity('fleet', 'Driver onboarded', `${d.name} (${d.licenceNumber}) assigned to ${d.assignedTruck || 'Standby'}.`, newD.id);
    setAddDriverOpen(false);
    showToast('Driver profile created', `${d.name} added to Driver Management.`);
  };

  const handleAddExpense = (exp: Omit<Expense, 'id'>) => {
    const newExp: Expense = {
      ...exp,
      id: 'EXP-' + (411 + expenses.length),
    };
    setExpenses((prev) => [newExp, ...prev]);
    addActivity('expense', 'Expense logged', `${exp.category} of ${formatINR(exp.amount)} logged for ${exp.truckNumber}.`, newExp.id);
    setAddExpenseOpen(false);
    showToast('Expense recorded', `${formatINR(exp.amount)} (${exp.category}) added to ledger.`);
  };

  const handleExportReportsCSV = (filteredTrips: Trip[]) => {
    const headers = ['Trip ID', 'Date', 'Truck Number', 'Driver', 'Source', 'Destination', 'Client/Project', 'Expected MT', 'Verified MT', 'Rate (INR/MT)', 'Status'];
    const rows = filteredTrips.map((t) => [
      t.id,
      t.date,
      t.truckNumber,
      t.driverName,
      `"${t.source}"`,
      `"${t.destination}"`,
      `"${t.clientProject}"`,
      t.expectedQty,
      t.verifiedBillableQty ?? t.unloadingNetWeight ?? t.loadingNetWeight ?? '',
      t.ratePerMT,
      t.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `FATMS-Operations-Report-2026-11-27.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV report exported', `Exported ${filteredTrips.length} trip records.`);
  };

  // ============================================================================
  // AI ASSISTANT DEMO QUERY ENGINE (Reads Live Demo State)
  // ============================================================================

  const handleAskAI = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: 'u-' + Date.now(),
      role: 'user',
      text: trimmed,
      timestamp: nowTime,
    };

    const q = trimmed.toLowerCase();
    let replyText = '';
    let metrics: ChatMessage['metrics'] = [];
    let actionLink: ChatMessage['actionLink'] | undefined;

    if (q.includes('tonne') || q.includes('quantity') || q.includes('transport')) {
      const liveMT = trips.reduce(
        (sum, t) => sum + (t.verifiedBillableQty ?? t.unloadingNetWeight ?? t.loadingNetWeight ?? t.expectedQty),
        0
      );
      const monthlyTotal = Math.round(2620 + liveMT);
      replyText = `Based on the current demo dataset for November 2026, your fleet has transported ${monthlyTotal.toLocaleString('en-IN')} MT across ${kpis.completedTrips + kpis.activeTrips} logged trips (${liveMT.toFixed(1)} MT from the ${trips.length} active/recent dispatches in your live table). DVC Mejia TPS and NTPC Farakka account for the highest volume.`;
      metrics = [
        { label: 'Monthly Volume', value: `${monthlyTotal.toLocaleString('en-IN')} MT`, tone: 'default' },
        { label: 'Active Dispatches', value: `${kpis.activeTrips} Trips`, tone: 'default' },
        { label: 'Avg Load / Trip', value: `${(liveMT / Math.max(1, trips.length)).toFixed(1)} MT`, tone: 'green' },
      ];
      actionLink = { label: 'Open Reports & Analytics', target: 'reports' };
    } else if (q.includes('overdue') || q.includes('unpaid') || q.includes('pending')) {
      const overdue = invoices.filter((i) => i.status === 'Overdue');
      const pending = invoices.filter((i) => i.status === 'Pending');
      if (overdue.length > 0) {
        const list = overdue.map((i) => `${i.id} (${i.clientProject} — ${formatINR(i.totalAmount)}, due ${i.dueDate})`).join('; ');
        replyText = `There ${overdue.length === 1 ? 'is' : 'are'} ${overdue.length} overdue invoice${overdue.length > 1 ? 's' : ''} requiring follow-up: ${list}. Additionally, ${pending.length} pending invoice${pending.length !== 1 ? 's' : ''} total ${formatINR(pending.reduce((s, i) => s + i.totalAmount, 0))}.`;
      } else {
        replyText = `Great news — there are currently 0 overdue invoices in your demo ledger. Pending receivables stand at ${formatINR(kpis.pendingPayments)}.`;
      }
      metrics = [
        { label: 'Overdue Invoices', value: String(overdue.length), tone: overdue.length > 0 ? 'red' : 'green' },
        { label: 'Overdue Value', value: formatINR(overdue.reduce((s, i) => s + i.totalAmount, 0)), tone: overdue.length > 0 ? 'red' : 'green' },
        { label: 'Total Outstanding', value: formatINR(kpis.pendingPayments), tone: 'amber' },
      ];
      actionLink = { label: 'Review Invoices', target: 'invoices' };
    } else if (q.includes('missing') || q.includes('document') || q.includes('slip') || q.includes('pod')) {
      const missingDocs = trips.filter(
        (t) =>
          (t.status === 'Delivered' && (!t.deliverySlip || !t.hasDeliveryPhoto)) ||
          (t.status === 'In Transit' && !t.deliverySlip)
      );
      const deliveredMissing = trips.filter((t) => t.status === 'Delivered' && (!t.deliverySlip || !t.hasDeliveryPhoto));
      replyText =
        deliveredMissing.length > 0
          ? `${deliveredMissing.length} delivered trip${deliveredMissing.length > 1 ? 's are' : ' is'} missing signed POD / photo attachments (${deliveredMissing.map((t) => `${t.id} · ${t.truckNumber}`).join(', ')}), and ${missingDocs.length - deliveredMissing.length} in-transit trips are awaiting delivery confirmation.`
          : `All delivered trips currently have signed POD documents attached. ${missingDocs.length} in-transit trips are awaiting arrival confirmation.`;
      metrics = [
        { label: 'Delivered Missing POD', value: String(deliveredMissing.length), tone: deliveredMissing.length > 0 ? 'red' : 'green' },
        { label: 'In Transit Awaiting POD', value: String(trips.filter((t) => t.status === 'In Transit').length), tone: 'amber' },
      ];
      actionLink = { label: 'Go to Deliveries', target: 'deliveries' };
    } else if (q.includes('available') || q.includes('truck') || q.includes('fleet')) {
      const avail = fleet.filter((v) => v.status === 'Available');
      const maint = fleet.filter((v) => v.status === 'Maintenance');
      replyText = `${avail.length} of your ${fleet.length} trucks are currently Available for immediate dispatch: ${avail.map((v) => `${v.regNumber} (${v.type})`).join(', ')}. ${maint.length} trucks are in Maintenance (${maint.map((v) => v.regNumber).join(', ')}).`;
      metrics = [
        { label: 'Available Now', value: `${avail.length} Trucks`, tone: 'green' },
        { label: 'On Trip', value: `${fleet.filter((v) => v.status === 'On Trip').length} Trucks`, tone: 'default' },
        { label: 'In Maintenance', value: `${maint.length} Trucks`, tone: 'amber' },
      ];
      actionLink = { label: 'Open Fleet Management', target: 'fleet' };
    } else if (q.includes('revenue') || q.includes('income') || q.includes('profit') || q.includes('expense')) {
      const totalExp = expenses.reduce((s, e) => s + e.amount, 0);
      const netEst = kpis.totalInvoiced - totalExp;
      replyText = `For the current demo billing ledger, total invoiced revenue is ${formatINR(kpis.totalInvoiced)} (${formatINR(kpis.amountReceived)} received, ${formatINR(kpis.pendingPayments)} outstanding). Logged fleet expenses total ${formatINR(totalExp)}, leaving a recorded operating surplus of ${formatINR(netEst)}.`;
      metrics = [
        { label: 'Total Invoiced', value: formatINR(kpis.totalInvoiced), tone: 'default' },
        { label: 'Amount Received', value: formatINR(kpis.amountReceived), tone: 'green' },
        { label: 'Logged Expenses', value: formatINR(totalExp), tone: 'amber' },
      ];
      actionLink = { label: 'View Financial Reports', target: 'reports' };
    } else {
      replyText = `Here is a quick snapshot from your live demo workspace: ${kpis.totalFleet} trucks in fleet (${kpis.availableTrucks} available), ${kpis.activeTrips} active trips, ${kpis.completedTrips} completed trips, and ${formatINR(kpis.pendingPayments)} in pending payments. Try asking about overdue invoices, available trucks, tonnage, or missing delivery documents.`;
      metrics = [
        { label: 'Active Trips', value: String(kpis.activeTrips).padStart(2, '0') },
        { label: 'Available Trucks', value: String(kpis.availableTrucks), tone: 'green' },
        { label: 'Pending Payments', value: formatINR(kpis.pendingPayments), tone: 'amber' },
      ];
    }

    const assistantMsg: ChatMessage = {
      id: 'a-' + (Date.now() + 1),
      role: 'assistant',
      text: replyText,
      timestamp: nowTime,
      metrics,
      actionLink,
    };

    setAiMessages((prev) => [...prev, userMsg, assistantMsg]);
    setAiInput('');
  };

  // ============================================================================
  // NAVIGATION CONFIG
  // ============================================================================

  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'trips', label: 'Trips', icon: Route, badge: kpis.activeTrips },
    { id: 'fleet', label: 'Fleet', icon: Truck },
    { id: 'drivers', label: 'Drivers', icon: Users },
    { id: 'weighbridge', label: 'Weighbridge', icon: Scale },
    { id: 'deliveries', label: 'Deliveries', icon: PackageCheck },
    { id: 'invoices', label: 'Invoices', icon: FileText, badge: kpis.overdueCount > 0 ? kpis.overdueCount : undefined },
    { id: 'expenses', label: 'Expenses', icon: Wallet },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'ai', label: 'AI Assistant', icon: Sparkles },
  ];

  const sectionLabelMap: Record<NavSection, string> = {
    overview: 'Overview',
    trips: 'Trips',
    fleet: 'Fleet Management',
    drivers: 'Driver Management',
    weighbridge: 'Weighbridge',
    deliveries: 'Deliveries',
    invoices: 'Invoices',
    expenses: 'Expenses',
    reports: 'Reports & Analytics',
    ai: 'AI Assistant',
    settings: 'Settings',
  };

  const navigateTo = (sec: NavSection) => {
    setActiveNav(sec);
    if (sec !== 'trips') setSelectedTripId(null);
    setMobileMenuOpen(false);
  };

  // ============================================================================
  // SUB-VIEWS
  // ============================================================================

  const renderOverview = () => {
    const filteredOverviewTrips = trips.filter((t) => {
      const matchesStatus =
        overviewStatusFilter === 'All' ||
        (overviewStatusFilter === 'Completed' ? t.status === 'Billed' : t.status === overviewStatusFilter);
      const q = overviewSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        t.id.toLowerCase().includes(q) ||
        t.truckNumber.toLowerCase().includes(q) ||
        t.driverName.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });

    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(filteredOverviewTrips.length / pageSize));
    const safePage = Math.min(overviewPage, totalPages);
    const paginatedTrips = filteredOverviewTrips.slice((safePage - 1) * pageSize, safePage * pageSize);

    return (
      <div className="space-y-6">
        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#172033]">
              Good Morning, Rajesh
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Here&apos;s what&apos;s happening with your transportation operations today.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center bg-white border border-[#E5EAF1] rounded-xl p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This Week' },
                  { id: 'month', label: 'This Month' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setDateScope(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    dateScope === opt.id
                      ? 'bg-[#172B4D] text-white'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setCreateTripOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-[0_1px_2px_rgba(37,99,235,0.25)] transition-all"
            >
              <Plus className="w-4 h-4" />
              Create New Trip
            </button>
          </div>
        </div>

        {/* 4 Primary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* KPI 1: Total Fleet */}
          <button
            onClick={() => navigateTo('fleet')}
            className="text-left bg-white border border-[#E5EAF1] hover:border-[#CBD5E1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#64748B]">
                Total Fleet
              </span>
              <div className="w-9 h-9 rounded-lg bg-slate-100 text-[#172B4D] flex items-center justify-center group-hover:bg-[#172B4D] group-hover:text-white transition-colors">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#172033] tabular-nums">
                {kpis.totalFleet} Trucks
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#16A34A] bg-emerald-50 px-1.5 py-0.5 rounded-md">
                <ArrowUpRight className="w-3 h-3" />
                {kpis.availableTrucks} Free
              </span>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              {fleet.filter((v) => v.status === 'On Trip').length} on trip ·{' '}
              {fleet.filter((v) => v.status === 'Maintenance').length} in maintenance
            </p>
          </button>

          {/* KPI 2: Active Trips */}
          <button
            onClick={() => navigateTo('trips')}
            className="text-left bg-white border border-[#E5EAF1] hover:border-[#CBD5E1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#64748B]">
                Active Trips
              </span>
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
                <Route className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#172033] tabular-nums">
                {String(kpis.activeTrips).padStart(2, '0')}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#2563EB] bg-blue-50 px-1.5 py-0.5 rounded-md">
                Live Dispatch
              </span>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              {trips.filter((t) => t.status === 'In Transit').length} in transit ·{' '}
              {trips.filter((t) => t.status === 'Loading').length} loading at plant
            </p>
          </button>

          {/* KPI 3: Completed Trips */}
          <button
            onClick={() => navigateTo('reports')}
            className="text-left bg-white border border-[#E5EAF1] hover:border-[#CBD5E1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#64748B]">
                Completed Trips
              </span>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-[#16A34A] flex items-center justify-center group-hover:bg-[#16A34A] group-hover:text-white transition-colors">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#172033] tabular-nums">
                {kpis.completedTrips}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#16A34A] bg-emerald-50 px-1.5 py-0.5 rounded-md">
                <ArrowUpRight className="w-3 h-3" />
                +11.4%
              </span>
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Verified &amp; billed dispatches this cycle
            </p>
          </button>

          {/* KPI 4: Pending Payments */}
          <button
            onClick={() => navigateTo('invoices')}
            className="text-left bg-white border border-[#E5EAF1] hover:border-[#CBD5E1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all group"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[#64748B]">
                Pending Payments
              </span>
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-[#F59E0B] flex items-center justify-center group-hover:bg-[#F59E0B] group-hover:text-white transition-colors">
                <IndianRupee className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-[#172033] tabular-nums">
                {formatINR(kpis.pendingPayments)}
              </span>
              {kpis.overdueCount > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#DC2626] bg-red-50 px-1.5 py-0.5 rounded-md">
                  {kpis.overdueCount} Overdue
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-xs font-medium text-[#16A34A] bg-emerald-50 px-1.5 py-0.5 rounded-md">
                  On Track
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-[#64748B]">
              Across {invoices.filter((i) => i.status !== 'Paid').length} open client invoices
            </p>
          </button>
        </div>

        {/* Operational Analytics: Two-Column */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left: Transportation Performance */}
          <div className="lg:col-span-2 bg-white border border-[#E5EAF1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#172033]">
                  Transportation Performance
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Daily trips dispatched vs. metric tonnes (MT) transported
                </p>
              </div>
              <div className="inline-flex items-center bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg p-0.5 self-start">
                {(
                  [
                    { id: '7d', label: '7 Days' },
                    { id: '30d', label: '30 Days' },
                    { id: '90d', label: '90 Days' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setPerfRange(r.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                      perfRange === r.id
                        ? 'bg-white text-[#172033] shadow-sm'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={perfChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5EAF1',
                      borderRadius: '10px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Bar yAxisId="left" dataKey="tonnes" name="Tonnes (MT)" fill="#172B4D" radius={[6, 6, 0, 0]} barSize={26} />
                  <Line yAxisId="right" type="monotone" dataKey="trips" name="Trips" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3.5, fill: '#2563EB' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right: Trip Status Distribution */}
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col">
            <div>
              <h2 className="text-base font-semibold text-[#172033]">
                Trip Status Distribution
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Live breakdown of active &amp; recent trips
              </p>
            </div>
            <div className="h-52 w-full mt-2 relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {statusDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E5EAF1',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-2xl font-semibold text-[#172033] tabular-nums">
                  {trips.length}
                </span>
                <span className="text-[11px] text-[#64748B]">Tracked Trips</span>
              </div>
            </div>
            <div className="mt-auto grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E5EAF1]">
              {statusDistribution.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs px-2 py-1.5 rounded-lg bg-[#F5F7FA]">
                  <span className="flex items-center gap-1.5 text-[#172033] font-medium">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                  <span className="font-semibold text-[#172033] tabular-nums">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Two-Column: Recent Trips Table & Activity Timeline */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Recent Trips Table */}
          <div className="xl:col-span-2 bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
            <div className="p-5 border-b border-[#E5EAF1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#172033]">Recent Trips</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Click any trip to inspect weighbridge slips, POD, and stage progression
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={overviewSearch}
                    onChange={(e) => {
                      setOverviewSearch(e.target.value);
                      setOverviewPage(1);
                    }}
                    placeholder="Search trip, truck..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] w-44"
                  />
                </div>
                <select
                  value={overviewStatusFilter}
                  onChange={(e) => {
                    setOverviewStatusFilter(e.target.value);
                    setOverviewPage(1);
                  }}
                  className="px-2.5 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033] focus:outline-none"
                >
                  <option value="All">All Statuses</option>
                  <option value="Loading">Loading</option>
                  <option value="In Transit">In Transit</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Verified">Verified</option>
                  <option value="Completed">Completed / Billed</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Trip ID</th>
                    <th className="py-3 px-4">Truck &amp; Driver</th>
                    <th className="py-3 px-4">Route</th>
                    <th className="py-3 px-4">Qty</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] text-xs">
                  {paginatedTrips.map((trip) => (
                    <tr
                      key={trip.id}
                      className="hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      onClick={() => {
                        setSelectedTripId(trip.id);
                        setActiveNav('trips');
                      }}
                    >
                      <td className="py-3.5 px-4 font-semibold text-[#172B4D] tabular-nums whitespace-nowrap">
                        {trip.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#172033] tabular-nums">{trip.truckNumber}</div>
                        <div className="text-[11px] text-[#64748B]">{trip.driverName}</div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[210px]">
                        <div className="text-[#172033] truncate font-medium">{trip.source}</div>
                        <div className="text-[11px] text-[#64748B] truncate flex items-center gap-1">
                          <ArrowRight className="w-3 h-3 shrink-0 text-[#94A3B8]" />
                          {trip.destination}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#172033] tabular-nums whitespace-nowrap">
                        {(trip.verifiedBillableQty ?? trip.loadingNetWeight ?? trip.expectedQty).toFixed(2)} MT
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={trip.status} />
                      </td>
                      <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                        {trip.date}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTripId(trip.id);
                            setActiveNav('trips');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#2563EB] hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          View
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedTrips.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-[#64748B]">
                        No trips match your current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-5 py-3 border-t border-[#E5EAF1] flex items-center justify-between text-xs text-[#64748B] bg-[#F8FAFC]">
              <span>
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredOverviewTrips.length)} of{' '}
                {filteredOverviewTrips.length} trips
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={safePage <= 1}
                  onClick={() => setOverviewPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-medium text-[#172033] tabular-nums">
                  {safePage} / {totalPages}
                </span>
                <button
                  disabled={safePage >= totalPages}
                  onClick={() => setOverviewPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-[#E5EAF1] bg-white disabled:opacity-40 hover:bg-slate-50"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Recent Activity Timeline */}
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#172033]">Recent Activity</h2>
                <p className="text-xs text-[#64748B] mt-0.5">Live operational audit trail</p>
              </div>
              <span className="text-[11px] font-medium text-[#16A34A] bg-emerald-50 px-2 py-0.5 rounded-full">
                Live Sync
              </span>
            </div>
            <div className="space-y-4 overflow-y-auto max-h-[420px] pr-1">
              {activities.slice(0, 8).map((act, idx) => {
                const iconMap = {
                  trip: { icon: Route, bg: 'bg-blue-50 text-[#2563EB]' },
                  weighbridge: { icon: Scale, bg: 'bg-amber-50 text-[#F59E0B]' },
                  delivery: { icon: PackageCheck, bg: 'bg-indigo-50 text-indigo-600' },
                  invoice: { icon: FileText, bg: 'bg-slate-100 text-[#172B4D]' },
                  payment: { icon: CheckCircle2, bg: 'bg-emerald-50 text-[#16A34A]' },
                  fleet: { icon: Truck, bg: 'bg-slate-100 text-[#172B4D]' },
                  expense: { icon: Wallet, bg: 'bg-rose-50 text-rose-600' },
                };
                const IconComp = iconMap[act.type].icon;
                return (
                  <div key={act.id} className="relative flex gap-3">
                    {idx < Math.min(activities.length, 8) - 1 && (
                      <span className="absolute left-4 top-8 bottom-[-16px] w-px bg-[#E5EAF1]" />
                    )}
                    <div
                      className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${iconMap[act.type].bg}`}
                    >
                      <IconComp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#172033]">{act.title}</p>
                        <span className="text-[11px] text-[#64748B] whitespace-nowrap">{act.timestamp}</span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{act.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // TRIP MANAGEMENT (LIST + DETAIL VIEW)
  // ============================================================================

  const renderTrips = () => {
    const selectedTrip = selectedTripId ? trips.find((t) => t.id === selectedTripId) : null;

    if (selectedTrip) {
      const currentIdx = STAGE_ORDER.indexOf(selectedTrip.status);
      const nextStage = currentIdx < STAGE_ORDER.length - 1 ? STAGE_ORDER[currentIdx + 1] : null;
      const estimatedBillable =
        selectedTrip.verifiedBillableQty ??
        computeBillableQty(
          selectedTrip.verificationRule,
          selectedTrip.loadingNetWeight,
          selectedTrip.unloadingNetWeight,
          selectedTrip.expectedQty
        );
      const estRevenue = Math.round(estimatedBillable * selectedTrip.ratePerMT);

      const nextActionLabels: Record<TripStage, string> = {
        Created: 'Start Loading at Plant',
        Loading: 'Record Loading Weight & Dispatch',
        'In Transit': 'Confirm Delivery & POD',
        Delivered: 'Verify Quantity for Billing',
        Verified: 'Generate Client Invoice',
        Billed: 'Completed',
      };

      return (
        <div className="space-y-6">
          {/* Header & Back */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedTripId(null)}
                className="p-2 rounded-xl bg-white border border-[#E5EAF1] hover:bg-slate-50 text-[#172033]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-semibold text-[#172033] tabular-nums">
                    {selectedTrip.id}
                  </h1>
                  <StatusBadge status={selectedTrip.status} />
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  {selectedTrip.source} → {selectedTrip.destination} · Scheduled {selectedTrip.date}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {selectedTrip.status !== 'Billed' && (
                <button
                  onClick={() => handleAdvanceTripStage(selectedTrip)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {nextActionLabels[selectedTrip.status]}
                </button>
              )}
              {selectedTrip.status === 'Billed' && (
                <button
                  onClick={() => {
                    const inv = invoices.find((i) => i.tripId === selectedTrip.id);
                    if (inv) {
                      setViewInvoice(inv);
                      setActiveNav('invoices');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#172B4D] hover:bg-[#0F1F38] text-white text-sm font-medium rounded-xl"
                >
                  <FileText className="w-4 h-4" />
                  View Linked Invoice
                </button>
              )}
            </div>
          </div>

          {/* Trip Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Assigned Truck &amp; Driver
              </p>
              <p className="text-base font-semibold text-[#172033] mt-1.5 tabular-nums">
                {selectedTrip.truckNumber}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5">{selectedTrip.driverName}</p>
            </div>
            <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Quantity (MT)
              </p>
              <p className="text-base font-semibold text-[#172033] mt-1.5 tabular-nums">
                {estimatedBillable.toFixed(2)} MT
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                Exp: {selectedTrip.expectedQty} · Load: {formatMT(selectedTrip.loadingNetWeight)} · Unload:{' '}
                {formatMT(selectedTrip.unloadingNetWeight)}
              </p>
            </div>
            <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Contract Rate &amp; Value
              </p>
              <p className="text-base font-semibold text-[#172033] mt-1.5 tabular-nums">
                {formatINR(estRevenue)}
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                ₹{selectedTrip.ratePerMT}/MT · {selectedTrip.clientProject}
              </p>
            </div>
            <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Tender Verification Rule
              </p>
              <p className="text-xs font-semibold text-[#172B4D] mt-1.5 leading-snug">
                {selectedTrip.verificationRule}
              </p>
              <p className="text-[11px] text-[#64748B] mt-1">Governs billable quantity</p>
            </div>
          </div>

          {/* Visual 6-Stage Progress Tracker */}
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-6 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <h2 className="text-base font-semibold text-[#172033]">
                  End-to-End Transportation Progress
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Interactive workflow — advance stages using the button above to simulate real operations
                </p>
              </div>
              {nextStage && (
                <span className="text-xs text-[#2563EB] bg-blue-50 border border-blue-100 px-3 py-1 rounded-full font-medium">
                  Next Stage: {nextStage}
                </span>
              )}
            </div>

            {/* Horizontal Stepper Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-8">
              {STAGE_ORDER.map((stage, i) => {
                const isDone = i < currentIdx;
                const isCurrent = i === currentIdx;
                const record = selectedTrip.timeline.find((t) => t.stage === stage);
                return (
                  <div
                    key={stage}
                    className={`rounded-xl p-3.5 border transition-all ${
                      isCurrent
                        ? 'bg-blue-50/60 border-[#2563EB] ring-1 ring-[#2563EB]/20'
                        : isDone
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-[#F8FAFC] border-[#E5EAF1] opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center ${
                          isDone
                            ? 'bg-[#16A34A] text-white'
                            : isCurrent
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : i + 1}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        {isDone ? 'Done' : isCurrent ? 'Active' : 'Pending'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#172033]">{stage}</p>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-snug">
                      {record ? record.timestamp : 'Awaiting stage'}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Detailed Stage Logs & Supporting Docs */}
            <div className="border-t border-[#E5EAF1] pt-5">
              <h3 className="text-sm font-semibold text-[#172033] mb-4">
                Stage Logs &amp; Supporting Documents
              </h3>
              <div className="space-y-4">
                {selectedTrip.timeline.map((rec, idx) => (
                  <div
                    key={rec.stage + idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#172B4D] text-white flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#172033]">{rec.stage}</span>
                          <span className="text-[11px] text-[#64748B]">· {rec.timestamp}</span>
                        </div>
                        <p className="text-xs text-[#64748B] mt-0.5">{rec.note}</p>
                      </div>
                    </div>
                    {rec.document && (
                      <button
                        onClick={() =>
                          showToast('Document preview', `Opened ${rec.document} (Demo attachment).`, 'info')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E5EAF1] hover:border-[#2563EB] text-xs font-medium text-[#172B4D] self-start sm:self-center shrink-0"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-[#2563EB]" />
                        {rec.document}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {selectedTrip.notes && (
                <div className="mt-4 p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    <strong>Dispatch Note:</strong> {selectedTrip.notes}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    const filteredTrips = trips.filter((t) => {
      const q = tripSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.id.toLowerCase().includes(q) ||
        t.truckNumber.toLowerCase().includes(q) ||
        t.driverName.toLowerCase().includes(q) ||
        t.source.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q);
      const matchStatus = tripStatusFilter === 'All' || t.status === tripStatusFilter;
      const matchDate = !tripDateFilter || t.date === tripDateFilter;
      return matchSearch && matchStatus && matchDate;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Trip Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Track every load from power plant gate pass to final billing reconciliation
            </p>
          </div>
          <button
            onClick={() => setCreateTripOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Create New Trip
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tripSearch}
                onChange={(e) => setTripSearch(e.target.value)}
                placeholder="Search Trip ID, truck, driver, route..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
              />
            </div>
            <select
              value={tripStatusFilter}
              onChange={(e) => setTripStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
            >
              <option value="All">All Stages</option>
              {STAGE_ORDER.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={tripDateFilter}
              onChange={(e) => setTripDateFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
            />
            {(tripSearch || tripStatusFilter !== 'All' || tripDateFilter) && (
              <button
                onClick={() => {
                  setTripSearch('');
                  setTripStatusFilter('All');
                  setTripDateFilter('');
                }}
                className="text-xs text-[#2563EB] hover:underline px-2"
              >
                Clear
              </button>
            )}
          </div>
          <span className="text-xs text-[#64748B] tabular-nums">
            Showing {filteredTrips.length} of {trips.length} trips
          </span>
        </div>

        {/* Trips Table */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Trip ID</th>
                  <th className="py-3 px-4">Truck &amp; Driver</th>
                  <th className="py-3 px-4">Source → Destination</th>
                  <th className="py-3 px-4">Quantity</th>
                  <th className="py-3 px-4">Rate</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] text-xs">
                {filteredTrips.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedTripId(t.id)}
                    className="hover:bg-[#F8FAFC] cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4 font-semibold text-[#172B4D] tabular-nums whitespace-nowrap">
                      {t.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#172033] tabular-nums">{t.truckNumber}</div>
                      <div className="text-[11px] text-[#64748B]">{t.driverName}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[240px]">
                      <div className="font-medium text-[#172033] truncate">{t.source}</div>
                      <div className="text-[11px] text-[#64748B] truncate">{t.destination}</div>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums">
                      <div className="font-medium text-[#172033]">
                        {(t.verifiedBillableQty ?? t.loadingNetWeight ?? t.expectedQty).toFixed(2)} MT
                      </div>
                      <div className="text-[11px] text-[#64748B]">Exp {t.expectedQty} MT</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#172033] tabular-nums whitespace-nowrap">
                      ₹{t.ratePerMT}/MT
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                      {t.date}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTripId(t.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F5F7FA] hover:bg-[#172B4D] hover:text-white text-[#172033] font-medium transition-colors"
                      >
                        Manage
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // FLEET MANAGEMENT
  // ============================================================================

  const renderFleet = () => {
    const filteredFleet = fleet.filter((v) => {
      const q = fleetSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        v.regNumber.toLowerCase().includes(q) ||
        v.assignedDriver.toLowerCase().includes(q) ||
        v.type.toLowerCase().includes(q);
      const matchStatus = fleetStatusFilter === 'All' || v.status === fleetStatusFilter;
      return matchSearch && matchStatus;
    });

    const expiringCount = fleet.filter(
      (v) =>
        daysUntil(v.insuranceExpiry) <= 30 ||
        daysUntil(v.fitnessExpiry) <= 30 ||
        daysUntil(v.pucExpiry) <= 30
    ).length;

    const renderExpiryBadge = (label: string, dateStr: string) => {
      const d = daysUntil(dateStr);
      const isUrgent = d <= 20;
      const isSoon = d > 20 && d <= 45;
      return (
        <div
          className={`px-2 py-1 rounded-lg border text-[11px] flex items-center justify-between ${
            isUrgent
              ? 'bg-red-50 border-red-200 text-red-700'
              : isSoon
              ? 'bg-amber-50 border-amber-200 text-amber-700'
              : 'bg-[#F8FAFC] border-[#E5EAF1] text-[#64748B]'
          }`}
        >
          <span className="font-medium">{label}</span>
          <span className="tabular-nums font-semibold">{dateStr}</span>
        </div>
      );
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Fleet Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Monitor vehicle availability, capacities, and statutory document renewals
            </p>
          </div>
          <button
            onClick={() => setAddVehicleOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Vehicle
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Fleet</p>
            <p className="text-xl font-semibold text-[#172033] mt-1 tabular-nums">{fleet.length} Vehicles</p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Available for Dispatch</p>
            <p className="text-xl font-semibold text-[#16A34A] mt-1 tabular-nums">
              {fleet.filter((v) => v.status === 'Available').length} Trucks
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Currently On Trip</p>
            <p className="text-xl font-semibold text-[#2563EB] mt-1 tabular-nums">
              {fleet.filter((v) => v.status === 'On Trip').length} Trucks
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Docs Expiring (&le;30d)</p>
            <p className="text-xl font-semibold text-[#F59E0B] mt-1 tabular-nums">{expiringCount} Alerts</p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fleetSearch}
                onChange={(e) => setFleetSearch(e.target.value)}
                placeholder="Search truck number or driver..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div className="inline-flex bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg p-0.5">
              {(['All', 'Available', 'On Trip', 'Maintenance'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setFleetStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    fleetStatusFilter === st ? 'bg-white text-[#172033] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div className="inline-flex bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg p-0.5">
            <button
              onClick={() => setFleetViewMode('grid')}
              className={`p-1.5 rounded-md ${fleetViewMode === 'grid' ? 'bg-white text-[#172033] shadow-sm' : 'text-[#64748B]'}`}
              title="Card View"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setFleetViewMode('table')}
              className={`p-1.5 rounded-md ${fleetViewMode === 'table' ? 'bg-white text-[#172033] shadow-sm' : 'text-[#64748B]'}`}
              title="Table View"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {fleetViewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredFleet.map((v) => (
              <div
                key={v.id}
                onClick={() => setSelectedVehicle(v)}
                className="bg-white border border-[#E5EAF1] hover:border-[#2563EB]/50 rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] cursor-pointer transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] flex items-center justify-center text-[#172B4D]">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-[#172033] tabular-nums">{v.regNumber}</h3>
                      <p className="text-xs text-[#64748B]">
                        {v.type} · {v.capacityMT} MT
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={v.status} />
                </div>
                <div className="mt-4 pt-3 border-t border-[#E5EAF1] flex items-center justify-between text-xs">
                  <span className="text-[#64748B]">Assigned Driver</span>
                  <span className="font-medium text-[#172033]">{v.assignedDriver}</span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {renderExpiryBadge('Insurance', v.insuranceExpiry)}
                  {renderExpiryBadge('Fitness Cert.', v.fitnessExpiry)}
                  {renderExpiryBadge('PUC Valid', v.pucExpiry)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Truck No.</th>
                    <th className="py-3 px-4">Type &amp; Capacity</th>
                    <th className="py-3 px-4">Assigned Driver</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Insurance</th>
                    <th className="py-3 px-4">Fitness</th>
                    <th className="py-3 px-4">PUC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] text-xs">
                  {filteredFleet.map((v) => (
                    <tr
                      key={v.id}
                      onClick={() => setSelectedVehicle(v)}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-[#172B4D] tabular-nums">{v.regNumber}</td>
                      <td className="py-3 px-4 text-[#172033]">
                        {v.type} ({v.capacityMT} MT)
                      </td>
                      <td className="py-3 px-4 text-[#172033]">{v.assignedDriver}</td>
                      <td className="py-3 px-4">
                        <StatusBadge status={v.status} />
                      </td>
                      <td className="py-3 px-4 tabular-nums text-[#64748B]">{v.insuranceExpiry}</td>
                      <td className="py-3 px-4 tabular-nums text-[#64748B]">{v.fitnessExpiry}</td>
                      <td className="py-3 px-4 tabular-nums text-[#64748B]">{v.pucExpiry}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // DRIVER MANAGEMENT
  // ============================================================================

  const renderDrivers = () => {
    const filteredDrivers = drivers.filter((d) => {
      const q = driverSearch.trim().toLowerCase();
      return (
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.assignedTruck.toLowerCase().includes(q) ||
        d.licenceNumber.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q)
      );
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Driver Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Driver licences, truck assignments, contact details, and trip performance
            </p>
          </div>
          <button
            onClick={() => setAddDriverOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Driver
          </button>
        </div>

        <div className="bg-white border border-[#E5EAF1] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={driverSearch}
              onChange={(e) => setDriverSearch(e.target.value)}
              placeholder="Search driver, phone, licence, truck..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:border-[#2563EB]"
            />
          </div>
          <div className="inline-flex bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg p-0.5">
            <button
              onClick={() => setDriverViewMode('grid')}
              className={`p-1.5 rounded-md ${driverViewMode === 'grid' ? 'bg-white text-[#172033] shadow-sm' : 'text-[#64748B]'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setDriverViewMode('table')}
              className={`p-1.5 rounded-md ${driverViewMode === 'table' ? 'bg-white text-[#172033] shadow-sm' : 'text-[#64748B]'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>

        {driverViewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredDrivers.map((d) => {
              const initials = d.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2);
              const expSoon = daysUntil(d.licenceExpiry) <= 30;
              return (
                <div
                  key={d.id}
                  onClick={() => setSelectedDriver(d)}
                  className="bg-white border border-[#E5EAF1] hover:border-[#2563EB]/50 rounded-xl p-5 cursor-pointer transition-all shadow-[0_1px_2px_rgba(16,24,40,0.04)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#172B4D] text-white text-xs font-semibold flex items-center justify-center">
                        {initials}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-[#172033]">{d.name}</h3>
                        <p className="text-xs text-[#64748B] flex items-center gap-1 mt-0.5">
                          <Phone className="w-3 h-3" />
                          {d.phone}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={d.status} />
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E5EAF1] space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Assigned Truck</span>
                      <span className="font-semibold text-[#172B4D] tabular-nums">{d.assignedTruck || 'Unassigned'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Licence No.</span>
                      <span className="font-medium text-[#172033] tabular-nums">{d.licenceNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Licence Expiry</span>
                      <span className={`font-medium tabular-nums ${expSoon ? 'text-[#DC2626]' : 'text-[#172033]'}`}>
                        {d.licenceExpiry} {expSoon ? '(Renew soon)' : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Trips Completed</span>
                      <span className="font-semibold text-[#172033] tabular-nums">{d.tripsCompleted} trips</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Driver</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">Licence No.</th>
                    <th className="py-3 px-4">Expiry</th>
                    <th className="py-3 px-4">Assigned Truck</th>
                    <th className="py-3 px-4">Trips</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5EAF1] text-xs">
                  {filteredDrivers.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => setSelectedDriver(d)}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-[#172033]">{d.name}</td>
                      <td className="py-3 px-4 text-[#64748B] tabular-nums">{d.phone}</td>
                      <td className="py-3 px-4 tabular-nums text-[#172033]">{d.licenceNumber}</td>
                      <td className="py-3 px-4 tabular-nums text-[#64748B]">{d.licenceExpiry}</td>
                      <td className="py-3 px-4 font-medium text-[#172B4D] tabular-nums">{d.assignedTruck}</td>
                      <td className="py-3 px-4 tabular-nums font-medium">{d.tripsCompleted}</td>
                      <td className="py-3 px-4">
                        <StatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // WEIGHBRIDGE MANAGEMENT
  // ============================================================================

  const renderWeighbridge = () => {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Weighbridge Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Record loading &amp; unloading weights, reconcile discrepancies, and store digital weighbridge slips
            </p>
          </div>
          <button
            onClick={() => setAddWeighbridgeOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Record Weight Entry
          </button>
        </div>

        {/* Formula & Tender Verification Policy Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-[#172B4D] text-white rounded-xl p-5 flex items-center justify-between gap-4">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
                Standard Weighment Formula
              </span>
              <p className="text-lg font-semibold mt-1 tracking-tight tabular-nums">
                Net Weight = Gross Weight &minus; Tare Weight
              </p>
              <p className="text-xs text-slate-300 mt-1">
                Automatically computed in Metric Tonnes (MT) on every weighbridge slip entry.
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Scale className="w-6 h-6 text-blue-200" />
            </div>
          </div>

          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-5 flex items-start gap-3.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-950 uppercase tracking-wider">
                Contract Quantity-Verification Rule Governs Billing
              </p>
              <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                Billable quantity is <strong>never automatically assumed</strong> to be the loading net weight. Each client tender enforces its configured rule (e.g., <em>Lower of Loading &amp; Unloading Net Weight</em>, <em>Destination Weighbridge Net Weight</em>, or <em>±1.5% Tolerance</em>).
              </p>
            </div>
          </div>
        </div>

        {/* Weighbridge Records Table */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="p-4 border-b border-[#E5EAF1] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#172033]">
              Weighbridge Slips &amp; Weight Reconciliation
            </h2>
            <span className="text-xs text-[#64748B] tabular-nums">
              {weighbridgeRecords.length} slips recorded
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Trip &amp; Truck</th>
                  <th className="py-3 px-4">Gross / Tare</th>
                  <th className="py-3 px-4">Loading Net</th>
                  <th className="py-3 px-4">Unloading Net</th>
                  <th className="py-3 px-4">Reconciliation</th>
                  <th className="py-3 px-4">Tender Verification Rule</th>
                  <th className="py-3 px-4">Weighbridge &amp; Time</th>
                  <th className="py-3 px-4 text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] text-xs">
                {weighbridgeRecords.map((w) => {
                  const diff =
                    w.unloadingNetWeight !== undefined
                      ? Number((w.unloadingNetWeight - w.netWeight).toFixed(2))
                      : null;
                  const pct =
                    diff !== null && w.netWeight > 0 ? Math.abs((diff / w.netWeight) * 100) : 0;
                  const reconStatus =
                    diff === null
                      ? 'Pending Unload'
                      : pct <= 0.3
                      ? 'Matched'
                      : pct <= 1.5
                      ? 'Within Tolerance'
                      : 'Discrepancy Flagged';
                  return (
                    <tr key={w.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#172B4D] tabular-nums">{w.tripId}</div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">{w.truckNumber}</div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-[#64748B]">
                        {w.grossWeight.toFixed(2)} &minus; {w.tareWeight.toFixed(2)} MT
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#172033] tabular-nums">
                        {w.netWeight.toFixed(2)} MT
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#172033] tabular-nums">
                        {w.unloadingNetWeight !== undefined ? `${w.unloadingNetWeight.toFixed(2)} MT` : 'Awaiting'}
                      </td>
                      <td className="py-3.5 px-4">
                        {diff === null ? (
                          <span className="text-[11px] text-[#64748B]">In Transit</span>
                        ) : (
                          <div className="space-y-1">
                            <StatusBadge status={reconStatus} />
                            <div className="text-[11px] text-[#64748B] tabular-nums">
                              Δ {diff > 0 ? '+' : ''}
                              {diff.toFixed(2)} MT ({pct.toFixed(2)}%)
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-[200px] text-[11px] font-medium text-[#172B4D]">
                        {w.verificationRule}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-[#172033] font-medium">{w.location}</div>
                        <div className="text-[11px] text-[#64748B]">{w.recordedAt}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => setPreviewSlip(w)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5EAF1] bg-white hover:border-[#2563EB] text-[#172B4D] font-medium"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                          Slip
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // DELIVERY MANAGEMENT
  // ============================================================================

  const renderDeliveries = () => {
    const awaitingDelivery = trips.filter((t) => t.status === 'In Transit' || t.status === 'Loading');
    const deliveredTrips = trips.filter(
      (t) => t.status === 'Delivered' || t.status === 'Verified' || t.status === 'Billed'
    );

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-[#172033]">Delivery Verification</h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Verify unloading quantities, capture receiver acknowledgements, and attach signed delivery slips
          </p>
        </div>

        {/* Ready for Confirmation */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="p-4 border-b border-[#E5EAF1] flex items-center justify-between bg-[#F8FAFC]">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-[#172033]">
                Awaiting Delivery Confirmation ({awaitingDelivery.length})
              </h2>
            </div>
            <span className="text-xs text-[#64748B]">Click Confirm Delivery when truck reaches destination</span>
          </div>
          <div className="divide-y divide-[#E5EAF1]">
            {awaitingDelivery.map((t) => (
              <div
                key={t.id}
                className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#F8FAFC]"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-semibold text-[#172B4D] tabular-nums">{t.id}</span>
                    <StatusBadge status={t.status} />
                    <span className="text-xs text-[#64748B] tabular-nums">· {t.truckNumber} ({t.driverName})</span>
                  </div>
                  <p className="text-xs text-[#172033] font-medium">
                    Destination: {t.destination}
                  </p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    Loaded Net: {t.loadingNetWeight ? `${t.loadingNetWeight.toFixed(2)} MT` : `Expected ${t.expectedQty} MT`} · Rule: {t.verificationRule}
                  </p>
                </div>
                <button
                  onClick={() => setConfirmDeliveryTrip(t)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium rounded-xl shadow-sm self-start md:self-center shrink-0"
                >
                  <PackageCheck className="w-4 h-4" />
                  Confirm Delivery
                </button>
              </div>
            ))}
            {awaitingDelivery.length === 0 && (
              <div className="p-8 text-center text-xs text-[#64748B]">
                All active dispatches have been confirmed. Create a new trip to test the delivery workflow.
              </div>
            )}
          </div>
        </div>

        {/* Confirmed Deliveries */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="p-4 border-b border-[#E5EAF1]">
            <h2 className="text-sm font-semibold text-[#172033]">
              Confirmed Deliveries &amp; POD Attachments ({deliveredTrips.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Trip &amp; Truck</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Delivered Qty</th>
                  <th className="py-3 px-4">Delivered At</th>
                  <th className="py-3 px-4">Receiver Acknowledgement</th>
                  <th className="py-3 px-4">POD Slip &amp; Photo</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] text-xs">
                {deliveredTrips.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => {
                          setSelectedTripId(t.id);
                          setActiveNav('trips');
                        }}
                        className="font-semibold text-[#2563EB] hover:underline tabular-nums"
                      >
                        {t.id}
                      </button>
                      <div className="text-[11px] text-[#64748B] tabular-nums">{t.truckNumber}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[200px] text-[#172033] font-medium">
                      {t.destination}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#172033] tabular-nums">
                      {formatMT(t.unloadingNetWeight)}
                    </td>
                    <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap">
                      {t.deliveredAt || t.date}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#172033]">{t.receiverName || 'Pending'}</div>
                      <div className="text-[11px] text-[#64748B]">{t.receiverDesignation || '—'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      {t.deliverySlip ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg font-medium">
                          <FileCheck className="w-3.5 h-3.5" />
                          {t.deliverySlip}
                        </span>
                      ) : (
                        <button
                          onClick={() => setConfirmDeliveryTrip(t)}
                          className="inline-flex items-center gap-1 text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg font-medium hover:bg-red-100"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Upload Missing POD
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // INVOICE MANAGEMENT
  // ============================================================================

  const renderInvoices = () => {
    const overdueAmt = invoices
      .filter((i) => i.status === 'Overdue')
      .reduce((s, i) => s + i.totalAmount, 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Invoice &amp; Payment Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Contract-verified billing, receivable tracking, and instant payment reconciliation
            </p>
          </div>
          <button
            onClick={() => {
              setPreselectedInvoiceTripId('');
              setGenerateInvoiceOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Generate Sample Invoice
          </button>
        </div>

        {/* 4 Financial KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Total Invoiced</p>
            <p className="text-xl font-semibold text-[#172033] mt-1 tabular-nums">
              {formatINR(kpis.totalInvoiced)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-1">{invoices.length} invoices in ledger</p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Amount Received</p>
            <p className="text-xl font-semibold text-[#16A34A] mt-1 tabular-nums">
              {formatINR(kpis.amountReceived)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-1">
              {invoices.filter((i) => i.status === 'Paid').length} invoices settled
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Outstanding Amount</p>
            <p className="text-xl font-semibold text-[#F59E0B] mt-1 tabular-nums">
              {formatINR(kpis.pendingPayments)}
            </p>
            <p className="text-[11px] text-[#64748B] mt-1">Synced with Dashboard KPI</p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-xs text-[#64748B]">Overdue Invoices</p>
            <p className="text-xl font-semibold text-[#DC2626] mt-1 tabular-nums">
              {kpis.overdueCount} ({formatINR(overdueAmt)})
            </p>
            <p className="text-[11px] text-[#64748B] mt-1">Past contractual credit period</p>
          </div>
        </div>

        {/* Invoice Table */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl shadow-[0_1px_2px_rgba(16,24,40,0.04)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Invoice ID</th>
                  <th className="py-3 px-4">Client / Project</th>
                  <th className="py-3 px-4">Trip ID</th>
                  <th className="py-3 px-4">Billable Qty</th>
                  <th className="py-3 px-4">Rate</th>
                  <th className="py-3 px-4">Total Amount</th>
                  <th className="py-3 px-4">Invoice Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] text-xs">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-4 font-semibold text-[#172B4D] tabular-nums whitespace-nowrap">
                      {inv.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-[#172033]">{inv.clientProject}</div>
                      <div className="text-[11px] text-[#64748B]">{inv.billingBasis}</div>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[#2563EB] font-medium">
                      {inv.tripId}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[#172033]">
                      {inv.billableQty.toFixed(2)} MT
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[#64748B]">₹{inv.rate}/MT</td>
                    <td className="py-3.5 px-4 font-semibold text-[#172033] tabular-nums">
                      {formatINR(inv.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-[#64748B] tabular-nums whitespace-nowrap">
                      {inv.invoiceDate}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setViewInvoice(inv)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E5EAF1] bg-white hover:border-[#172B4D] text-[#172033] font-medium"
                        >
                          View
                        </button>
                        {inv.status !== 'Paid' && (
                          <button
                            onClick={() => handleMarkInvoicePaid(inv.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-medium"
                          >
                            Mark Paid
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // EXPENSE MANAGEMENT
  // ============================================================================

  const renderExpenses = () => {
    const categories: Expense['category'][] = [
      'Fuel',
      'Driver Allowance',
      'Vehicle Maintenance',
      'Toll Charges',
      'Other',
    ];

    const categoryTotals = categories.map((cat) => ({
      category: cat,
      amount: expenses.filter((e) => e.category === cat).reduce((s, e) => s + e.amount, 0),
    }));

    const totalExp = expenses.reduce((s, e) => s + e.amount, 0);

    const filteredExpenses = expenses.filter((e) => {
      const matchCat = expenseCategoryFilter === 'All' || e.category === expenseCategoryFilter;
      const q = expenseSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        e.truckNumber.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Expense Management</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Control diesel, driver bhatta, tolls, and maintenance costs per truck
            </p>
          </div>
          <button
            onClick={() => setAddExpenseOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>

        {/* Summary & Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
              Total Logged Expenses
            </p>
            <p className="text-2xl font-semibold text-[#172033] tabular-nums">{formatINR(totalExp)}</p>
            <div className="space-y-2.5 pt-3 border-t border-[#E5EAF1]">
              {categoryTotals.map((ct) => {
                const pct = totalExp > 0 ? Math.round((ct.amount / totalExp) * 100) : 0;
                return (
                  <div key={ct.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#172033] font-medium">{ct.category}</span>
                      <span className="font-semibold text-[#172033] tabular-nums">
                        {formatINR(ct.amount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#F5F7FA] rounded-full overflow-hidden">
                      <div className="h-full bg-[#172B4D] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-2 bg-white border border-[#E5EAF1] rounded-xl p-5">
            <h2 className="text-sm font-semibold text-[#172033] mb-1">
              Expense Breakdown by Category (₹)
            </h2>
            <p className="text-xs text-[#64748B] mb-4">
              Updates immediately when you record a new fuel, toll, or maintenance voucher
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryTotals} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: number) => formatINR(val)}
                    contentStyle={{ borderRadius: '10px', borderColor: '#E5EAF1', fontSize: '12px' }}
                  />
                  <Bar dataKey="amount" name="Amount" fill="#2563EB" radius={[6, 6, 0, 0]} barSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Expense Table */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={expenseSearch}
                  onChange={(e) => setExpenseSearch(e.target.value)}
                  placeholder="Search truck or description..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <select
                value={expenseCategoryFilter}
                onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
              >
                <option value="All">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-[#64748B] tabular-nums">
              {filteredExpenses.length} entries
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Truck</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4">Receipt Ref</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF1] text-xs">
                {filteredExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4 text-[#64748B] tabular-nums whitespace-nowrap">{e.date}</td>
                    <td className="py-3 px-4 font-medium text-[#172B4D]">{e.category}</td>
                    <td className="py-3 px-4 font-medium text-[#172033] tabular-nums whitespace-nowrap">
                      {e.truckNumber}
                    </td>
                    <td className="py-3 px-4 text-[#172033]">{e.description}</td>
                    <td className="py-3 px-4 text-[#64748B] tabular-nums">{e.receiptRef}</td>
                    <td className="py-3 px-4 text-right font-semibold text-[#172033] tabular-nums">
                      {formatINR(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // REPORTS & ANALYTICS
  // ============================================================================

  const renderReports = () => {
    const filteredReportTrips = trips.filter((t) => {
      const mTruck = reportTruckFilter === 'All' || t.truckNumber === reportTruckFilter;
      const mDriver = reportDriverFilter === 'All' || t.driverName === reportDriverFilter;
      const mProject = reportProjectFilter === 'All' || t.clientProject === reportProjectFilter;
      return mTruck && mDriver && mProject;
    });

    const totalTonnes = filteredReportTrips.reduce(
      (s, t) => s + (t.verifiedBillableQty ?? t.unloadingNetWeight ?? t.loadingNetWeight ?? t.expectedQty),
      0
    );
    const estRevenue = filteredReportTrips.reduce(
      (s, t) =>
        s +
        Math.round(
          (t.verifiedBillableQty ?? t.unloadingNetWeight ?? t.loadingNetWeight ?? t.expectedQty) *
            t.ratePerMT
        ),
      0
    );
    const totalExp = expenses.reduce((s, e) => s + e.amount, 0);
    const activeTruckPct = Math.round(
      ((fleet.filter((v) => v.status !== 'Maintenance').length) / Math.max(1, fleet.length)) * 100
    );

    const uniqueProjects = Array.from(new Set(trips.map((t) => t.clientProject)));

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-[#172033]">Reports &amp; Analytics</h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Executive operational metrics, fleet utilization, and revenue vs. expense profitability
            </p>
          </div>
          <button
            onClick={() => handleExportReportsCSV(filteredReportTrips)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#172B4D] hover:bg-[#0F1F38] text-white text-sm font-medium rounded-xl shadow-sm self-start sm:self-auto"
          >
            <Download className="w-4 h-4" />
            Export CSV Report
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4 flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
            <Filter className="w-3.5 h-3.5" />
            Filters:
          </div>
          <select
            value={reportDateRange}
            onChange={(e) => setReportDateRange(e.target.value as '30d' | '90d' | 'ytd')}
            className="px-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
          >
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="ytd">FY 2026–27 YTD</option>
          </select>
          <select
            value={reportTruckFilter}
            onChange={(e) => setReportTruckFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
          >
            <option value="All">All Trucks</option>
            {fleet.map((v) => (
              <option key={v.id} value={v.regNumber}>
                {v.regNumber}
              </option>
            ))}
          </select>
          <select
            value={reportDriverFilter}
            onChange={(e) => setReportDriverFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
          >
            <option value="All">All Drivers</option>
            {drivers.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={reportProjectFilter}
            onChange={(e) => setReportProjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg text-[#172033]"
          >
            <option value="All">All Client Projects</option>
            {uniqueProjects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        {/* 6 Metric Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Tonnes (Filtered)</p>
            <p className="text-lg font-semibold text-[#172033] mt-1 tabular-nums">
              {totalTonnes.toFixed(1)} MT
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Filtered Trips</p>
            <p className="text-lg font-semibold text-[#172033] mt-1 tabular-nums">
              {filteredReportTrips.length}
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Fleet Utilization</p>
            <p className="text-lg font-semibold text-[#2563EB] mt-1 tabular-nums">
              {activeTruckPct}%
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Est. Trip Revenue</p>
            <p className="text-lg font-semibold text-[#16A34A] mt-1 tabular-nums">
              {formatINR(estRevenue)}
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Logged Expenses</p>
            <p className="text-lg font-semibold text-[#172033] mt-1 tabular-nums">
              {formatINR(totalExp)}
            </p>
          </div>
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <p className="text-[11px] text-[#64748B]">Outstanding</p>
            <p className="text-lg font-semibold text-[#F59E0B] mt-1 tabular-nums">
              {formatINR(kpis.pendingPayments)}
            </p>
          </div>
        </div>

        {/* Monthly Revenue vs Expenses Chart */}
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#172033]">
              Monthly Revenue vs. Operating Expenses (INR)
            </h2>
            <p className="text-xs text-[#64748B]">
              6-month illustrative business trend across all fly ash contracts
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={MONTHLY_FINANCE_DATA} margin={{ top: 8, right: 12, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `₹${(v / 100000).toFixed(0)}L`}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v: number) => formatINR(v)}
                  contentStyle={{ borderRadius: '10px', borderColor: '#E5EAF1', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="revenue" name="Revenue" fill="#172B4D" radius={[6, 6, 0, 0]} barSize={24} />
                <Bar dataKey="expenses" name="Expenses" fill="#94A3B8" radius={[6, 6, 0, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // AI ASSISTANT — VISUAL SHOWCASE
  // ============================================================================

  const renderAIAssistant = () => {
    const prompts = [
      'How many tonnes did we transport this month?',
      'Which invoices are overdue?',
      'Show trips with missing delivery documents.',
      'Which trucks are currently available?',
      'Calculate revenue for this month.',
    ];

    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold text-[#172033]">Ask your Operations Assistant</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-[#2563EB] border border-blue-200">
                Interactive Demo
              </span>
            </div>
            <p className="text-sm text-[#64748B] mt-0.5">
              Natural-language insights computed live from your current demo dataset
            </p>
          </div>
        </div>

        {/* Demo Disclaimer */}
        <div className="bg-slate-50 border border-[#E5EAF1] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#64748B]">
          <Info className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
          <span>
            <strong>Demonstration Feature:</strong> This assistant queries the local FATMS demo records in your browser to show how an operations owner can ask business questions in plain English. It is not connected to an external AI API or live ERP database.
          </span>
        </div>

        {/* Suggested Prompts */}
        <div className="flex flex-wrap gap-2">
          {prompts.map((p) => (
            <button
              key={p}
              onClick={() => handleAskAI(p)}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E5EAF1] hover:border-[#2563EB] hover:bg-blue-50/40 text-xs font-medium text-[#172033] transition-all shadow-[0_1px_2px_rgba(16,24,40,0.03)]"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Chat Container */}
        <div className="bg-white border border-[#E5EAF1] rounded-2xl shadow-[0_1px_3px_rgba(16,24,40,0.05)] overflow-hidden flex flex-col h-[480px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {aiMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    msg.role === 'user'
                      ? 'bg-[#172B4D] text-white'
                      : 'bg-[#F8FAFC] border border-[#E5EAF1] text-[#172033]'
                  }`}
                >
                  <p className="leading-relaxed">{msg.text}</p>
                  {msg.metrics && msg.metrics.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3">
                      {msg.metrics.map((m) => (
                        <div
                          key={m.label}
                          className="bg-white border border-[#E5EAF1] rounded-xl px-3 py-2"
                        >
                          <p className="text-[11px] text-[#64748B]">{m.label}</p>
                          <p
                            className={`text-sm font-semibold tabular-nums mt-0.5 ${
                              m.tone === 'green'
                                ? 'text-[#16A34A]'
                                : m.tone === 'red'
                                ? 'text-[#DC2626]'
                                : m.tone === 'amber'
                                ? 'text-[#F59E0B]'
                                : 'text-[#172033]'
                            }`}
                          >
                            {m.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {msg.actionLink && (
                    <button
                      onClick={() => navigateTo(msg.actionLink!.target)}
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      {msg.actionLink.label}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <p
                    className={`text-[10px] mt-1.5 ${
                      msg.role === 'user' ? 'text-slate-300' : 'text-[#94A3B8]'
                    }`}
                  >
                    {msg.timestamp}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskAI(aiInput);
            }}
            className="p-3.5 border-t border-[#E5EAF1] bg-[#F8FAFC] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              placeholder="Ask about tonnage, overdue invoices, available trucks, or revenue..."
              className="flex-1 px-4 py-2.5 text-sm bg-white border border-[#E5EAF1] rounded-xl focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium rounded-xl transition-colors"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </div>
      </div>
    );
  };

  // ============================================================================
  // SETTINGS VIEW
  // ============================================================================

  const renderSettings = () => (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#172033]">Workspace Settings</h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Configure company identity, default billing verification rule, and demo state
        </p>
      </div>

      <div className="bg-white border border-[#E5EAF1] rounded-xl p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#172033]">Company Profile</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Company Name</label>
            <input
              type="text"
              value={companySettings.companyName}
              onChange={(e) => setCompanySettings({ ...companySettings, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#E5EAF1] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">GSTIN</label>
            <input
              type="text"
              value={companySettings.gstin}
              onChange={(e) => setCompanySettings({ ...companySettings, gstin: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#E5EAF1] rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">Primary Hub</label>
            <input
              type="text"
              value={companySettings.baseCity}
              onChange={(e) => setCompanySettings({ ...companySettings, baseCity: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#E5EAF1] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#64748B] mb-1">
              Default Tender Verification Rule
            </label>
            <select
              value={companySettings.defaultRule}
              onChange={(e) =>
                setCompanySettings({
                  ...companySettings,
                  defaultRule: e.target.value as VerificationRule,
                })
              }
              className="w-full px-3 py-2 text-sm border border-[#E5EAF1] rounded-lg"
            >
              <option value="Lower of Loading & Unloading Net Weight">
                Lower of Loading &amp; Unloading Net Weight
              </option>
              <option value="Destination Weighbridge Net Weight">
                Destination Weighbridge Net Weight
              </option>
              <option value="Loading Net Weight (±1.5% Tolerance)">
                Loading Net Weight (±1.5% Tolerance)
              </option>
            </select>
          </div>
        </div>
        <div className="pt-2">
          <button
            onClick={() => showToast('Settings saved', 'Company preferences updated for this demo session.')}
            className="px-4 py-2 bg-[#172B4D] hover:bg-[#0F1F38] text-white text-xs font-medium rounded-lg"
          >
            Save Preferences
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#E5EAF1] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#172033]">Reset Demo Presentation Data</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Restores the initial 15 trucks, 08 active trips, 124 completed trips, and ₹2,40,000 pending payments.
          </p>
        </div>
        <button
          onClick={resetDemoData}
          className="inline-flex items-center gap-2 px-4 py-2 bg-red-50 hover:bg-red-100 text-[#DC2626] border border-red-200 text-xs font-semibold rounded-xl shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset All Demo Data
        </button>
      </div>
    </div>
  );

  // ============================================================================
  // MAIN SHELL LAYOUT
  // ============================================================================

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#172033] font-sans flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Fixed Dark Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#172B4D] text-white flex flex-col shrink-0 transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB] flex items-center justify-center shadow-inner">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-wide leading-none">FATMS</div>
              <div className="text-[11px] text-slate-300 mt-1 leading-none">
                Fly Ash Operations
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : item.id === 'invoices'
                        ? 'bg-red-500/20 text-red-200'
                        : 'bg-white/10 text-slate-200'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            onClick={() => navigateTo('settings')}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
              activeNav === 'settings'
                ? 'bg-white/15 text-white'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Settings className="w-4 h-4" />
            Settings
          </button>

          <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-100 text-xs font-semibold flex items-center justify-center shrink-0">
              RS
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">Rajesh Sharma</p>
              <p className="text-[10px] text-amber-300 font-medium tracking-wide uppercase">
                Demo Account
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E5EAF1] px-4 lg:px-6 flex items-center justify-between gap-3">
          {/* Left: Mobile trigger & Breadcrumbs */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#E5EAF1] text-[#172033]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-[#64748B] truncate">
              <span className="font-semibold text-[#172B4D] hidden sm:inline">FATMS</span>
              <ChevronRight className="w-3.5 h-3.5 hidden sm:inline" />
              <span className="font-medium text-[#172033]">{sectionLabelMap[activeNav]}</span>
              {activeNav === 'trips' && selectedTripId && (
                <>
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span className="font-semibold text-[#2563EB] tabular-nums">{selectedTripId}</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Global Search, Date, Demo Pill, Notifications, Avatar */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Global Search */}
            <div className="relative hidden md:block w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search trips, trucks, invoices..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F7FA] border border-[#E5EAF1] rounded-lg focus:outline-none focus:bg-white focus:border-[#2563EB]"
              />
              {searchFocused && globalSearch.trim().length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E5EAF1] rounded-xl shadow-lg overflow-hidden z-50">
                  {globalSearchResults.length > 0 ? (
                    globalSearchResults.map((res, idx) => (
                      <button
                        key={idx}
                        onMouseDown={res.onSelect}
                        className="w-full text-left px-3 py-2.5 hover:bg-[#F8FAFC] border-b border-[#E5EAF1] last:border-0"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#172033]">{res.label}</span>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-[#64748B]">
                            {res.type}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#64748B] truncate mt-0.5">{res.sub}</p>
                      </button>
                    ))
                  ) : (
                    <div className="p-3 text-xs text-[#64748B]">No matching records found.</div>
                  )}
                </div>
              )}
            </div>

            <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#64748B] bg-[#F5F7FA] border border-[#E5EAF1] px-2.5 py-1.5 rounded-lg tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#172B4D]" />
              27 Nov 2026
            </div>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold tracking-wide">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              DEMO MODE
            </span>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotificationsOpen((o) => !o)}
                className="relative p-2 rounded-lg border border-[#E5EAF1] bg-white hover:bg-[#F5F7FA] text-[#172033]"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadNotifs}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E5EAF1] rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#E5EAF1] flex items-center justify-between bg-[#F8FAFC]">
                    <span className="text-xs font-semibold text-[#172033]">Operational Alerts</span>
                    <button
                      onClick={() => {
                        setUnreadNotifs(0);
                        setNotificationsOpen(false);
                      }}
                      className="text-[11px] text-[#2563EB] hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="divide-y divide-[#E5EAF1] text-xs">
                    <div className="p-3.5 hover:bg-[#F8FAFC]">
                      <p className="font-semibold text-[#DC2626]">Invoice INV-2026-088 Overdue</p>
                      <p className="text-[#64748B] mt-0.5">NHAI / L&amp;T Infra Package-4 (₹90,000) past due date.</p>
                    </div>
                    <div className="p-3.5 hover:bg-[#F8FAFC]">
                      <p className="font-semibold text-[#F59E0B]">Weight Discrepancy Flagged</p>
                      <p className="text-[#64748B] mt-0.5">TRP-2026-1042 unloading shortfall of -0.55 MT (2.25%).</p>
                    </div>
                    <div className="p-3.5 hover:bg-[#F8FAFC]">
                      <p className="font-semibold text-[#172B4D]">Compliance Expiry Upcoming</p>
                      <p className="text-[#64748B] mt-0.5">JH-10-CD-3381 PUC expires on 04 Dec 2026.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="w-8 h-8 rounded-full bg-[#172B4D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              RS
            </div>
          </div>
        </header>

        {/* Active Module Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {activeNav === 'overview' && renderOverview()}
          {activeNav === 'trips' && renderTrips()}
          {activeNav === 'fleet' && renderFleet()}
          {activeNav === 'drivers' && renderDrivers()}
          {activeNav === 'weighbridge' && renderWeighbridge()}
          {activeNav === 'deliveries' && renderDeliveries()}
          {activeNav === 'invoices' && renderInvoices()}
          {activeNav === 'expenses' && renderExpenses()}
          {activeNav === 'reports' && renderReports()}
          {activeNav === 'ai' && renderAIAssistant()}
          {activeNav === 'settings' && renderSettings()}
        </main>
      </div>

      {/* ==================================================================== */}
      {/* MODALS                                                               */}
      {/* ==================================================================== */}

      {createTripOpen && (
        <CreateTripModal
          fleet={fleet}
          drivers={drivers}
          defaultRule={companySettings.defaultRule}
          onClose={() => setCreateTripOpen(false)}
          onCreate={handleCreateTrip}
        />
      )}

      {addVehicleOpen && (
        <AddVehicleModal
          drivers={drivers}
          onClose={() => setAddVehicleOpen(false)}
          onAdd={handleAddVehicle}
        />
      )}

      {selectedVehicle && (
        <ModalShell title={`Vehicle Details — ${selectedVehicle.regNumber}`} onClose={() => setSelectedVehicle(null)}>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]">
              <div>
                <p className="text-sm font-semibold text-[#172033]">{selectedVehicle.type}</p>
                <p className="text-[#64748B] mt-0.5">Capacity: {selectedVehicle.capacityMT} MT · Odometer: {selectedVehicle.odometerKm.toLocaleString('en-IN')} km</p>
              </div>
              <StatusBadge status={selectedVehicle.status} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Assigned Driver</p>
                <p className="font-semibold text-[#172033] mt-1">{selectedVehicle.assignedDriver}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Last Serviced</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">{selectedVehicle.lastServiceDate}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Insurance Expiry</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">{selectedVehicle.insuranceExpiry}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Fitness / PUC Expiry</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">
                  {selectedVehicle.fitnessExpiry} / {selectedVehicle.pucExpiry}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  const nextStatus: Vehicle['status'] =
                    selectedVehicle.status === 'Maintenance' ? 'Available' : 'Maintenance';
                  setFleet((prev) =>
                    prev.map((v) => (v.id === selectedVehicle.id ? { ...v, status: nextStatus } : v))
                  );
                  setSelectedVehicle({ ...selectedVehicle, status: nextStatus });
                  showToast('Vehicle status updated', `${selectedVehicle.regNumber} marked as ${nextStatus}.`);
                }}
                className="px-3.5 py-2 rounded-lg border border-[#E5EAF1] hover:bg-slate-50 font-medium text-[#172033]"
              >
                {selectedVehicle.status === 'Maintenance' ? 'Mark Available' : 'Send to Maintenance'}
              </button>
              <button
                onClick={() => setSelectedVehicle(null)}
                className="px-4 py-2 rounded-lg bg-[#172B4D] text-white font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {addDriverOpen && (
        <AddDriverModal
          fleet={fleet}
          onClose={() => setAddDriverOpen(false)}
          onAdd={handleAddDriver}
        />
      )}

      {selectedDriver && (
        <ModalShell title={`Driver Profile — ${selectedDriver.name}`} onClose={() => setSelectedDriver(null)}>
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]">
              <div>
                <p className="text-sm font-semibold text-[#172033]">{selectedDriver.name}</p>
                <p className="text-[#64748B] mt-0.5">{selectedDriver.phone} · {selectedDriver.experienceYears} yrs experience</p>
              </div>
              <StatusBadge status={selectedDriver.status} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Licence Number</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">{selectedDriver.licenceNumber}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Licence Expiry</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">{selectedDriver.licenceExpiry}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Assigned Truck</p>
                <p className="font-semibold text-[#172B4D] mt-1 tabular-nums">{selectedDriver.assignedTruck}</p>
              </div>
              <div className="p-3 rounded-xl border border-[#E5EAF1]">
                <p className="text-[#64748B]">Total Trips Completed</p>
                <p className="font-semibold text-[#172033] mt-1 tabular-nums">{selectedDriver.tripsCompleted}</p>
              </div>
            </div>
            <div>
              <p className="font-semibold text-[#172033] mb-2">Recent Trips by {selectedDriver.name}</p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {trips
                  .filter((t) => t.driverName === selectedDriver.name)
                  .map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E5EAF1]"
                    >
                      <div>
                        <span className="font-semibold text-[#172B4D] tabular-nums">{t.id}</span>
                        <span className="text-[#64748B] ml-2">{t.destination}</span>
                      </div>
                      <StatusBadge status={t.status} />
                    </div>
                  ))}
                {trips.filter((t) => t.driverName === selectedDriver.name).length === 0 && (
                  <p className="text-[#64748B]">No recent trips in current cycle.</p>
                )}
              </div>
            </div>
          </div>
        </ModalShell>
      )}

      {addWeighbridgeOpen && (
        <WeighbridgeModal
          trips={trips}
          onClose={() => setAddWeighbridgeOpen(false)}
          onSave={handleRecordWeighbridge}
        />
      )}

      {previewSlip && (
        <ModalShell title={`Weighbridge Slip — ${previewSlip.id}`} onClose={() => setPreviewSlip(null)}>
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] space-y-2">
              <div className="flex justify-between font-semibold text-[#172B4D] border-b border-[#E5EAF1] pb-2">
                <span>{previewSlip.location}</span>
                <span className="tabular-nums">{previewSlip.slipName}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>Trip ID: <strong className="tabular-nums">{previewSlip.tripId}</strong></div>
                <div>Truck: <strong className="tabular-nums">{previewSlip.truckNumber}</strong></div>
                <div>Gross Weight: <strong className="tabular-nums">{previewSlip.grossWeight.toFixed(2)} MT</strong></div>
                <div>Tare Weight: <strong className="tabular-nums">{previewSlip.tareWeight.toFixed(2)} MT</strong></div>
                <div className="col-span-2 pt-2 border-t border-[#E5EAF1] text-sm font-semibold text-[#172033] tabular-nums">
                  Net Weight = {previewSlip.grossWeight.toFixed(2)} &minus; {previewSlip.tareWeight.toFixed(2)} = {previewSlip.netWeight.toFixed(2)} MT
                </div>
              </div>
              <div className="pt-2 text-[11px] text-[#64748B]">
                Tender Verification Rule: <strong className="text-[#172B4D]">{previewSlip.verificationRule}</strong>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setPreviewSlip(null)}
                className="px-4 py-2 rounded-lg bg-[#172B4D] text-white font-medium"
              >
                Close Slip Preview
              </button>
            </div>
          </div>
        </ModalShell>
      )}

      {confirmDeliveryTrip && (
        <ConfirmDeliveryModal
          trip={confirmDeliveryTrip}
          onClose={() => setConfirmDeliveryTrip(null)}
          onConfirm={handleConfirmDelivery}
        />
      )}

      {generateInvoiceOpen && (
        <GenerateInvoiceModal
          trips={trips.filter((t) => t.status !== 'Billed')}
          preselectedTripId={preselectedInvoiceTripId}
          onClose={() => {
            setGenerateInvoiceOpen(false);
            setPreselectedInvoiceTripId('');
          }}
          onGenerate={handleGenerateInvoice}
        />
      )}

      {viewInvoice && (
        <ModalShell title={`Tax Invoice — ${viewInvoice.id}`} onClose={() => setViewInvoice(null)}>
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-[#E5EAF1] pb-4">
              <div>
                <p className="text-sm font-bold text-[#172B4D]">{companySettings.companyName}</p>
                <p className="text-[#64748B] mt-0.5">GSTIN: {companySettings.gstin} · {companySettings.baseCity}</p>
              </div>
              <StatusBadge status={viewInvoice.status} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-[#64748B]">Billed To</p>
                <p className="font-semibold text-[#172033] mt-0.5">{viewInvoice.clientProject}</p>
              </div>
              <div className="text-right">
                <p className="text-[#64748B]">Invoice / Due Date</p>
                <p className="font-semibold text-[#172033] mt-0.5 tabular-nums">
                  {viewInvoice.invoiceDate} · Due {viewInvoice.dueDate}
                </p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-100 text-[11px] text-[#172B4D]">
              <strong>Configured Billing Basis:</strong> {viewInvoice.billingBasis}
            </div>
            <div className="border border-[#E5EAF1] rounded-xl overflow-hidden">
              <table className="w-full text-left">
                <thead className="bg-[#F8FAFC] border-b border-[#E5EAF1] text-[11px] text-[#64748B]">
                  <tr>
                    <th className="py-2 px-3">Trip Ref</th>
                    <th className="py-2 px-3">Verified Qty</th>
                    <th className="py-2 px-3">Contract Rate</th>
                    <th className="py-2 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="py-3 px-3 font-semibold text-[#172B4D] tabular-nums">{viewInvoice.tripId}</td>
                    <td className="py-3 px-3 tabular-nums">{viewInvoice.billableQty.toFixed(2)} MT</td>
                    <td className="py-3 px-3 tabular-nums">₹{viewInvoice.rate}/MT</td>
                    <td className="py-3 px-3 text-right font-bold text-[#172033] tabular-nums">
                      {formatINR(viewInvoice.totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                onClick={() => handleDownloadInvoiceDoc(viewInvoice)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5EAF1] bg-white hover:bg-slate-50 font-medium text-[#172033]"
              >
                <Download className="w-3.5 h-3.5" />
                Download Demo PDF/HTML
              </button>
              {viewInvoice.status !== 'Paid' && (
                <button
                  onClick={() => handleMarkInvoicePaid(viewInvoice.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white font-medium"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Payment Received
                </button>
              )}
            </div>
          </div>
        </ModalShell>
      )}

      {addExpenseOpen && (
        <AddExpenseModal
          fleet={fleet}
          trips={trips}
          onClose={() => setAddExpenseOpen(false)}
          onAdd={handleAddExpense}
        />
      )}

      {/* ==================================================================== */}
      {/* TOAST NOTIFICATIONS                                                  */}
      {/* ==================================================================== */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto bg-[#172B4D] text-white rounded-xl p-3.5 shadow-lg border border-white/10 flex items-start gap-3 animate-fade-in"
          >
            <div className="mt-0.5">
              {t.variant === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : t.variant === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              ) : (
                <Info className="w-4 h-4 text-blue-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold">{t.title}</p>
              {t.description && <p className="text-[11px] text-slate-300 mt-0.5">{t.description}</p>}
            </div>
            <button
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// REUSABLE MODAL SHELL & FORM MODALS
// ============================================================================

const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]">
    <div className="bg-white border border-[#E5EAF1] rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#172033]">{title}</h3>
        <button onClick={onClose} className="p-1 rounded-lg text-[#64748B] hover:bg-slate-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 overflow-y-auto">{children}</div>
    </div>
  </div>
);

const CreateTripModal: React.FC<{
  fleet: Vehicle[];
  drivers: Driver[];
  defaultRule: VerificationRule;
  onClose: () => void;
  onCreate: (payload: {
    truckNumber: string;
    driverName: string;
    source: string;
    destination: string;
    clientProject: string;
    expectedQty: number;
    ratePerMT: number;
    verificationRule: VerificationRule;
    date: string;
    notes: string;
  }) => void;
}> = ({ fleet, drivers, defaultRule, onClose, onCreate }) => {
  const availableFirst = [...fleet].sort((a, b) => (a.status === 'Available' ? -1 : b.status === 'Available' ? 1 : 0));
  const [truckNumber, setTruckNumber] = useState(availableFirst[0]?.regNumber || '');
  const [driverName, setDriverName] = useState(availableFirst[0]?.assignedDriver || drivers[0]?.name || '');
  const [source, setSource] = useState(SOURCES[0]);
  const [destIdx, setDestIdx] = useState(0);
  const [expectedQty, setExpectedQty] = useState(availableFirst[0]?.capacityMT ? availableFirst[0].capacityMT - 1 : 32);
  const [ratePerMT, setRatePerMT] = useState(DESTINATIONS[0].defaultRate);
  const [verificationRule, setVerificationRule] = useState<VerificationRule>(DESTINATIONS[0].rule || defaultRule);
  const [date, setDate] = useState('2026-11-27');
  const [notes, setNotes] = useState('');

  const handleTruckChange = (reg: string) => {
    setTruckNumber(reg);
    const v = fleet.find((f) => f.regNumber === reg);
    if (v) {
      setDriverName(v.assignedDriver);
      setExpectedQty(Math.max(20, v.capacityMT - 1));
    }
  };

  const handleDestChange = (idx: number) => {
    setDestIdx(idx);
    setRatePerMT(DESTINATIONS[idx].defaultRate);
    setVerificationRule(DESTINATIONS[idx].rule);
  };

  return (
    <ModalShell title="Create New Fly Ash Trip" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const dest = DESTINATIONS[destIdx];
          onCreate({
            truckNumber,
            driverName,
            source,
            destination: dest.name,
            clientProject: dest.client,
            expectedQty: Number(expectedQty) || 30,
            ratePerMT: Number(ratePerMT) || 600,
            verificationRule,
            date,
            notes,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Truck Selection</label>
            <select
              value={truckNumber}
              onChange={(e) => handleTruckChange(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white text-[#172033]"
            >
              {availableFirst.map((v) => (
                <option key={v.id} value={v.regNumber}>
                  {v.regNumber} — {v.capacityMT} MT ({v.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Driver Selection</label>
            <select
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white text-[#172033]"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} ({d.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Source Power Plant</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white text-[#172033]"
            >
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Destination / Client Site</label>
            <select
              value={destIdx}
              onChange={(e) => handleDestChange(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white text-[#172033]"
            >
              {DESTINATIONS.map((d, i) => (
                <option key={d.name} value={i}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Expected Qty (MT)</label>
            <input
              type="number"
              step="0.5"
              min="5"
              max="50"
              value={expectedQty}
              onChange={(e) => setExpectedQty(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Contract Rate (₹/MT)</label>
            <input
              type="number"
              min="100"
              value={ratePerMT}
              onChange={(e) => setRatePerMT(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Scheduled Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
        </div>

        <div>
          <label className="block font-medium text-[#64748B] mb-1">
            Tender Quantity-Verification Rule
          </label>
          <select
            value={verificationRule}
            onChange={(e) => setVerificationRule(e.target.value as VerificationRule)}
            className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-[#F8FAFC] text-[#172B4D] font-medium"
          >
            <option value="Lower of Loading & Unloading Net Weight">
              Lower of Loading &amp; Unloading Net Weight
            </option>
            <option value="Destination Weighbridge Net Weight">
              Destination Weighbridge Net Weight
            </option>
            <option value="Loading Net Weight (±1.5% Tolerance)">
              Loading Net Weight (±1.5% Tolerance)
            </option>
          </select>
        </div>

        <div>
          <label className="block font-medium text-[#64748B] mb-1">Dispatch Notes (Optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Silo bay number, gate pass remarks, tarpaulin instructions..."
            className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
          />
        </div>

        <div className="p-3 rounded-xl bg-[#F5F7FA] border border-[#E5EAF1] flex items-center justify-between">
          <span className="text-[#64748B]">Estimated Trip Value</span>
          <span className="text-sm font-semibold text-[#172B4D] tabular-nums">
            {formatINR((Number(expectedQty) || 0) * (Number(ratePerMT) || 0))}
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B] hover:bg-slate-50 font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
          >
            Create Trip &amp; Generate ID
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

const AddVehicleModal: React.FC<{
  drivers: Driver[];
  onClose: () => void;
  onAdd: (v: Omit<Vehicle, 'id' | 'odometerKm' | 'lastServiceDate'>) => void;
}> = ({ drivers, onClose, onAdd }) => {
  const [regNumber, setRegNumber] = useState('WB-39-L-5420');
  const [type, setType] = useState<Vehicle['type']>('35 MT Bulker');
  const [capacityMT, setCapacityMT] = useState(35);
  const [assignedDriver, setAssignedDriver] = useState(drivers[0]?.name || '');
  const [status, setStatus] = useState<Vehicle['status']>('Available');
  const [insuranceExpiry, setInsuranceExpiry] = useState('2027-08-15');
  const [fitnessExpiry, setFitnessExpiry] = useState('2027-10-10');
  const [pucExpiry, setPucExpiry] = useState('2027-05-01');

  return (
    <ModalShell title="Add Truck to Fleet" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAdd({
            regNumber: regNumber.trim().toUpperCase(),
            type,
            capacityMT,
            assignedDriver,
            status,
            insuranceExpiry,
            fitnessExpiry,
            pucExpiry,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Registration Number</label>
            <input
              type="text"
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg uppercase tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Vehicle Type</label>
            <select
              value={type}
              onChange={(e) => {
                const val = e.target.value as Vehicle['type'];
                setType(val);
                const cap = parseInt(val, 10);
                if (!isNaN(cap)) setCapacityMT(cap);
              }}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              <option value="35 MT Bulker">35 MT Bulker</option>
              <option value="32 MT Bulker">32 MT Bulker</option>
              <option value="28 MT Tipper">28 MT Tipper</option>
              <option value="25 MT Hyva">25 MT Hyva</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Assigned Driver</label>
            <select
              value={assignedDriver}
              onChange={(e) => setAssignedDriver(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Initial Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as Vehicle['status'])}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              <option value="Available">Available</option>
              <option value="Maintenance">Maintenance</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Insurance Exp.</label>
            <input type="date" value={insuranceExpiry} onChange={(e) => setInsuranceExpiry(e.target.value)} className="w-full px-2.5 py-2 border border-[#E5EAF1] rounded-lg" required />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Fitness Exp.</label>
            <input type="date" value={fitnessExpiry} onChange={(e) => setFitnessExpiry(e.target.value)} className="w-full px-2.5 py-2 border border-[#E5EAF1] rounded-lg" required />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">PUC Exp.</label>
            <input type="date" value={pucExpiry} onChange={(e) => setPucExpiry(e.target.value)} className="w-full px-2.5 py-2 border border-[#E5EAF1] rounded-lg" required />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-medium">
            Save Vehicle
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

const AddDriverModal: React.FC<{
  fleet: Vehicle[];
  onClose: () => void;
  onAdd: (d: Omit<Driver, 'id' | 'tripsCompleted' | 'joinedDate'>) => void;
}> = ({ fleet, onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+91 98320 ');
  const [licenceNumber, setLicenceNumber] = useState('WB39-202100');
  const [licenceExpiry, setLicenceExpiry] = useState('2029-03-31');
  const [assignedTruck, setAssignedTruck] = useState(fleet[0]?.regNumber || '');
  const [experienceYears, setExperienceYears] = useState(6);

  return (
    <ModalShell title="Add Driver Profile" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAdd({
            name: name.trim() || 'New Driver',
            phone,
            licenceNumber: licenceNumber.toUpperCase(),
            licenceExpiry,
            assignedTruck,
            status: 'Available',
            experienceYears,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Debashis Maji"
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Phone Number</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Heavy Vehicle Licence No.</label>
            <input
              type="text"
              value={licenceNumber}
              onChange={(e) => setLicenceNumber(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg uppercase tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Licence Expiry</label>
            <input
              type="date"
              value={licenceExpiry}
              onChange={(e) => setLicenceExpiry(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Assigned Truck</label>
            <select
              value={assignedTruck}
              onChange={(e) => setAssignedTruck(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              {fleet.map((v) => (
                <option key={v.id} value={v.regNumber}>
                  {v.regNumber} ({v.type})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Experience (Years)</label>
            <input
              type="number"
              min="1"
              max="35"
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-medium">
            Save Driver
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

const WeighbridgeModal: React.FC<{
  trips: Trip[];
  onClose: () => void;
  onSave: (payload: {
    tripId: string;
    grossWeight: number;
    tareWeight: number;
    unloadingNetWeight?: number;
    location: string;
    slipName: string;
  }) => void;
}> = ({ trips, onClose, onSave }) => {
  const activeFirst = [...trips].sort((a, b) => (a.status === 'Loading' ? -1 : b.status === 'Loading' ? 1 : 0));
  const [tripId, setTripId] = useState(activeFirst[0]?.id || '');
  const [grossWeight, setGrossWeight] = useState(46.8);
  const [tareWeight, setTareWeight] = useState(14.2);
  const [unloadingNet, setUnloadingNet] = useState('');
  const [location, setLocation] = useState('DVC Mejia Weighbridge #2');
  const [slipName, setSlipName] = useState('WB-SLIP-SCAN-2026.pdf');

  const selectedTrip = trips.find((t) => t.id === tripId);
  const netWeight = Math.max(0, Number((grossWeight - tareWeight).toFixed(2)));

  return (
    <ModalShell title="Record Weighbridge Entry" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave({
            tripId,
            grossWeight,
            tareWeight,
            unloadingNetWeight: unloadingNet ? Number(unloadingNet) : undefined,
            location,
            slipName,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div>
          <label className="block font-medium text-[#64748B] mb-1">Select Trip</label>
          <select
            value={tripId}
            onChange={(e) => setTripId(e.target.value)}
            className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
          >
            {activeFirst.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {t.truckNumber} ({t.status})
              </option>
            ))}
          </select>
        </div>

        {selectedTrip && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            <strong>Tender Rule:</strong> {selectedTrip.verificationRule}
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Gross Weight (MT)</label>
            <input
              type="number"
              step="0.05"
              value={grossWeight}
              onChange={(e) => setGrossWeight(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Tare Weight (MT)</label>
            <input
              type="number"
              step="0.05"
              value={tareWeight}
              onChange={(e) => setTareWeight(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Net Weight (Auto)</label>
            <div className="px-3 py-2 rounded-lg bg-[#172B4D] text-white font-semibold tabular-nums">
              {netWeight.toFixed(2)} MT
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Weighbridge Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Unloading Net (Optional MT)</label>
            <input
              type="number"
              step="0.05"
              value={unloadingNet}
              onChange={(e) => setUnloadingNet(e.target.value)}
              placeholder="If already unloaded"
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
            />
          </div>
        </div>

        {/* Mock Document Upload */}
        <div className="p-3.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Upload className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <p className="font-medium text-[#172033] truncate">{slipName}</p>
              <p className="text-[11px] text-[#64748B]">Simulated weighbridge slip upload</p>
            </div>
          </div>
          <label className="px-3 py-1.5 rounded-lg bg-white border border-[#E5EAF1] hover:border-[#2563EB] text-[#172B4D] font-medium cursor-pointer shrink-0">
            Choose File
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setSlipName(file.name);
              }}
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-medium">
            Save Weight Record
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

const ConfirmDeliveryModal: React.FC<{
  trip: Trip;
  onClose: () => void;
  onConfirm: (payload: {
    tripId: string;
    deliveredQty: number;
    receiverName: string;
    receiverDesignation: string;
    slipName: string;
  }) => void;
}> = ({ trip, onClose, onConfirm }) => {
  const [deliveredQty, setDeliveredQty] = useState(
    trip.unloadingNetWeight ?? trip.loadingNetWeight ?? trip.expectedQty
  );
  const [receiverName, setReceiverName] = useState(trip.receiverName || 'Subhashish Bose');
  const [receiverDesignation, setReceiverDesignation] = useState(
    trip.receiverDesignation || 'Plant Materials Supervisor'
  );
  const [slipName, setSlipName] = useState(trip.deliverySlip || `POD-${trip.id.slice(-4)}-SIGNED.pdf`);

  return (
    <ModalShell title={`Confirm Delivery — ${trip.id}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm({
            tripId: trip.id,
            deliveredQty: Number(deliveredQty),
            receiverName,
            receiverDesignation,
            slipName,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1]">
          <p className="font-semibold text-[#172033]">{trip.destination}</p>
          <p className="text-[#64748B] mt-0.5 tabular-nums">
            Truck: {trip.truckNumber} · Loaded Net: {formatMT(trip.loadingNetWeight ?? trip.expectedQty)}
          </p>
        </div>

        <div>
          <label className="block font-medium text-[#64748B] mb-1">Delivered / Unloading Quantity (MT)</label>
          <input
            type="number"
            step="0.05"
            value={deliveredQty}
            onChange={(e) => setDeliveredQty(Number(e.target.value))}
            className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Receiver Name</label>
            <input
              type="text"
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Designation</label>
            <input
              type="text"
              value={receiverDesignation}
              onChange={(e) => setReceiverDesignation(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#16A34A]" />
            <div>
              <p className="font-medium text-[#172033]">{slipName}</p>
              <p className="text-[11px] text-[#64748B]">Signed POD &amp; unloading photo attached (Demo)</p>
            </div>
          </div>
          <label className="px-2.5 py-1 rounded-lg bg-white border border-[#E5EAF1] cursor-pointer text-[11px] font-medium">
            Replace
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setSlipName(f.name);
              }}
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-medium">
            Confirm Delivery
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

const GenerateInvoiceModal: React.FC<{
  trips: Trip[];
  preselectedTripId?: string;
  onClose: () => void;
  onGenerate: (tripId: string) => void;
}> = ({ trips, preselectedTripId, onClose, onGenerate }) => {
  const sorted = [...trips].sort((a, b) =>
    a.status === 'Verified' ? -1 : b.status === 'Verified' ? 1 : 0
  );
  const [selectedId, setSelectedId] = useState(
    preselectedTripId || sorted[0]?.id || ''
  );
  const trip = trips.find((t) => t.id === selectedId);
  const billable = trip
    ? trip.verifiedBillableQty ??
      computeBillableQty(trip.verificationRule, trip.loadingNetWeight, trip.unloadingNetWeight, trip.expectedQty)
    : 0;
  const total = trip ? Math.round(billable * trip.ratePerMT) : 0;

  return (
    <ModalShell title="Generate Client Invoice" onClose={onClose}>
      {trips.length === 0 ? (
        <p className="text-xs text-[#64748B]">All trips have already been billed. Create a new trip to generate another invoice.</p>
      ) : (
        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Select Unbilled Trip</label>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              {sorted.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.clientProject} ({t.status})
                </option>
              ))}
            </select>
          </div>
          {trip && (
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-2">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Client / Project</span>
                <span className="font-semibold text-[#172033]">{trip.clientProject}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Configured Billing Basis</span>
                <span className="font-medium text-[#172B4D] text-right max-w-[240px]">{trip.verificationRule}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Verified Billable Quantity</span>
                <span className="font-semibold text-[#172033] tabular-nums">{billable.toFixed(2)} MT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Contract Rate</span>
                <span className="font-semibold text-[#172033] tabular-nums">₹{trip.ratePerMT}/MT</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#E5EAF1] text-sm font-bold text-[#172B4D]">
                <span>Invoice Total</span>
                <span className="tabular-nums">{formatINR(total)}</span>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
              Cancel
            </button>
            <button
              onClick={() => selectedId && onGenerate(selectedId)}
              className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
            >
              Generate Invoice
            </button>
          </div>
        </div>
      )}
    </ModalShell>
  );
};

const AddExpenseModal: React.FC<{
  fleet: Vehicle[];
  trips: Trip[];
  onClose: () => void;
  onAdd: (exp: Omit<Expense, 'id'>) => void;
}> = ({ fleet, trips, onClose, onAdd }) => {
  const [category, setCategory] = useState<Expense['category']>('Fuel');
  const [truckNumber, setTruckNumber] = useState(fleet[0]?.regNumber || '');
  const [tripId, setTripId] = useState(trips[0]?.id || '');
  const [amount, setAmount] = useState(14500);
  const [date, setDate] = useState('2026-11-27');
  const [description, setDescription] = useState('');
  const [receiptRef, setReceiptRef] = useState('VCH-2026-412');

  return (
    <ModalShell title="Record Operational Expense" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAdd({
            category,
            truckNumber,
            tripId: tripId || undefined,
            amount: Number(amount) || 0,
            date,
            description: description.trim() || `${category} voucher for ${truckNumber}`,
            receiptRef,
          });
        }}
        className="space-y-3.5 text-xs"
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Expense['category'])}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              <option value="Fuel">Fuel</option>
              <option value="Driver Allowance">Driver Allowance</option>
              <option value="Vehicle Maintenance">Vehicle Maintenance</option>
              <option value="Toll Charges">Toll Charges</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Amount (₹)</label>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Truck</label>
            <select
              value={truckNumber}
              onChange={(e) => setTruckNumber(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              {fleet.map((v) => (
                <option key={v.id} value={v.regNumber}>
                  {v.regNumber}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Linked Trip (Optional)</label>
            <select
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg bg-white"
            >
              <option value="">None (General Fleet)</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#64748B] mb-1">Receipt / Voucher Ref</label>
            <input
              type="text"
              value={receiptRef}
              onChange={(e) => setReceiptRef(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg tabular-nums"
            />
          </div>
        </div>
        <div>
          <label className="block font-medium text-[#64748B] mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g., 160L diesel refill at Panagarh IOCL"
            className="w-full px-3 py-2 border border-[#E5EAF1] rounded-lg"
            required
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-[#E5EAF1] text-[#64748B]">
            Cancel
          </button>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#2563EB] text-white font-medium">
            Save Expense
          </button>
        </div>
      </form>
    </ModalShell>
  );
};