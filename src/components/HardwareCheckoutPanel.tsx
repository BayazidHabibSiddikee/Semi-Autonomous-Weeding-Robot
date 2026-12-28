import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, User } from 'firebase/auth';
import {
  Building2,
  CheckCircle2,
  Cloud,
  CreditCard,
  Download,
  Landmark,
  Minus,
  PackageCheck,
  Plus,
  ReceiptText,
  Search,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react';
import { PlacedRobotModule } from '../game/rosPhysicsEngine';
import { auth, googleProvider } from '../lib/firebaseApp';
import {
  CartItem,
  OrderPaymentStatus,
  OrderRecord,
  PaymentMethodId,
  SHIPPING_TIERS,
  STORE_CATALOG,
  ShippingAddressInput,
  ShippingTierId,
  StoreCategoryFilter,
  buildCartItemsFromRover,
  computeCartTotals,
  detectCardBrand,
  fetchOrdersFromCloud,
  loadStoredCart,
  loadStoredOrders,
  passesLuhnCheck,
  sanitizeField,
  saveOrderToCloud,
  saveStoredCart,
  saveStoredOrders,
  validateCardExpiry,
} from '../services/hardwareStoreService';

interface Props {
  roverName: string;
  rosModules: PlacedRobotModule[];
  externalCartTrigger?: {
    nonce: number;
    includeHarnessKit: boolean;
    harnessEstimateUsd: number;
    openCheckoutDirectly: boolean;
  } | null;
  onLogEvent?: (msg: string) => void;
  fullStudio?: boolean;
}

type CheckoutSubTab = 'catalog' | 'cart' | 'checkout' | 'orders';

const STORE_CATEGORIES: StoreCategoryFilter[] = [
  'All',
  'Electronics & ICs',
  'Power & Compute',
  'Drivetrain',
  'Structure',
  'Perception',
  'Actuators & Payload',
  'Harness & Plans',
];

const DEFAULT_ADDRESS: ShippingAddressInput = {
  fullName: '',
  email: '',
  street: '',
  city: '',
  stateRegion: '',
  postalCode: '',
  country: 'United States',
  phone: '',
};

export const HardwareCheckoutPanel: React.FC<Props> = ({
  roverName,
  rosModules,
  externalCartTrigger,
  onLogEvent,
  fullStudio = false,
}) => {
  const [subTab, setSubTab] = useState<CheckoutSubTab>('catalog');
  const [catFilter, setCatFilter] = useState<StoreCategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => loadStoredCart());
  const [shippingTier, setShippingTier] = useState<ShippingTierId>('ground');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');

  const [address, setAddress] = useState<ShippingAddressInput>(DEFAULT_ADDRESS);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('card_sandbox');

  // Sensitive card fields live strictly in transient component memory and are wiped immediately on order submit
  const [cardHolder, setCardHolder] = useState('');
  const [cardNumberRaw, setCardNumberRaw] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  const [poOrg, setPoOrg] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [achBankName, setAchBankName] = useState('');
  const [achLast4, setAchLast4] = useState('');
  const [codNotes, setCodNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<OrderRecord[]>(() => loadStoredOrders());
  const [latestOrder, setLatestOrder] = useState<OrderRecord | null>(null);

  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    saveStoredCart(cart);
  }, [cart]);

  useEffect(() => {
    saveStoredOrders(orders);
  }, [orders]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCloudUser(u);
      if (u?.email && !address.email) {
        setAddress((prev) => ({
          ...prev,
          email: u.email ?? prev.email,
          fullName: prev.fullName || u.displayName || '',
        }));
      }
      if (u && u.emailVerified) {
        void fetchOrdersFromCloud(u.uid)
          .then((cloudOrders) => {
            if (cloudOrders.length === 0) return;
            setOrders((prev) => {
              const seen = new Set(prev.map((o) => o.orderId));
              const merged = [...prev];
              for (const co of cloudOrders) {
                if (!seen.has(co.orderId)) merged.push(co);
              }
              return merged.sort(
                (a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime()
              );
            });
          })
          .catch(() => {
            // Keep local orders if offline or unconfigured
          });
      }
    });
    return () => unsub();
  }, [address.email]);

  const importActiveRoverBom = useCallback(
    (includeHarnessKit: boolean, harnessOverrideUsd?: number, goToCheckout?: boolean) => {
      const nextItems = buildCartItemsFromRover(
        rosModules,
        includeHarnessKit,
        harnessOverrideUsd
      );
      if (nextItems.length === 0) {
        setFormError('No enabled modules on the current rover to import.');
        return;
      }
      setCart(nextItems);
      setLatestOrder(null);
      setFormError(null);
      setSubTab(goToCheckout ? 'checkout' : 'cart');
      onLogEvent?.(
        `[Procurement] Loaded ${nextItems.reduce((s, i) => s + i.qty, 0)} modules from "${roverName}" into cart.`
      );
    },
    [onLogEvent, rosModules, roverName]
  );

  useEffect(() => {
    if (!externalCartTrigger) return;
    importActiveRoverBom(
      externalCartTrigger.includeHarnessKit,
      externalCartTrigger.harnessEstimateUsd,
      externalCartTrigger.openCheckoutDirectly
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalCartTrigger?.nonce]);

  const activeRoverQuote = useMemo(() => {
    const items = buildCartItemsFromRover(rosModules, false);
    const totalUsd = items.reduce((s, i) => s + i.unitPriceUsd * i.qty, 0);
    const count = items.reduce((s, i) => s + i.qty, 0);
    return { count, totalUsd };
  }, [rosModules]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return STORE_CATALOG.filter((item) => {
      if (catFilter !== 'All' && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.shortName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [catFilter, searchQuery]);

  const totals = useMemo(
    () => computeCartTotals(cart, shippingTier, appliedPromo),
    [appliedPromo, cart, shippingTier]
  );

  const handleAddToCart = (sku: string) => {
    const item = STORE_CATALOG.find((i) => i.sku === sku);
    if (!item) return;
    setLatestOrder(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.sku === sku);
      if (existing) {
        return prev.map((c) => (c.sku === sku ? { ...c, qty: Math.min(99, c.qty + 1) } : c));
      }
      return [
        ...prev,
        {
          sku: item.sku,
          name: item.shortName,
          category: item.category,
          unitPriceUsd: item.unitPriceUsd,
          massKg: item.massKg,
          qty: 1,
        },
      ];
    });
  };

  const handleUpdateQty = (sku: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.sku === sku ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleApplyPromo = () => {
    const normalized = promoInput.trim().toUpperCase();
    if (normalized === 'AGRI10' || normalized === 'ROBOFIRST') {
      setAppliedPromo(normalized);
      setFormError(null);
    } else if (!normalized) {
      setAppliedPromo('');
    } else {
      setFormError('Unrecognized code. Try AGRI10 (10% off) or ROBOFIRST ($50 off $150+).');
    }
  };

  const handleFormatCardInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 16);
    const groups = digits.match(/.{1,4}/g);
    setCardNumberRaw(groups ? groups.join(' ') : digits);
  };

  const handleFormatExpiryInput = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      setCardExpiry(`${digits.slice(0, 2)}/${digits.slice(2)}`);
    } else {
      setCardExpiry(digits);
    }
  };

  const handleFillSandboxTestCard = () => {
    setCardHolder(address.fullName || 'Field Robotics Builder');
    setCardNumberRaw('4242 4242 4242 4242');
    setCardExpiry('12/29');
    setCardCvc('424');
    setFormError(null);
  };

  const handleSignInCloud = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onLogEvent?.('[Orders] Signed in — new rover orders will sync to your account.');
    } catch {
      onLogEvent?.('[Orders] Google sign-in cancelled; orders remain saved locally.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (cart.length === 0) {
      setFormError('Your hardware cart is empty.');
      return;
    }

    const fullName = sanitizeField(address.fullName, 64);
    const email = sanitizeField(address.email, 96);
    const street = sanitizeField(address.street, 96);
    const city = sanitizeField(address.city, 48);
    const stateRegion = sanitizeField(address.stateRegion, 32);
    const postalCode = sanitizeField(address.postalCode, 20);
    const country = sanitizeField(address.country, 48);
    const phone = sanitizeField(address.phone, 24);

    if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('Enter a valid recipient name and email address.');
      return;
    }
    if (shippingTier !== 'pickup' && (street.length < 4 || city.length < 2 || postalCode.length < 3)) {
      setFormError('Complete shipping street, city, and postal code.');
      return;
    }

    let paymentSummary = '';
    let paymentStatus: OrderPaymentStatus = 'paid_sandbox';

    if (paymentMethod === 'card_sandbox') {
      const digits = cardNumberRaw.replace(/\D/g, '');
      const holder = sanitizeField(cardHolder, 64);
      if (holder.length < 2) {
        setFormError('Enter the cardholder name.');
        return;
      }
      if (!passesLuhnCheck(digits)) {
        setFormError('Enter a valid card number (or click Fill Test Visa).');
        return;
      }
      if (!validateCardExpiry(cardExpiry)) {
        setFormError('Enter a valid future expiry in MM/YY format.');
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc.trim())) {
        setFormError('Enter a 3- or 4-digit security code.');
        return;
      }
      const brand = detectCardBrand(digits);
      paymentSummary = `${brand} •••• ${digits.slice(-4)}`;
      paymentStatus = 'paid_sandbox';
    } else if (paymentMethod === 'purchase_order') {
      const org = sanitizeField(poOrg, 48);
      const po = sanitizeField(poNumber, 28);
      if (org.length < 2 || po.length < 3) {
        setFormError('Enter your organization name and Purchase Order number.');
        return;
      }
      paymentSummary = `Net-30 PO ${po} (${org})`;
      paymentStatus = 'net30_approved';
    } else if (paymentMethod === 'ach_wire') {
      const bank = sanitizeField(achBankName, 40);
      const last4 = achLast4.replace(/\D/g, '').slice(-4);
      if (bank.length < 2 || last4.length !== 4) {
        setFormError('Enter your bank name and last 4 account digits for wire matching.');
        return;
      }
      paymentSummary = `ACH ${bank} •••• ${last4}`;
      paymentStatus = 'awaiting_wire';
    } else {
      if (phone.length < 7) {
        setFormError('Enter a valid contact phone number for Cash on Delivery confirmation.');
        return;
      }
      const note = sanitizeField(codNotes, 32);
      paymentSummary = note ? `COD (${note})` : `COD · ${phone}`;
      paymentStatus = 'cod_pending';
    }

    setSubmitting(true);
    const stamp = Date.now().toString(36).toUpperCase();
    const orderId = `ord_${Date.now()}`;
    const orderNumber = `RF-${stamp.slice(-6)}`;

    const newOrder: OrderRecord = {
      orderId,
      orderNumber,
      roverName: sanitizeField(roverName || 'Custom Studio Rover', 64),
      paymentMethod,
      paymentSummary,
      paymentStatus,
      shippingTier,
      shippingRegion:
        shippingTier === 'pickup'
          ? 'Regional Agri Depot Pickup'
          : `${city}, ${stateRegion || country} ${postalCode}`.trim(),
      recipientName: fullName,
      itemCount: totals.totalItemCount,
      subtotalUsd: totals.subtotalUsd,
      discountUsd: totals.discountUsd,
      shippingUsd: totals.shippingUsd,
      taxUsd: totals.taxUsd,
      totalUsd: totals.totalUsd,
      items: cart.map((i) => ({ ...i })),
      lineSummary: cart
        .slice(0, 24)
        .map((i) => `${i.qty}× ${i.name} ($${(i.unitPriceUsd * i.qty).toFixed(0)})`),
      createdAtIso: new Date().toISOString(),
      syncedToCloud: false,
    };

    // Wipe sensitive card inputs immediately before state transition
    setCardNumberRaw('');
    setCardCvc('');
    setCardExpiry('');

    if (cloudUser && cloudUser.emailVerified) {
      try {
        await saveOrderToCloud(cloudUser.uid, newOrder);
        newOrder.syncedToCloud = true;
      } catch {
        newOrder.syncedToCloud = false;
      }
    }

    setOrders((prev) => [newOrder, ...prev]);
    setLatestOrder(newOrder);
    setCart([]);
    setAppliedPromo('');
    setPromoInput('');
    setSubmitting(false);
    setSubTab('orders');

    onLogEvent?.(
      `[Procurement] Order #${newOrder.orderNumber} placed (${newOrder.paymentSummary}) · Total $${newOrder.totalUsd.toFixed(2)}.`
    );
  };

  const handleDownloadInvoice = (order: OrderRecord) => {
    const lines = [
      `ROBOFARMA HARDWARE PROCUREMENT RECEIPT`,
      `Order Number: ${order.orderNumber}`,
      `Date: ${new Date(order.createdAtIso).toLocaleString()}`,
      `Rover Configuration: ${order.roverName}`,
      `Payment Method: ${order.paymentSummary} (${order.paymentStatus})`,
      `Shipping: ${order.shippingTier} — ${order.shippingRegion}`,
      ``,
      `ITEMS:`,
      ...order.lineSummary.map((l) => `  - ${l}`),
      ``,
      `Subtotal:  $${order.subtotalUsd.toFixed(2)}`,
      `Discount: -$${order.discountUsd.toFixed(2)}`,
      `Shipping:  $${order.shippingUsd.toFixed(2)}`,
      `Tax:       $${order.taxUsd.toFixed(2)}`,
      `TOTAL:     $${order.totalUsd.toFixed(2)}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RoboFarma_Invoice_${order.orderNumber}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const scrollClass = fullStudio
    ? 'p-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto'
    : 'p-4 space-y-3.5 max-h-[545px] overflow-y-auto';

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Sub-navigation bar */}
      <div className="px-4 pt-3 pb-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-white">
        <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#F2F6F3] rounded-lg text-[10.5px] w-full">
          {(
            [
              { id: 'catalog', label: 'Parts Store' },
              { id: 'cart', label: `Cart (${totals.totalItemCount})` },
              { id: 'checkout', label: 'Payment' },
              { id: 'orders', label: `Orders (${orders.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`py-1.5 px-2 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                subTab === t.id
                  ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className={scrollClass}>
        {formError && (
          <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            {formError}
          </div>
        )}

        {/* TAB 1: HARDWARE STORE & ACTIVE ROVER BOM IMPORT */}
        {subTab === 'catalog' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-900/15 bg-[#F7FAF8] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    Active Build: {roverName}
                  </div>
                  <div className="text-[10.5px] text-slate-600 font-mono tabular-nums mt-0.5">
                    {activeRoverQuote.count} mounted parts · BOM ${activeRoverQuote.totalUsd.toLocaleString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => importActiveRoverBom(true, undefined, false)}
                  className="px-2.5 py-1.5 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span>Load Full BOM</span>
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search hardware catalog"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PDU, MPPT, STM32, LiDAR, wheel, harness..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {STORE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatFilter(cat)}
                  className={`px-2 py-1 rounded border text-[10px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    catFilter === cat
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {cat === 'Electronics & ICs'
                    ? 'ICs & Power'
                    : cat === 'Power & Compute'
                    ? 'Batteries & AI'
                    : cat === 'Actuators & Payload'
                    ? 'Actuators'
                    : cat}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              {filteredCatalog.map((item) => {
                const inCartQty = cart.find((c) => c.sku === item.sku)?.qty ?? 0;
                return (
                  <div
                    key={item.sku}
                    className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{item.shortName}</div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate">
                        {item.sku} · {item.stockQty > 0 ? `${item.stockQty} in stock` : 'Backorder'} ·{' '}
                        {Math.round(item.massKg * 1000)}g
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        ${item.unitPriceUsd}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddToCart(item.sku)}
                        className="px-2.5 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{inCartQty > 0 ? `Add (${inCartQty})` : 'Add'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: CART & SHIPPING SUMMARY */}
        {subTab === 'cart' && (
          <div className="space-y-3">
            {cart.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center space-y-2.5">
                <ShoppingCart className="w-6 h-6 text-slate-400 mx-auto" />
                <div className="text-xs font-semibold text-slate-900">Your hardware cart is empty</div>
                <p className="text-[11px] text-slate-600">
                  Import your active Studio Rover BOM or pick individual electrical and mechanical parts.
                </p>
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => importActiveRoverBom(true, undefined, false)}
                    className="px-3 py-1.5 rounded-lg bg-[#174D36] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Import Active Rover BOM
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubTab('catalog')}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium cursor-pointer whitespace-nowrap"
                  >
                    Browse Parts Store
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    {totals.totalItemCount} Items · {totals.totalMassKg.toFixed(2)} kg
                  </span>
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[11px] text-rose-700 hover:underline cursor-pointer"
                  >
                    Clear Cart
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
                  {cart.map((item) => (
                    <div
                      key={item.sku}
                      className="p-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{item.name}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-500">
                          {item.sku} · ${item.unitPriceUsd} ea
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.sku, -1)}
                          aria-label={`Decrease ${item.name}`}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono tabular-nums text-xs w-5 text-center font-semibold">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.sku, 1)}
                          aria-label={`Increase ${item.name}`}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 w-14 text-right">
                          ${(item.unitPriceUsd * item.qty).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.sku, -item.qty)}
                          aria-label={`Remove ${item.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Shipping Method */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-700 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Shipping &amp; Freight</span>
                  </div>
                  <div className="grid grid-cols-1 gap-1">
                    {SHIPPING_TIERS.map((tier) => {
                      const effectiveCost =
                        tier.freeOverUsd && totals.subtotalUsd - totals.discountUsd >= tier.freeOverUsd
                          ? 0
                          : tier.baseCostUsd;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setShippingTier(tier.id)}
                          className={`px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between text-[11px] cursor-pointer ${
                            shippingTier === tier.id
                              ? 'border-emerald-600 bg-emerald-50/70'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-slate-900">{tier.label}</div>
                            <div className="text-[10px] text-slate-500">{tier.eta}</div>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-slate-900">
                            {effectiveCost === 0 ? 'FREE' : `$${effectiveCost}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Grant / Promo Code */}
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="Grant or promo code"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="Grant code (AGRI10 or ROBOFIRST)"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    Apply
                  </button>
                </div>

                {/* Totals */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 text-xs font-mono tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Subtotal</span>
                    <span>${totals.subtotalUsd.toFixed(2)}</span>
                  </div>
                  {totals.discountUsd > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span className="font-sans">{totals.promoLabel}</span>
                      <span>-${totals.discountUsd.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Shipping</span>
                    <span>{totals.shippingUsd === 0 ? 'FREE' : `$${totals.shippingUsd.toFixed(2)}`}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">Estimated Tax (8.25%)</span>
                    <span>${totals.taxUsd.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-bold text-sm pt-1.5 border-t border-slate-200">
                    <span className="font-sans">Total</span>
                    <span>${totals.totalUsd.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSubTab('checkout')}
                  className="w-full py-2 px-3 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Continue to Payment (${totals.totalUsd.toFixed(2)})
                </button>
              </>
            )}
          </div>
        )}

        {/* TAB 3: PAYMENT CHECKOUT FORM */}
        {subTab === 'checkout' && (
          <form onSubmit={handlePlaceOrder} className="space-y-3">
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[10.5px] text-sky-900 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
              <span>
                Sandbox Procurement Checkout: Card details are validated in-browser and never persisted. Only masked payment references appear on order receipts.
              </span>
            </div>

            {cart.length === 0 ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center space-y-2">
                <div className="text-xs font-semibold text-slate-800">No items in cart</div>
                <button
                  type="button"
                  onClick={() => importActiveRoverBom(true, undefined, true)}
                  className="px-3 py-1.5 rounded-lg bg-[#174D36] text-white text-xs font-semibold cursor-pointer"
                >
                  Load Active Rover BOM
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-800">
                    1. Recipient &amp; Delivery Address
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={address.fullName}
                      onChange={(e) => setAddress((p) => ({ ...p, fullName: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email for Receipt *"
                      value={address.email}
                      onChange={(e) => setAddress((p) => ({ ...p, email: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                    <input
                      type="tel"
                      placeholder="Phone (required for COD)"
                      value={address.phone}
                      onChange={(e) => setAddress((p) => ({ ...p, phone: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                    <input
                      type="text"
                      placeholder="Country"
                      value={address.country}
                      onChange={(e) => setAddress((p) => ({ ...p, country: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                    />
                  </div>
                  {shippingTier !== 'pickup' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs">
                      <input
                        type="text"
                        required
                        placeholder="Street Address *"
                        value={address.street}
                        onChange={(e) => setAddress((p) => ({ ...p, street: e.target.value }))}
                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        required
                        placeholder="City *"
                        value={address.city}
                        onChange={(e) => setAddress((p) => ({ ...p, city: e.target.value }))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        placeholder="State / Province"
                        value={address.stateRegion}
                        onChange={(e) => setAddress((p) => ({ ...p, stateRegion: e.target.value }))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Postal Code *"
                        value={address.postalCode}
                        onChange={(e) => setAddress((p) => ({ ...p, postalCode: e.target.value }))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                    </div>
                  )}
                </div>

                {/* 2. Payment Method Selector */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-800">
                    2. Payment Method
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[10.5px]">
                    {(
                      [
                        { id: 'card_sandbox', label: 'Card', Icon: CreditCard },
                        { id: 'purchase_order', label: 'Net-30 PO', Icon: Building2 },
                        { id: 'ach_wire', label: 'ACH Wire', Icon: Landmark },
                        { id: 'cod', label: 'COD', Icon: Truck },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(id);
                          setFormError(null);
                        }}
                        className={`py-1.5 px-2 rounded-lg border flex items-center justify-center gap-1 font-medium cursor-pointer whitespace-nowrap ${
                          paymentMethod === id
                            ? 'border-[#174D36] bg-emerald-50 text-emerald-950 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {paymentMethod === 'card_sandbox' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-medium text-slate-600">
                          {cardNumberRaw.replace(/\D/g, '').length >= 4
                            ? `Detected: ${detectCardBrand(cardNumberRaw.replace(/\D/g, ''))}`
                            : 'Sandbox Card Input'}
                        </span>
                        <button
                          type="button"
                          onClick={handleFillSandboxTestCard}
                          className="text-[10.5px] font-semibold text-sky-700 hover:underline cursor-pointer"
                        >
                          Fill Test Visa
                        </button>
                      </div>
                      <input
                        type="text"
                        autoComplete="off"
                        placeholder="Cardholder Name"
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Card Number (e.g. 4242 4242 4242 4242)"
                        value={cardNumberRaw}
                        onChange={(e) => handleFormatCardInput(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-900"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          placeholder="MM/YY"
                          value={cardExpiry}
                          onChange={(e) => handleFormatExpiryInput(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-900"
                        />
                        <input
                          type="password"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={4}
                          placeholder="CVC"
                          value={cardCvc}
                          onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  {paymentMethod === 'purchase_order' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 text-xs">
                      <input
                        type="text"
                        placeholder="Organization / Co-op / University *"
                        value={poOrg}
                        onChange={(e) => setPoOrg(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        placeholder="Purchase Order Number (e.g. PO-2026-410) *"
                        value={poNumber}
                        onChange={(e) => setPoNumber(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {paymentMethod === 'ach_wire' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 text-xs">
                      <input
                        type="text"
                        placeholder="Originating Bank Name *"
                        value={achBankName}
                        onChange={(e) => setAchBankName(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="Account Last 4 Digits (for wire matching) *"
                        value={achLast4}
                        onChange={(e) => setAchLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-slate-900"
                      />
                    </div>
                  )}

                  {paymentMethod === 'cod' && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 space-y-1.5 text-xs">
                      <div className="text-[11px] text-slate-600">
                        Pay freight driver upon verified hardware inspection. Contact phone above is required.
                      </div>
                      <input
                        type="text"
                        placeholder="Gate / Barn Bay Instructions (optional)"
                        value={codNotes}
                        onChange={(e) => setCodNotes(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-sans font-medium text-slate-700">
                    Order Total ({totals.totalItemCount} items)
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    ${totals.totalUsd.toFixed(2)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#174D36] hover:bg-[#1f6246] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <PackageCheck className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Authorizing Order...'
                      : `Complete Sandbox Order ($${totals.totalUsd.toFixed(2)})`}
                  </span>
                </button>
              </>
            )}
          </form>
        )}

        {/* TAB 4: ORDER CONFIRMATION & LEDGER */}
        {subTab === 'orders' && (
          <div className="space-y-3">
            {latestOrder && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/75 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Order #{latestOrder.orderNumber} Confirmed</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadInvoice(latestOrder)}
                    className="text-[11px] font-semibold text-emerald-900 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Receipt</span>
                  </button>
                </div>
                <div className="text-[11px] text-emerald-900">
                  {latestOrder.roverName} · {latestOrder.paymentSummary} ·{' '}
                  <span className="font-mono font-semibold">${latestOrder.totalUsd.toFixed(2)}</span>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
              <div className="flex items-center gap-1.5 text-slate-700 truncate">
                <Cloud className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                <span className="truncate">
                  {cloudUser
                    ? `Cloud Ledger Synced (${cloudUser.email ?? 'Signed In'})`
                    : 'Local Browser Ledger'}
                </span>
              </div>
              {!cloudUser && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignInCloud}
                  className="text-[11px] font-semibold text-sky-800 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  {authBusy ? 'Signing in...' : 'Sync Orders'}
                </button>
              )}
            </div>

            {orders.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-600">
                No hardware orders placed yet. Build a rover BOM and complete sandbox checkout to generate a receipt.
              </div>
            ) : (
              <div className="space-y-2">
                {orders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <ReceiptText className="w-3.5 h-3.5 text-emerald-700" />
                        <span className="font-mono">#{ord.orderNumber}</span>
                        <span className="text-slate-500 font-normal truncate">
                          {ord.roverName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        ${ord.totalUsd.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-600 flex flex-wrap items-center justify-between gap-1">
                      <span>
                        {ord.paymentSummary} · {ord.itemCount} pcs
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {new Date(ord.createdAtIso).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[10.5px]">
                      <span className="text-slate-500 truncate">{ord.shippingRegion}</span>
                      <button
                        type="button"
                        onClick={() => handleDownloadInvoice(ord)}
                        className="text-emerald-800 font-semibold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Download className="w-3 h-3" />
                        <span>Invoice</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
