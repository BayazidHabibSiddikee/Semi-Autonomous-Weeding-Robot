import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { PlacedRobotModule, ROS_MODULE_CATALOG, ROS_MODULE_LIST } from '../game/rosPhysicsEngine';

export type StoreCategoryFilter =
  | 'All'
  | 'Electronics & ICs'
  | 'Power & Compute'
  | 'Drivetrain'
  | 'Structure'
  | 'Perception'
  | 'Actuators & Payload'
  | 'Harness & Plans';

export interface StoreCatalogItem {
  sku: string;
  moduleId?: string;
  name: string;
  shortName: string;
  category: Exclude<StoreCategoryFilter, 'All'>;
  unitPriceUsd: number;
  stockQty: number;
  massKg: number;
  summary: string;
}

export interface CartItem {
  sku: string;
  name: string;
  category: string;
  unitPriceUsd: number;
  massKg: number;
  qty: number;
}

export type ShippingTierId = 'ground' | 'express' | 'pickup';

export type PaymentMethodId = 'card_sandbox' | 'purchase_order' | 'ach_wire' | 'cod';

export type OrderPaymentStatus =
  | 'paid_sandbox'
  | 'net30_approved'
  | 'awaiting_wire'
  | 'cod_pending';

export interface ShippingAddressInput {
  fullName: string;
  email: string;
  street: string;
  city: string;
  stateRegion: string;
  postalCode: string;
  country: string;
  phone: string;
}

export interface OrderRecord {
  orderId: string;
  orderNumber: string;
  roverName: string;
  paymentMethod: PaymentMethodId;
  paymentSummary: string;
  paymentStatus: OrderPaymentStatus;
  shippingTier: ShippingTierId;
  shippingRegion: string;
  recipientName: string;
  itemCount: number;
  subtotalUsd: number;
  discountUsd: number;
  shippingUsd: number;
  taxUsd: number;
  totalUsd: number;
  items: CartItem[];
  lineSummary: string[];
  createdAtIso: string;
  syncedToCloud: boolean;
}

const CART_STORAGE_KEY = 'rf_hardware_cart_v1';
const ORDERS_STORAGE_KEY = 'rf_hardware_orders_v1';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;

const SERVICE_AND_HARNESS_SKUS: StoreCatalogItem[] = [
  {
    sku: 'SVC-HRN-KIT',
    name: 'Custom Crimped CAN-FD & Power Harness Assembly',
    shortName: 'Crimped Harness Kit',
    category: 'Harness & Plans',
    unitPriceUsd: 48,
    stockQty: 40,
    massKg: 0.19,
    summary: 'Silicone AWG power trunk + XT60/XT90 pigtails + pre-terminated JST-GH 4-pin CAN cables.',
  },
  {
    sku: 'SVC-ROS2-IMG',
    name: 'Pre-Flashed ROS 2 Humble & Weed-Vision NVMe/SD Kit',
    shortName: 'ROS2 Vision Image',
    category: 'Harness & Plans',
    unitPriceUsd: 29,
    stockQty: 65,
    massKg: 0.02,
    summary: 'Industrial 128GB card preloaded with Nav2 stack, Hailo/YOLO weights & calibration scripts.',
  },
  {
    sku: 'SVC-RTK-BASE',
    name: 'Estate RTK-GNSS Correction Base Station + Tripod',
    shortName: 'RTK Base Station',
    category: 'Harness & Plans',
    unitPriceUsd: 340,
    stockQty: 9,
    massKg: 1.45,
    summary: 'Solar-backed NTRIP & 915MHz LoRa RTCM3 base station delivering 1.5 cm rover repeatability.',
  },
  {
    sku: 'PLAN-FLT-PRO',
    name: 'RoboFarma Fleet Telemetry & OTA Studio Plan (1 Year)',
    shortName: 'Fleet Pro Annual',
    category: 'Harness & Plans',
    unitPriceUsd: 240,
    stockQty: 999,
    massKg: 0,
    summary: 'Unlimited cloud mission logs, automated recharge scheduling & multi-rover OTA deploys.',
  },
];

export const STORE_CATALOG: StoreCatalogItem[] = [
  ...ROS_MODULE_LIST.map((m) => ({
    sku: m.partNumber,
    moduleId: m.id,
    name: m.name,
    shortName: m.shortName,
    category: m.category,
    unitPriceUsd: m.unitPriceUsd,
    stockQty: m.stockQty,
    massKg: m.massKg,
    summary: m.description,
  })),
  ...SERVICE_AND_HARNESS_SKUS,
];

export const SHIPPING_TIERS: Array<{
  id: ShippingTierId;
  label: string;
  eta: string;
  baseCostUsd: number;
  freeOverUsd?: number;
}> = [
  {
    id: 'ground',
    label: 'Standard Ground Freight',
    eta: '4–6 business days',
    baseCostUsd: 24,
    freeOverUsd: 750,
  },
  {
    id: 'express',
    label: 'Express Air Lab Courier',
    eta: '1–2 business days',
    baseCostUsd: 68,
  },
  {
    id: 'pickup',
    label: 'Regional Agri Depot Pickup',
    eta: 'Ready in 24h',
    baseCostUsd: 0,
  },
];

export function loadStoredCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is CartItem =>
        Boolean(
          i &&
            typeof i.sku === 'string' &&
            typeof i.name === 'string' &&
            typeof i.unitPriceUsd === 'number' &&
            typeof i.qty === 'number' &&
            i.qty > 0
        )
    );
  } catch {
    return [];
  }
}

export function saveStoredCart(items: CartItem[]): void {
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function loadStoredOrders(): OrderRecord[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (o): o is OrderRecord =>
        Boolean(o && typeof o.orderId === 'string' && typeof o.orderNumber === 'string')
    );
  } catch {
    return [];
  }
}

export function saveStoredOrders(orders: OrderRecord[]): void {
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 30)));
  } catch {
    // ignore quota errors
  }
}

export function buildCartItemsFromRover(
  modules: PlacedRobotModule[],
  includeHarnessKit: boolean,
  harnessCostOverrideUsd?: number
): CartItem[] {
  const counts = new Map<string, CartItem>();
  for (const mod of modules) {
    if (!mod.enabled) continue;
    const spec = ROS_MODULE_CATALOG[mod.moduleId];
    if (!spec) continue;
    const existing = counts.get(spec.partNumber);
    if (existing) {
      existing.qty += 1;
    } else {
      counts.set(spec.partNumber, {
        sku: spec.partNumber,
        name: spec.name,
        category: spec.category,
        unitPriceUsd: spec.unitPriceUsd,
        massKg: spec.massKg,
        qty: 1,
      });
    }
  }
  if (includeHarnessKit && counts.size > 0) {
    const harnessSku = SERVICE_AND_HARNESS_SKUS[0];
    counts.set(harnessSku.sku, {
      sku: harnessSku.sku,
      name: harnessSku.name,
      category: harnessSku.category,
      unitPriceUsd:
        typeof harnessCostOverrideUsd === 'number' && harnessCostOverrideUsd >= 18
          ? harnessCostOverrideUsd
          : harnessSku.unitPriceUsd,
      massKg: harnessSku.massKg,
      qty: 1,
    });
  }
  return Array.from(counts.values());
}

export interface CartFinancialBreakdown {
  subtotalUsd: number;
  discountUsd: number;
  promoLabel: string | null;
  shippingUsd: number;
  taxUsd: number;
  totalUsd: number;
  totalMassKg: number;
  totalItemCount: number;
}

export function computeCartTotals(
  items: CartItem[],
  shippingTier: ShippingTierId,
  rawPromoCode: string
): CartFinancialBreakdown {
  const subtotalUsd = items.reduce((sum, i) => sum + i.unitPriceUsd * i.qty, 0);
  const totalMassKg = items.reduce((sum, i) => sum + i.massKg * i.qty, 0);
  const totalItemCount = items.reduce((sum, i) => sum + i.qty, 0);

  const code = rawPromoCode.trim().toUpperCase();
  let discountUsd = 0;
  let promoLabel: string | null = null;
  if (items.length > 0) {
    if (code === 'AGRI10') {
      discountUsd = Number((subtotalUsd * 0.1).toFixed(2));
      promoLabel = 'AGRI10 (10% Agritech Grant)';
    } else if (code === 'ROBOFIRST' && subtotalUsd >= 150) {
      discountUsd = 50;
      promoLabel = 'ROBOFIRST ($50 Builder Credit)';
    }
  }

  const discountedSubtotal = Math.max(0, subtotalUsd - discountUsd);
  const tierMeta = SHIPPING_TIERS.find((t) => t.id === shippingTier) ?? SHIPPING_TIERS[0];
  let shippingUsd = 0;
  if (items.length > 0) {
    if (tierMeta.freeOverUsd && discountedSubtotal >= tierMeta.freeOverUsd) {
      shippingUsd = 0;
    } else {
      shippingUsd = tierMeta.baseCostUsd;
    }
  }

  const taxUsd = Number((discountedSubtotal * 0.0825).toFixed(2));
  const totalUsd = Number((discountedSubtotal + shippingUsd + taxUsd).toFixed(2));

  return {
    subtotalUsd: Number(subtotalUsd.toFixed(2)),
    discountUsd,
    promoLabel,
    shippingUsd,
    taxUsd,
    totalUsd,
    totalMassKg: Number(totalMassKg.toFixed(2)),
    totalItemCount,
  };
}

export function detectCardBrand(digitsOnly: string): string {
  if (/^4/.test(digitsOnly)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digitsOnly)) return 'Mastercard';
  if (/^3[47]/.test(digitsOnly)) return 'Amex';
  if (/^6(?:011|5)/.test(digitsOnly)) return 'Discover';
  return 'Card';
}

export function passesLuhnCheck(digitsOnly: string): boolean {
  if (digitsOnly.length < 13 || digitsOnly.length > 19 || !/^\d+$/.test(digitsOnly)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i--) {
    let digit = Number(digitsOnly[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateCardExpiry(mmYy: string): boolean {
  const match = mmYy.trim().match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  return year > currentYear || (year === currentYear && month >= currentMonth);
}

export function sanitizeField(raw: string, maxLen: number): string {
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

export async function saveOrderToCloud(userId: string, order: OrderRecord): Promise<void> {
  if (!SAFE_ID_PATTERN.test(userId) || !SAFE_ID_PATTERN.test(order.orderId)) {
    throw new Error('Invalid user or order identifier.');
  }
  const docPath = `users/${userId}/roverOrders/${order.orderId}`;
  const ref = doc(db, 'users', userId, 'roverOrders', order.orderId);

  const boundedLines = order.lineSummary
    .map((line) => sanitizeField(line, 96))
    .filter((line) => line.length > 0)
    .slice(0, 24);
  if (boundedLines.length === 0) {
    boundedLines.push(`${order.itemCount}× Rover Hardware Assembly ($${order.subtotalUsd})`);
  }

  try {
    await setDoc(ref, {
      ownerId: userId,
      orderNumber: sanitizeField(order.orderNumber, 32),
      roverName: sanitizeField(order.roverName || 'Custom Studio Rover', 64),
      paymentMethod: order.paymentMethod,
      paymentSummary: sanitizeField(order.paymentSummary, 80),
      paymentStatus: order.paymentStatus,
      shippingTier: order.shippingTier,
      shippingRegion: sanitizeField(order.shippingRegion, 96),
      itemCount: Math.max(1, Math.round(order.itemCount)),
      subtotalUsd: Number(order.subtotalUsd.toFixed(2)),
      discountUsd: Number(order.discountUsd.toFixed(2)),
      shippingUsd: Number(order.shippingUsd.toFixed(2)),
      taxUsd: Number(order.taxUsd.toFixed(2)),
      totalUsd: Number(order.totalUsd.toFixed(2)),
      lineSummary: boundedLines,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function fetchOrdersFromCloud(userId: string): Promise<OrderRecord[]> {
  if (!SAFE_ID_PATTERN.test(userId)) return [];
  const colPath = `users/${userId}/roverOrders`;
  const ordersQuery = query(
    collection(db, colPath),
    where('ownerId', '==', userId),
    limit(25)
  );
  try {
    const snap = await getDocs(ordersQuery);
    const list: OrderRecord[] = [];
    snap.forEach((d) => {
      const data = d.data();
      const createdAtIso =
        data.createdAt instanceof Timestamp
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      list.push({
        orderId: d.id,
        orderNumber: String(data.orderNumber ?? d.id),
        roverName: String(data.roverName ?? 'Studio Rover'),
        paymentMethod: (data.paymentMethod as PaymentMethodId) ?? 'card_sandbox',
        paymentSummary: String(data.paymentSummary ?? ''),
        paymentStatus: (data.paymentStatus as OrderPaymentStatus) ?? 'paid_sandbox',
        shippingTier: (data.shippingTier as ShippingTierId) ?? 'ground',
        shippingRegion: String(data.shippingRegion ?? ''),
        recipientName: '',
        itemCount: Number(data.itemCount ?? 1),
        subtotalUsd: Number(data.subtotalUsd ?? 0),
        discountUsd: Number(data.discountUsd ?? 0),
        shippingUsd: Number(data.shippingUsd ?? 0),
        taxUsd: Number(data.taxUsd ?? 0),
        totalUsd: Number(data.totalUsd ?? 0),
        items: [],
        lineSummary: Array.isArray(data.lineSummary)
          ? data.lineSummary.map((s) => String(s))
          : [],
        createdAtIso,
        syncedToCloud: true,
      });
    });
    list.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}
