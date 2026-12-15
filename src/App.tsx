import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ShoppingBag,
  Search,
  Menu,
  X,
  ArrowRight,
  Truck,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  MapPin,
  Phone,
  Mail,
  Trash2,
  Plus,
  Minus,
  ChevronRight,
  AlertCircle,
  Lock,
  Sparkles,
  CreditCard,
  Globe,
  Filter,
  Tag,
  HelpCircle,
  Download,
  Printer,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import {
  DELIVERY_ZONES,
  type DeliveryZoneId,
  formatBDT,
  validateBdPhone,
  normalizeBdPhone,
  calculateOrderPricing,
  mapDbStatusToLabel,
  generateIdempotencyKey,
} from './lib/commerce';
import {
  type Category,
  type Product,
  type ProductVariant,
  type CartItem,
  type OrderRecord,
  HERO_IMAGE,
  SKU_IMAGE_MAP,
  BD_DISTRICTS,
  CATEGORIES,
  REAL_PRODUCTS,
  FAQ_ITEMS,
} from './data/catalog';
import { trackEvent } from './lib/analytics';
import { TRANSLATIONS, type Lang } from './lib/i18n';
import { computeAdminStats, buildOrdersCsv } from './lib/adminUtils';

const WhatsAppIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.51.08-1.16.11-1.87-.12-.44-.14-1-.33-1.71-.64-3.01-1.3-4.97-4.34-5.12-4.54-.15-.2-1.22-1.63-1.22-3.1 0-1.48.77-2.2 1.05-2.5.27-.3.6-.38.8-.38.2 0 .4 0 .57.01.18.01.43-.07.67.51.24.59.84 2.05.91 2.2.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.39-.45.52-.15.15-.31.31-.13.61.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.37 2.45 1.52.3.15.48.13.66-.08.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.75.83 2.05.98.3.15.5.22.57.35.08.12.08.72-.16 1.4z" />
  </svg>
);

const FacebookIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.84c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47H15.2c-1.24 0-1.63.77-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22c4.78-.76 8.43-4.92 8.43-9.94z" />
  </svg>
);

type PageRoute =
  | 'home'
  | 'shop'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'confirmation'
  | 'tracking'
  | 'account'
  | 'about'
  | 'faq'
  | 'returns'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'admin';

const ROUTE_PATHS: Record<PageRoute, string> = {
  home: '/',
  shop: '/shop',
  product: '/product',
  cart: '/cart',
  checkout: '/checkout',
  confirmation: '/confirmation',
  tracking: '/tracking',
  account: '/account',
  about: '/about',
  faq: '/faq',
  returns: '/returns',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  admin: '/admin',
};

function parseRouteFromPath(pathname: string): { page: PageRoute; productSlug?: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/product/')) {
    return { page: 'product', productSlug: decodeURIComponent(clean.slice('/product/'.length)) };
  }
  const entry = (Object.entries(ROUTE_PATHS) as [PageRoute, string][]).find(([, p]) => p === clean);
  return { page: entry ? entry[0] : 'home' };
}

function loadSavedOrders(): OrderRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('trendbox_orders_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem('trendbox_cart_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [products, setProducts] = useState<Product[]>(REAL_PRODUCTS);
  const initialRoute = useMemo(() => (typeof window !== 'undefined' ? parseRouteFromPath(window.location.pathname) : { page: 'home' as PageRoute }), []);
  const [page, setPage] = useState<PageRoute>(initialRoute.page);
  const [selectedProductId, setSelectedProductId] = useState<string>(REAL_PRODUCTS[0].id);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(REAL_PRODUCTS[0].variants[0].id);
  const [detailQty, setDetailQty] = useState<number>(1);
  const [cardVariantMap, setCardVariantMap] = useState<Record<string, string>>({});
  const [activeLookIdx, setActiveLookIdx] = useState<number>(0);
  const [lookAltAngle, setLookAltAngle] = useState<boolean>(false);
  const [heroSlideIdx, setHeroSlideIdx] = useState<number>(0);
  const [heroTilt, setHeroTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Catalog & Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc'>('featured');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);

  // Cart & Orders state (persisted in localStorage)
  const [cart, setCart] = useState<CartItem[]>(loadSavedCart);
  const [orders, setOrders] = useState<OrderRecord[]>(loadSavedOrders);
  const [cartDrawerOpen, setCartDrawerOpen] = useState<boolean>(false);
  const [latestOrder, setLatestOrder] = useState<OrderRecord | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  // Checkout state
  const [checkoutName, setCheckoutName] = useState<string>('');
  const [checkoutPhone, setCheckoutPhone] = useState<string>('');
  const [checkoutZone, setCheckoutZone] = useState<DeliveryZoneId>('inside_dhaka');
  const [checkoutDistrict, setCheckoutDistrict] = useState<string>('Dhaka');
  const [checkoutArea, setCheckoutArea] = useState<string>('');
  const [checkoutAddress, setCheckoutAddress] = useState<string>('');
  const [checkoutNote, setCheckoutNote] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string>('');

  // Tracking state
  const [trackOrderInput, setTrackOrderInput] = useState<string>('');
  const [trackPhoneInput, setTrackPhoneInput] = useState<string>('');
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);
  const [trackError, setTrackError] = useState<string>('');
  const [isTrackingLoading, setIsTrackingLoading] = useState<boolean>(false);

  // UI & Navigation state
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState<boolean>(false);
  const [contactSubmitting, setContactSubmitting] = useState<boolean>(false);
  const [contactError, setContactError] = useState<string>('');
  const [contactForm, setContactForm] = useState({ name: '', phone: '', topic: 'Order Support', message: '' });
  const [accountTab, setAccountTab] = useState<'orders' | 'profile' | 'addresses'>('orders');

  const [lang, setLang] = useState<Lang>('en');
  const t = TRANSLATIONS[lang];

  // Admin state
  const [adminUserEmail, setAdminUserEmail] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<'orders' | 'inventory' | 'business' | 'ai_inbox'>('orders');
  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [aiInstructions, setAiInstructions] = useState<string>(
    'Reply warmly in natural Bangla or Banglish matching the customer. Mention exact BDT price (৳650), automatic 10% combo discount on 2+ bags, and COD delivery (৳70 Inside Dhaka, ৳130 Outside Dhaka). Ask for Name, 11-digit phone number, and full address to confirm an order.'
  );
  const [savingAiSettings, setSavingAiSettings] = useState<boolean>(false);
  const [aiConversations, setAiConversations] = useState<any[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [convMessages, setConvMessages] = useState<any[]>([]);
  const [testChatMessages, setTestChatMessages] = useState<Array<{ sender: 'customer' | 'ai'; text: string; imageUrl?: string | null }>>([
    { sender: 'ai', text: 'Assalamu Alaikum! TREND BOX-e apnake shagotom. Kon bag-ta dekhte chachen? Sob bag ৳650, ar 2+ bag nile 10% combo discount!' },
  ]);
  const [testChatInput, setTestChatInput] = useState<string>('');
  const [testChatLoading, setTestChatLoading] = useState<boolean>(false);
  const [newProdName, setNewProdName] = useState<string>('');
  const [newProdPrice, setNewProdPrice] = useState<number>(650);
  const [newProdSku, setNewProdSku] = useState<string>('');
  const [newProdColor, setNewProdColor] = useState<string>('Black');
  const [newProdStock, setNewProdStock] = useState<number>(20);
  const [newProdImage, setNewProdImage] = useState<string>('/images/bag_pw_black.jpg');
  const [creatingProduct, setCreatingProduct] = useState<boolean>(false);
  const [zoneEdits, setZoneEdits] = useState<Record<string, { feeBdt: number; eta: string }>>({
    inside_dhaka: { feeBdt: 70, eta: '24–48 Hours' },
    dhaka_sub: { feeBdt: 100, eta: '24–72 Hours' },
    outside_dhaka: { feeBdt: 130, eta: '48–72 Hours' },
  });
  const [savingZoneId, setSavingZoneId] = useState<string | null>(null);
  const [bookingOrderId, setBookingOrderId] = useState<string | null>(null);
  const [steadfastBalance, setSteadfastBalance] = useState<string | null>(null);
  const [checkingBalance, setCheckingBalance] = useState<boolean>(false);
  const [adminOrderSearch, setAdminOrderSearch] = useState<string>('');
  const [adminStatusFilter, setAdminStatusFilter] = useState<string>('all');
  const [inventoryEdits, setInventoryEdits] = useState<Record<string, { stock: number; priceBdt: number }>>({});
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [adminEmailInput, setAdminEmailInput] = useState<string>('shoptrendbox.bd@gmail.com');
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [adminAuthError, setAdminAuthError] = useState<string>('');
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [liveAdminOrders, setLiveAdminOrders] = useState<any[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('trendbox_cart_v1', JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('trendbox_orders_v1', JSON.stringify(orders.slice(0, 10)));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    if (initialRoute.productSlug) {
      const matched = products.find((p) => p.slug === initialRoute.productSlug);
      if (matched) {
        setSelectedProductId(matched.id);
        setSelectedVariantId(matched.variants[0]?.id || '');
      }
    }
  }, [initialRoute.productSlug, products]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const parsed = parseRouteFromPath(window.location.pathname);
      setPage(parsed.page);
      if (parsed.productSlug) {
        const matched = products.find((p) => p.slug === parsed.productSlug);
        if (matched) {
          setSelectedProductId(matched.id);
          setSelectedVariantId(matched.variants[0]?.id || '');
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [products]);

  // Live Supabase product sync (preserving color-specific variant images & highlights)
  useEffect(() => {
    let active = true;
    async function loadFromSupabase() {
      if (!supabase) return;
      try {
        const { data, error } = await supabase
          .from('products')
          .select('*, product_variants(*)')
          .eq('is_active', true);
        if (!error && data && data.length > 0 && active) {
          const mapped: Product[] = data.map((p: any) => {
            const fallbackProduct = REAL_PRODUCTS.find((rp) => rp.slug === p.slug) || REAL_PRODUCTS[0];
            return {
              id: p.id,
              slug: p.slug,
              name: p.name,
              shortTagline: p.short_tagline,
              category: p.category as Exclude<Category, 'All'>,
              description: p.description,
              highlights: fallbackProduct.highlights,
              image: p.image_url,
              basePriceBdt: p.base_price_bdt,
              compareAtBdt: p.compare_at_bdt ?? undefined,
              featured: p.is_featured,
              badge: fallbackProduct.badge || 'Buy 2 Get 10% Off',
              variants: (p.product_variants || [])
                .filter((v: any) => v.is_active !== false)
                .map((v: any) => {
                  const fallbackVar = fallbackProduct.variants.find((fv) => fv.sku === v.sku);
                  return {
                    id: v.id,
                    label: v.label,
                    colorHex: v.color_hex ?? fallbackVar?.colorHex ?? undefined,
                    image: v.image_url || SKU_IMAGE_MAP[v.sku] || fallbackVar?.image || p.image_url,
                    priceBdt: v.price_bdt,
                    stock: v.stock,
                    sku: v.sku,
                  };
                }),
            };
          });
          if (mapped.length > 0 && mapped.every((m) => m.variants.length > 0)) {
            setProducts(mapped);
          }
        }
      } catch {
        // Keep REAL_PRODUCTS if Supabase tables aren't reachable
      }
    }
    loadFromSupabase();
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => {
        if (data?.session?.user?.email) {
          setAdminUserEmail(data.session.user.email);
        }
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const fetchLiveAdminOrders = async () => {
    if (!supabase) {
      setAdminAuthError('Supabase client not initialized.');
      return;
    }
    setAdminLoading(true);
    try {
      let { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*), courier_shipments(*)')
        .order('created_at', { ascending: false });
      if (error && /courier_shipments/i.test(error.message || '')) {
        const retry = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .order('created_at', { ascending: false });
        data = retry.data;
        error = retry.error;
      }
      if (error) {
        setAdminAuthError(error.message);
      } else if (data) {
        setLiveAdminOrders(data);
        setAdminAuthError('');
      }
    } catch (err: any) {
      setAdminAuthError(err?.message || 'Failed to load orders.');
    } finally {
      setAdminLoading(false);
    }
  };

  const fetchAiInboxData = async () => {
    if (!supabase) return;
    try {
      const [{ data: settingsRow }, { data: convRows }] = await Promise.all([
        supabase.from('ai_agent_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('chat_conversations').select('*').order('last_message_at', { ascending: false }).limit(30),
      ]);
      if (settingsRow) {
        setAiEnabled(Boolean(settingsRow.ai_enabled));
        if (settingsRow.tone_instructions) setAiInstructions(settingsRow.tone_instructions);
      }
      if (Array.isArray(convRows)) {
        setAiConversations(convRows);
        if (!selectedConvId && convRows[0]?.id) setSelectedConvId(convRows[0].id);
      }
    } catch {
      // Migration 006 may not be run yet; fail silently
    }
  };

  useEffect(() => {
    if (page === 'admin' && adminUserEmail) {
      fetchLiveAdminOrders();
      fetchAiInboxData();
    }
  }, [page, adminUserEmail]);

  useEffect(() => {
    if (!supabase || !selectedConvId || !adminUserEmail) return;
    supabase
      .from('chat_messages')
      .select('*')
      .eq('conversation_id', selectedConvId)
      .order('created_at', { ascending: true })
      .limit(50)
      .then(({ data }) => {
        if (Array.isArray(data)) setConvMessages(data);
      });
  }, [selectedConvId, adminUserEmail]);

  const handleSaveAiSettings = async () => {
    if (!supabase) return;
    setSavingAiSettings(true);
    try {
      const { error } = await supabase
        .from('ai_agent_settings')
        .upsert({
          id: 1,
          ai_enabled: aiEnabled,
          tone_instructions: aiInstructions.trim(),
          updated_at: new Date().toISOString(),
        });
      if (error) {
        showToast(error.message || 'Run migration 006 in Supabase SQL Editor first.');
      } else {
        showToast('AI Seller Agent settings saved!');
      }
    } finally {
      setSavingAiSettings(false);
    }
  };

  const handleToggleConvAiPause = async (convId: string, currentPaused: boolean) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('chat_conversations')
      .update({ ai_paused: !currentPaused })
      .eq('id', convId);
    if (!error) {
      setAiConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, ai_paused: !currentPaused } : c))
      );
      showToast(!currentPaused ? 'AI paused for this chat' : 'AI resumed for this chat');
    }
  };

  const handleSendTestChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = testChatInput.trim();
    if (!msg || testChatLoading || !supabase) return;
    const nextHistory = [...testChatMessages, { sender: 'customer' as const, text: msg }];
    setTestChatMessages(nextHistory);
    setTestChatInput('');
    setTestChatLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const res = await fetch('/api/ai-agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          message: msg,
          history: nextHistory.slice(-8),
          customInstructions: aiInstructions,
          persistOrder: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTestChatMessages((prev) => [
          ...prev,
          { sender: 'ai', text: `Error: ${data.error || 'Could not reach /api/ai-agent'}` },
        ]);
      } else {
        setTestChatMessages((prev) => [
          ...prev,
          { sender: 'ai', text: data.reply, imageUrl: data.imageUrl || null },
        ]);
      }
    } catch (err: any) {
      setTestChatMessages((prev) => [
        ...prev,
        { sender: 'ai', text: err?.message || 'Network error testing AI agent.' },
      ]);
    } finally {
      setTestChatLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) {
      setAdminAuthError('Supabase client not initialized.');
      return;
    }
    setAdminAuthError('');
    setAdminLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: adminEmailInput.trim(),
        password: adminPasswordInput,
      });
      if (error) {
        setAdminAuthError(error.message);
      } else if (data?.user) {
        setAdminUserEmail(data.user.email || adminEmailInput.trim());
        setAdminPasswordInput('');
        showToast('Admin signed in');
      } else {
        setAdminAuthError('No user session returned. Check email confirmation.');
      }
    } catch (err: any) {
      setAdminAuthError(err?.message || 'Sign in failed. Please try again.');
    } finally {
      setAdminLoading(false);
    }
  };

  const handleAdminStatusChange = async (orderId: string, nextStatus: string) => {
    if (!supabase) return;
    const { error } = await supabase
      .from('orders')
      .update({ order_status: nextStatus })
      .eq('id', orderId);
    if (error) {
      showToast('Failed: ' + error.message);
    } else {
      setLiveAdminOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, order_status: nextStatus } : o))
      );
      showToast('Order status updated');
    }
  };

  const handleAdminBookSteadfast = async (o: any) => {
    if (!supabase) return;
    setBookingOrderId(o.id);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        showToast('Please sign in again to book on Steadfast.');
        return;
      }

      const res = await fetch('/api/steadfast-book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orderNumber: o.order_number,
          customerName: o.customer_name,
          phone: o.phone,
          address: `${o.street_address}, ${o.district}`,
          totalBdt: o.total_bdt,
          note: o.delivery_note || '',
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) {
        showToast(result.error || 'Steadfast booking failed.');
        return;
      }

      // Persist shipment record & update order status to in_transit
      await supabase.from('courier_shipments').upsert(
        {
          order_id: o.id,
          provider: 'steadfast',
          consignment_id: result.consignment_id,
          tracking_code: result.tracking_code,
          status: result.status || 'in_review',
          raw_response: result,
        },
        { onConflict: 'order_id' }
      );
      await supabase.from('orders').update({ order_status: 'in_transit' }).eq('id', o.id);

      setLiveAdminOrders((prev) =>
        prev.map((row) =>
          row.id === o.id
            ? {
                ...row,
                order_status: 'in_transit',
                courier_shipments: [
                  {
                    provider: 'steadfast',
                    consignment_id: result.consignment_id,
                    tracking_code: result.tracking_code,
                    status: result.status || 'in_review',
                  },
                ],
              }
            : row
        )
      );
      showToast(`Steadfast booked! Tracking: ${result.tracking_code}`);
    } catch (err: any) {
      showToast(err?.message || 'Network error booking Steadfast.');
    } finally {
      setBookingOrderId(null);
    }
  };

  const handleCheckSteadfastBalance = async () => {
    if (!supabase) return;
    setCheckingBalance(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        showToast('Please sign in first.');
        return;
      }
      const res = await fetch('/api/steadfast-book', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'balance' }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) {
        setSteadfastBalance(result.error || 'Connection failed');
        showToast(result.error || 'Steadfast check failed.');
      } else {
        setSteadfastBalance(`Connected • Balance: ৳${result.current_balance}`);
        showToast(`Steadfast Connected! Balance: ৳${result.current_balance}`);
      }
    } catch (err: any) {
      setSteadfastBalance(err?.message || 'Network error');
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleAdminVariantSave = async (productId: string, variant: ProductVariant) => {
    if (!supabase) return;
    const edited = inventoryEdits[variant.id] || { stock: variant.stock, priceBdt: variant.priceBdt };
    const nextStock = Math.max(0, Math.round(Number(edited.stock) || 0));
    const nextPrice = Math.max(0, Math.round(Number(edited.priceBdt) || 0));

    setSavingVariantId(variant.id);
    const { error } = await supabase
      .from('product_variants')
      .update({ stock: nextStock, price_bdt: nextPrice })
      .eq('sku', variant.sku);
    setSavingVariantId(null);

    if (error) {
      showToast('Update failed: ' + error.message);
      return;
    }

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              variants: p.variants.map((v) =>
                v.id === variant.id ? { ...v, stock: nextStock, priceBdt: nextPrice } : v
              ),
            }
          : p
      )
    );
    showToast(`Updated ${variant.sku} (${nextStock} pcs • ৳${nextPrice})`);
  };

  const handlePrintOrderSlip = (o: any) => {
    if (typeof window === 'undefined') return;
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const itemsHtml = Array.isArray(o.order_items)
      ? o.order_items
          .map(
            (it: any) =>
              `<tr><td>${esc(it.product_name)} (${esc(it.variant_label)})</td><td style="text-align:center">${Number(it.quantity) || 1}</td><td style="text-align:right">৳${(Number(it.unit_price_bdt) || 0) * (Number(it.quantity) || 1)}</td></tr>`
          )
          .join('')
      : '';
    const html = `<!doctype html><html><head><title>Packing Slip ${esc(o.order_number)}</title>
      <style>
        body{font-family:system-ui,sans-serif;padding:16px;max-width:380px;margin:0 auto;color:#111}
        .box{border:2px solid #111;padding:14px;border-radius:8px}
        h1{margin:0;font-size:18px;letter-spacing:1px}
        .muted{color:#555;font-size:12px}
        table{width:100%;border-collapse:collapse;margin:10px 0;font-size:12px}
        th,td{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}
        .total{font-size:16px;font-weight:800;text-align:right;margin-top:8px}
        @media print{button{display:none}}
      </style></head><body>
      <div class="box">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h1>TREND BOX</h1>
          <span style="font-family:monospace;font-weight:700;font-size:13px">${esc(o.order_number)}</span>
        </div>
        <div class="muted">Uttara, Dhaka-1230 • +880 1616-396889</div>
        <hr style="border:none;border-top:1px dashed #999;margin:10px 0"/>
        <div style="font-size:13px;line-height:1.5">
          <strong>Customer:</strong> ${esc(o.customer_name)}<br/>
          <strong>Phone:</strong> ${esc(o.phone)}<br/>
          <strong>Address:</strong> ${esc(o.street_address)}, ${esc(o.district)}<br/>
          <strong>Zone:</strong> ${esc(o.shipping_zone_id)}
        </div>
        <table><thead><tr><th>Item</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th></tr></thead><tbody>${itemsHtml}</tbody></table>
        <div class="muted" style="text-align:right">Discount: -৳${Number(o.discount_bdt) || 0} • Shipping: ৳${Number(o.shipping_bdt) || 0}</div>
        <div class="total">COD TOTAL: ৳${Number(o.total_bdt) || 0}</div>
        <button onclick="window.print()" style="margin-top:12px;width:100%;padding:8px;background:#111;color:#fff;border:none;border-radius:6px;font-weight:700;cursor:pointer">Print Label</button>
      </div></body></html>`;
    const w = window.open('', '_blank', 'width=440,height=620');
    if (w) {
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.focus();
    } else {
      showToast('Please allow popups to print packing slip.');
    }
  };

  const handleExportOrdersCsv = (rows: any[]) => {
    const csv = buildOrdersCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trendbox-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} orders to CSV`);
  };

  const handleAdminCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !newProdName.trim() || !newProdSku.trim()) return;
    setCreatingProduct(true);
    const slug = newProdName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const { data: prodData, error: prodErr } = await supabase
      .from('products')
      .insert({
        slug: `${slug}-${Date.now().toString(36).slice(-4)}`,
        name: newProdName.trim(),
        category: 'Crossbody & Top-Handle',
        badge: 'New Arrival',
        short_desc: 'New collection item added from TREND BOX Admin.',
        description: 'Added via TREND BOX Admin Control Center.',
        highlights: ['Quality Tested', 'Cash on Delivery Available'],
        base_price_bdt: Math.max(0, Math.round(newProdPrice)),
        is_active: true,
      })
      .select()
      .single();

    if (prodErr || !prodData) {
      setCreatingProduct(false);
      showToast(prodErr?.message || 'Failed to create product.');
      return;
    }

    const { data: varData, error: varErr } = await supabase
      .from('product_variants')
      .insert({
        product_id: prodData.id,
        sku: newProdSku.trim().toUpperCase(),
        label: newProdColor.trim() || 'Standard',
        color_hex: '#18181b',
        price_bdt: Math.max(0, Math.round(newProdPrice)),
        stock: Math.max(0, Math.round(newProdStock)),
        image_url: newProdImage.trim() || '/images/bag_pw_black.jpg',
      })
      .select()
      .single();

    setCreatingProduct(false);
    if (varErr || !varData) {
      showToast(varErr?.message || 'Product created, but variant failed.');
      return;
    }

    const newProductObj: Product = {
      id: prodData.id,
      slug: prodData.slug,
      name: prodData.name,
      shortTagline: prodData.short_desc || 'New collection item added from TREND BOX Admin.',
      category: 'Crossbody & Top-Handle',
      badge: prodData.badge,
      description: prodData.description,
      highlights: prodData.highlights || ['Quality Tested', 'Cash on Delivery Available'],
      image: varData.image_url || '/images/bag_pw_black.jpg',
      basePriceBdt: varData.price_bdt,
      featured: true,
      variants: [
        {
          id: varData.id,
          sku: varData.sku,
          label: varData.label,
          colorHex: varData.color_hex,
          priceBdt: varData.price_bdt,
          stock: varData.stock,
          image: varData.image_url,
        },
      ],
    };
    setProducts((prev) => [newProductObj, ...prev]);
    setNewProdName('');
    setNewProdSku('');
    showToast(`Added ${prodData.name} (${varData.sku})`);
  };

  const handleAdminSaveZone = async (zoneId: string) => {
    if (!supabase) return;
    const edit = zoneEdits[zoneId];
    if (!edit) return;
    setSavingZoneId(zoneId);
    const { error } = await supabase
      .from('shipping_zones')
      .update({
        fee_bdt: Math.max(0, Math.round(edit.feeBdt)),
        eta_text: edit.eta.trim(),
      })
      .eq('id', zoneId);
    setSavingZoneId(null);
    if (error) {
      showToast(`Zone update failed: ${error.message}`);
      return;
    }
    showToast(`Updated shipping zone ${zoneId} (৳${edit.feeBdt})`);
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const navigate = (nextPage: PageRoute, customPath?: string) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      const targetPath = customPath || ROUTE_PATHS[nextPage] || '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page: nextPage }, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openProduct = (product: Product, preferredVariantId?: string) => {
    setSelectedProductId(product.id);
    const chosen =
      product.variants.find((v) => v.id === preferredVariantId) ||
      product.variants.find((v) => v.stock > 0) ||
      product.variants[0];
    setSelectedVariantId(chosen.id);
    setDetailQty(1);
    trackEvent('view_item', { item_id: chosen.sku, item_name: product.name, price: chosen.priceBdt });
    navigate('product', `/product/${encodeURIComponent(product.slug)}`);
  };

  const addToCart = (product: Product, variant: ProductVariant, qty: number, goToCheckout = false) => {
    if (variant.stock <= 0) {
      showToast('This color is currently out of stock.');
      return;
    }
    idempotencyKeyRef.current = generateIdempotencyKey();
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id && i.variantId === variant.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + qty, variant.stock);
        return prev.map((i) =>
          i.productId === product.id && i.variantId === variant.id ? { ...i, quantity: nextQty } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          variantId: variant.id,
          name: product.name,
          variantLabel: variant.label,
          sku: variant.sku,
          priceBdt: variant.priceBdt,
          image: variant.image || product.image,
          quantity: Math.min(qty, variant.stock),
          maxStock: variant.stock,
        },
      ];
    });
    trackEvent('add_to_cart', {
      item_id: variant.sku,
      item_name: product.name,
      variant: variant.label,
      quantity: qty,
      price: variant.priceBdt,
    });
    if (goToCheckout) {
      setCartDrawerOpen(false);
      navigate('checkout');
    } else {
      setCartDrawerOpen(true);
      showToast(`Added ${product.name} (${variant.label})`);
    }
  };

  const updateCartQty = (productId: string, variantId: string, delta: number) => {
    idempotencyKeyRef.current = generateIdempotencyKey();
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.variantId === variantId) {
            const next = item.quantity + delta;
            if (next <= 0) return null;
            return { ...item, quantity: Math.min(next, item.maxStock) };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (productId: string, variantId: string) => {
    idempotencyKeyRef.current = generateIdempotencyKey();
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
    showToast('Removed item from cart');
  };

  // Authoritative integer BDT pricing preview (server recalculates via RPC)
  const pricing = useMemo(
    () => calculateOrderPricing(cart, checkoutZone),
    [cart, checkoutZone]
  );
  const { itemCount: cartCount, subtotalBdt: cartSubtotal, hasComboDiscount, discountBdt: comboDiscountBdt, shippingBdt: shippingFee, totalBdt: orderTotal } = pricing;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      const matchesCat = activeCategory === 'All' || p.category === activeCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.shortTagline.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.variants.some((v) => v.label.toLowerCase().includes(q));
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      const matchesStock = !inStockOnly || totalStock > 0;
      return matchesCat && matchesQuery && matchesStock;
    });

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.basePriceBdt - b.basePriceBdt);
    else if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.basePriceBdt - a.basePriceBdt);
    else list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));

    return list;
  }, [products, searchQuery, activeCategory, sortBy, inStockOnly]);

  const currentProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const currentVariant = useMemo(
    () => currentProduct.variants.find((v) => v.id === selectedVariantId) || currentProduct.variants[0],
    [currentProduct, selectedVariantId]
  );

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingOrder) return;
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty. Add at least one bag before placing an order.');
      return;
    }
    if (checkoutName.trim().length < 2) {
      setCheckoutError('Please enter your full name.');
      return;
    }
    if (!validateBdPhone(checkoutPhone)) {
      setCheckoutError('Please enter a valid Bangladesh mobile number (e.g., 017XXXXXXXX).');
      return;
    }
    if (checkoutArea.trim().length < 2) {
      setCheckoutError('Please enter your Area / Thana (e.g., Uttara, Mirpur, Banani).');
      return;
    }
    if (checkoutAddress.trim().length < 6) {
      setCheckoutError('Please enter your House & Road details.');
      return;
    }

    setIsSubmittingOrder(true);
    const normalizedPhone = normalizeBdPhone(checkoutPhone);

    if (!supabase) {
      setIsSubmittingOrder(false);
      setCheckoutError('Order service is temporarily unavailable. Please message us on WhatsApp (+880 1616-396889).');
      return;
    }

    let rpcResult: any = null;
    try {
      const payloadWithIdempotency = {
        p_customer_name: checkoutName.trim(),
        p_phone: normalizedPhone,
        p_zone_id: checkoutZone,
        p_district: checkoutDistrict,
        p_street_address: `${checkoutAddress.trim()}, Area: ${checkoutArea.trim()}`,
        p_delivery_note: checkoutNote.trim() || null,
        p_items: cart.map((c) => ({
          sku: c.sku,
          quantity: c.quantity,
        })),
        p_idempotency_key: idempotencyKeyRef.current,
      };

      let { data, error } = await supabase.rpc('create_cod_order', payloadWithIdempotency);

      // Backward compatibility if DB has 7-param signature prior to migration 002
      if (error && /create_cod_order/i.test(error.message || '') && /(does not exist|could not find the function|schema cache)/i.test(error.message || '')) {
        const { p_idempotency_key: _ignored, ...legacyPayload } = payloadWithIdempotency;
        const retry = await supabase.rpc('create_cod_order', legacyPayload);
        data = retry.data;
        error = retry.error;
      }

      if (error || !data?.order_number) {
        setIsSubmittingOrder(false);
        setCheckoutError(
          error?.message || 'Could not confirm your order on the server. Please check stock and try again.'
        );
        return;
      }

      rpcResult = data;
    } catch (err: any) {
      setIsSubmittingOrder(false);
      setCheckoutError(err?.message || 'Network error while placing your order. Please try again.');
      return;
    }

    const newOrder: OrderRecord = {
      orderNumber: rpcResult.order_number,
      createdAt: new Date().toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' }),
      customerName: checkoutName.trim(),
      phone: normalizedPhone,
      zoneId: checkoutZone,
      zoneLabel: DELIVERY_ZONES[checkoutZone].label,
      district: checkoutDistrict,
      address: checkoutAddress.trim(),
      note: checkoutNote.trim() || undefined,
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending',
      orderStatus: 'Pending Confirmation',
      courierPartner: 'Pending Assignment',
      items: [...cart],
      subtotalBdt: Number(rpcResult.subtotal_bdt ?? cartSubtotal),
      discountBdt: Number(rpcResult.discount_bdt ?? comboDiscountBdt),
      shippingBdt: Number(rpcResult.shipping_bdt ?? shippingFee),
      totalBdt: Number(rpcResult.total_bdt ?? orderTotal),
      persistedToServer: true,
    };

    trackEvent('purchase', {
      transaction_id: newOrder.orderNumber,
      value: newOrder.totalBdt,
      currency: 'BDT',
      shipping: newOrder.shippingBdt,
      discount: newOrder.discountBdt,
    });

    // Non-blocking email alert
    try {
      const itemSummary = cart
        .map((c) => `${c.name} (${c.variantLabel}) x${c.quantity} = ৳${c.priceBdt * c.quantity}`)
        .join(' | ');
      fetch('https://formsubmit.co/ajax/shoptrendbox.bd@gmail.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: `New TREND BOX Order ${newOrder.orderNumber} (৳${newOrder.totalBdt})`,
          Order_ID: newOrder.orderNumber,
          Customer: newOrder.customerName,
          Phone: newOrder.phone,
          Address: `${newOrder.address}, ${newOrder.district} (${newOrder.zoneLabel})`,
          Items: itemSummary,
          Discount: newOrder.discountBdt > 0 ? `-৳${newOrder.discountBdt} (10% Combo)` : '৳0',
          Shipping: `৳${newOrder.shippingBdt}`,
          Total_COD: `৳${newOrder.totalBdt}`,
        }),
      }).catch(() => {});
    } catch {
      // Ignore email webhook errors
    }

    // Non-blocking server-side Telegram notification
    try {
      const tgItems = cart
        .map((c) => `• ${c.name} (${c.variantLabel}) x${c.quantity} = ৳${c.priceBdt * c.quantity}`)
        .join('\n');
      fetch('/api/order-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: newOrder.orderNumber,
          customerName: newOrder.customerName,
          phone: newOrder.phone,
          address: newOrder.address,
          district: newOrder.district,
          zoneLabel: newOrder.zoneLabel,
          itemsText: tgItems,
          discountBdt: newOrder.discountBdt,
          shippingBdt: newOrder.shippingBdt,
          totalBdt: newOrder.totalBdt,
        }),
      }).catch(() => {});
    } catch {
      // Ignore Telegram webhook errors
    }

    setProducts((prev) =>
      prev.map((p) => ({
        ...p,
        variants: p.variants.map((v) => {
          const ordered = cart.find((c) => c.sku === v.sku);
          return ordered ? { ...v, stock: Math.max(0, v.stock - ordered.quantity) } : v;
        }),
      }))
    );
    setOrders((prev) => [newOrder, ...prev]);
    setLatestOrder(newOrder);
    setTrackedOrder(newOrder);
    setTrackOrderInput(newOrder.orderNumber);
    setTrackPhoneInput(newOrder.phone);
    setCart([]);
    idempotencyKeyRef.current = generateIdempotencyKey();
    setIsSubmittingOrder(false);
    navigate('confirmation');
  };

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    const orderNum = trackOrderInput.trim();
    const phoneNum = trackPhoneInput.trim();

    if (!orderNum || !validateBdPhone(phoneNum)) {
      setTrackedOrder(null);
      setTrackError('Please enter a valid Order ID and Bangladesh mobile number (e.g., 017XXXXXXXX).');
      return;
    }

    // Check live Supabase RPC first so tracking works across sessions/devices
    if (supabase) {
      setIsTrackingLoading(true);
      try {
        const { data, error } = await supabase.rpc('track_order', {
          p_order_number: orderNum,
          p_phone: normalizeBdPhone(phoneNum),
        });
        if (!error && data && data.order_number) {
          const zId = (data.shipping_zone_id as DeliveryZoneId) || 'inside_dhaka';
          setTrackedOrder({
            orderNumber: data.order_number,
            createdAt: new Date(data.created_at).toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' }),
            customerName: 'Verified Customer',
            phone: normalizeBdPhone(phoneNum),
            zoneId: zId,
            zoneLabel: DELIVERY_ZONES[zId]?.label || zId,
            district: data.district || '',
            address: '',
            paymentMethod: 'cod',
            paymentStatus: 'cod_pending',
            orderStatus: mapDbStatusToLabel(data.order_status),
            courierPartner: 'Pending Assignment',
            items: Array.isArray(data.items)
              ? data.items.map((it: any, idx: number) => ({
                  productId: `tracked-${idx}`,
                  variantId: `tracked-var-${idx}`,
                  name: it.product_name,
                  variantLabel: it.variant_label,
                  sku: '',
                  priceBdt: it.unit_price_bdt,
                  image: HERO_IMAGE,
                  quantity: it.quantity,
                  maxStock: it.quantity,
                }))
              : [],
            subtotalBdt: data.subtotal_bdt,
            discountBdt: data.discount_bdt || 0,
            shippingBdt: data.shipping_bdt,
            totalBdt: data.total_bdt,
            persistedToServer: true,
          });
          setIsTrackingLoading(false);
          return;
        }
      } catch {
        // Fallback to local session list if track_order RPC isn't migrated yet
      } finally {
        setIsTrackingLoading(false);
      }
    }

    const cleanSuffix = normalizeBdPhone(phoneNum).slice(-8);
    const found = orders.find(
      (o) =>
        o.orderNumber.toLowerCase() === orderNum.toLowerCase() &&
        normalizeBdPhone(o.phone).endsWith(cleanSuffix)
    );
    if (!found) {
      setTrackedOrder(null);
      setTrackError('No matching order found. Double-check your Order ID and mobile number.');
      return;
    }
    setTrackedOrder(found);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError('');
    if (!validateBdPhone(contactForm.phone)) {
      setContactError('Please enter a valid Bangladesh mobile number (01XXXXXXXXX).');
      return;
    }
    setContactSubmitting(true);
    try {
      const res = await fetch('https://formsubmit.co/ajax/shoptrendbox.bd@gmail.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          _subject: `TREND BOX Support: ${contactForm.topic} (${contactForm.name})`,
          Name: contactForm.name.trim(),
          Phone: normalizeBdPhone(contactForm.phone),
          Topic: contactForm.topic,
          Message: contactForm.message.trim(),
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to send message');
      }
      setContactSubmitted(true);
      showToast('Message sent to TREND BOX support');
    } catch {
      setContactError('Could not send your message right now. Please message us directly on WhatsApp.');
    } finally {
      setContactSubmitting(false);
    }
  };

  // ==========================================================================
  // RENDER HELPERS
  // ==========================================================================
  const ProductCard = ({ product }: { product: Product }) => {
    const activeVarId = cardVariantMap[product.id] || product.variants[0]?.id || '';
    const activeVar = product.variants.find((v) => v.id === activeVarId) || product.variants[0];
    const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
    const discountPct = product.compareAtBdt
      ? Math.round(((product.compareAtBdt - activeVar.priceBdt) / product.compareAtBdt) * 100)
      : 0;

    return (
      <article className="group bg-white border border-stone-200 rounded-3xl overflow-hidden flex flex-col transition-all duration-300 hover:border-zinc-950 hover:shadow-xl">
        <div
          onClick={() => openProduct(product, activeVar.id)}
          className="relative aspect-[4/5] bg-stone-100 overflow-hidden cursor-pointer"
        >
          <img
            src={activeVar.image || product.image}
            alt={`${product.name} - ${activeVar.label}`}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
            {product.badge && (
              <span className="bg-zinc-950/90 backdrop-blur-sm text-white text-[10px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
                {product.badge}
              </span>
            )}
            {discountPct > 0 && (
              <span className="bg-orange-500 text-white text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-sm">
                Save {discountPct}%
              </span>
            )}
          </div>
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-white/90 backdrop-blur-md px-3 py-2 rounded-2xl border border-stone-200/80 shadow-sm">
            <span className="text-[11px] font-bold text-zinc-950">{activeVar.label}</span>
            <span className="text-[11px] font-semibold text-emerald-700">
              {activeVar.stock > 0 ? `${activeVar.stock} in stock` : 'Sold out'}
            </span>
          </div>
          {activeVar.stock === 0 && (
            <div className="absolute inset-0 bg-zinc-950/60 flex items-center justify-center">
              <span className="bg-white text-zinc-950 text-xs font-bold px-4 py-2 rounded-full uppercase tracking-wider">
                Out of Stock
              </span>
            </div>
          )}
        </div>

        <div className="p-5 flex flex-col flex-1">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-500 mb-1.5">
            <span className="font-bold text-orange-600">{product.category}</span>
            <span className="font-mono text-zinc-400">{activeVar.sku}</span>
          </div>

          <h3
            onClick={() => openProduct(product, activeVar.id)}
            className="font-bold text-zinc-950 text-base sm:text-lg leading-snug mb-1.5 cursor-pointer group-hover:text-orange-600 transition-colors"
          >
            {product.name}
          </h3>
          <p className="text-xs text-zinc-500 line-clamp-1 mb-3.5">{product.shortTagline}</p>

          {/* Interactive Color Swatches */}
          <div className="flex items-center gap-2 mb-4">
            {product.variants.map((v) => (
              <button
                key={v.id}
                type="button"
                title={v.label}
                onClick={() => setCardVariantMap((prev) => ({ ...prev, [product.id]: v.id }))}
                className={`w-6 h-6 rounded-full border-2 transition-all ${
                  activeVar.id === v.id ? 'border-orange-500 ring-2 ring-orange-500/30 scale-110' : 'border-stone-300 hover:scale-105'
                }`}
                style={{ backgroundColor: v.colorHex || '#18181b' }}
                aria-label={`Select ${v.label}`}
              />
            ))}
            <span className="text-[11px] font-medium text-zinc-500 ml-1">
              {product.variants.length} colors
            </span>
          </div>

          <div className="mt-auto pt-3 border-t border-stone-100">
            <div className="flex items-baseline gap-2 mb-3.5">
              <span className="text-2xl font-extrabold text-zinc-950 tracking-tight">{formatBDT(activeVar.priceBdt)}</span>
              {product.compareAtBdt && (
                <span className="text-xs text-zinc-400 line-through">{formatBDT(product.compareAtBdt)}</span>
              )}
              <span className="ml-auto text-[11px] font-semibold text-zinc-500">
                {totalStock} total pcs
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={activeVar.stock === 0}
                onClick={() => addToCart(product, activeVar, 1, false)}
                className="px-3.5 py-2.5 rounded-full border border-zinc-950 text-zinc-950 text-xs font-bold hover:bg-zinc-950 hover:text-white disabled:opacity-40 transition-colors"
              >
                {t.addToCart}
              </button>
              <button
                type="button"
                disabled={activeVar.stock === 0}
                onClick={() => addToCart(product, activeVar, 1, true)}
                className="px-3.5 py-2.5 rounded-full bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 disabled:opacity-40 transition-colors shadow-sm"
              >
                {t.buyNow}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  // ==========================================================================
  // PAGE VIEWS
  // ==========================================================================
  const renderHome = () => (
    <div className="space-y-14 pb-16">
      {/* 3D Motion Interactive Hero Showcase */}
      <section className="relative overflow-hidden transition-colors duration-700">
        {(() => {
          const heroSlides = [
            {
              sku: 'TB-BAG-PW-BRN',
              watermark: 'COFFEE',
              edition: 'Signature Edition',
              headline: 'Patchwork Coffee',
              sub: 'Structured two-tone crossbody with top handle & adjustable strap.',
              bgClass: 'bg-gradient-to-br from-[#2a1810] via-[#4a2614] to-[#120b07] text-white',
              watermarkColor: 'text-orange-300/15',
              accentBg: 'bg-orange-500 hover:bg-orange-600 text-white',
              pillClass: 'bg-white/10 border-white/20 text-orange-200',
              swatch: '#7c4a2d',
            },
            {
              sku: 'TB-BAG-PW-BLU',
              watermark: 'GLACIER',
              edition: 'Sky Blue Edit',
              headline: 'Glacier Sky',
              sub: 'Cool slate-blue felt & vegan leather finish for effortless daytime wear.',
              bgClass: 'bg-gradient-to-br from-[#e2edf7] via-[#cbdcf0] to-[#b4cce6] text-zinc-950',
              watermarkColor: 'text-sky-900/10',
              accentBg: 'bg-zinc-950 hover:bg-sky-700 text-white',
              pillClass: 'bg-zinc-950/10 border-zinc-950/15 text-sky-900',
              swatch: '#6b94b8',
            },
            {
              sku: 'TB-BAG-FB-KHK',
              watermark: 'KHAKI',
              edition: 'Fur Charm Edition',
              headline: 'Khaki Saddle',
              sub: 'Rounded mini saddle silhouette with magnetic flap & detachable fur ball.',
              bgClass: 'bg-gradient-to-br from-[#f6efe5] via-[#eadbc8] to-[#dcc5a9] text-zinc-950',
              watermarkColor: 'text-amber-950/10',
              accentBg: 'bg-zinc-950 hover:bg-orange-600 text-white',
              pillClass: 'bg-zinc-950/10 border-zinc-950/15 text-amber-950',
              swatch: '#c8a986',
            },
            {
              sku: 'TB-BAG-PW-BLK',
              watermark: 'ONYX',
              edition: 'Monochrome Pro',
              headline: 'Onyx Black',
              sub: 'Sleek all-black everyday essential built for office, campus & evenings.',
              bgClass: 'bg-gradient-to-br from-[#09090b] via-[#18181b] to-[#27272a] text-white',
              watermarkColor: 'text-white/10',
              accentBg: 'bg-orange-500 hover:bg-orange-600 text-white',
              pillClass: 'bg-white/10 border-white/20 text-zinc-200',
              swatch: '#18181b',
            },
            {
              sku: 'TB-BAG-PW-WHT',
              watermark: 'IVORY',
              edition: 'Pearl Minimal',
              headline: 'Pearl White',
              sub: 'Crisp cream-white two-tone texture that elevates any festive or casual fit.',
              bgClass: 'bg-gradient-to-br from-[#fafaf9] via-[#f5f0eb] to-[#e7dfd5] text-zinc-950',
              watermarkColor: 'text-stone-900/10',
              accentBg: 'bg-zinc-950 hover:bg-orange-500 text-white',
              pillClass: 'bg-zinc-950/10 border-zinc-950/15 text-zinc-800',
              swatch: '#f5f5f4',
            },
          ];

          const slide = heroSlides[heroSlideIdx] || heroSlides[0];
          let matchedProduct = products[0];
          let matchedVariant = products[0]?.variants[0];
          for (const p of products) {
            const found = p.variants.find((v) => v.sku === slide.sku);
            if (found) {
              matchedProduct = p;
              matchedVariant = found;
              break;
            }
          }

          const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 18;
            const ny = ((e.clientY - rect.top) / rect.height - 0.5) * -18;
            setHeroTilt({ x: ny, y: nx });
          };

          return (
            <div
              onMouseMove={handlePointerMove}
              onMouseLeave={() => setHeroTilt({ x: 0, y: 0 })}
              className={`relative min-h-[540px] lg:min-h-[600px] flex items-center transition-all duration-700 ${slide.bgClass}`}
            >
              {/* Giant 3D Watermark Typography */}
              <div
                aria-hidden="true"
                className={`pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden font-black tracking-tighter text-[22vw] sm:text-[18vw] lg:text-[15rem] leading-none transition-all duration-700 ${slide.watermarkColor}`}
                style={{
                  transform: `perspective(1200px) translate3d(${heroTilt.y * -0.9}px, ${heroTilt.x * 0.9}px, 0)`,
                }}
              >
                {slide.watermark}
              </div>

              <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 lg:py-14 grid lg:grid-cols-12 gap-8 items-center">
                {/* Left HUD: Title, Price & Instant Action */}
                <div className="lg:col-span-4 space-y-4 order-2 lg:order-1">
                  <div className={`inline-flex items-center gap-2 border text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full ${slide.pillClass}`}>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{slide.edition}</span>
                  </div>
                  <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.02]">
                    {slide.headline}
                  </h1>
                  <p className="text-xs sm:text-sm opacity-80 leading-relaxed max-w-sm">
                    {slide.sub}
                  </p>
                  <div className="flex items-baseline gap-3 pt-1">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight">
                      {formatBDT(matchedVariant?.priceBdt || 650)}
                    </span>
                    <span className="text-xs font-bold opacity-75">
                      {matchedVariant?.stock ? `${matchedVariant.stock} pcs in stock` : 'In Stock'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={!matchedProduct || !matchedVariant || matchedVariant.stock === 0}
                      onClick={() => matchedProduct && matchedVariant && addToCart(matchedProduct, matchedVariant, 1, false)}
                      className={`inline-flex items-center gap-2 font-bold px-6 py-3 rounded-full text-xs sm:text-sm transition-all shadow-lg ${slide.accentBg}`}
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>{t.addToCart}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => matchedProduct && matchedVariant && openProduct(matchedProduct, matchedVariant.id)}
                      className="inline-flex items-center gap-1.5 px-5 py-3 rounded-full text-xs sm:text-sm font-bold border border-current/25 hover:bg-current/10 transition-colors"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Center Stage: 3D Floating & Tilting Bag */}
                <div className="lg:col-span-5 flex flex-col items-center justify-center order-1 lg:order-2">
                  <div
                    key={slide.sku}
                    onClick={() => matchedProduct && matchedVariant && openProduct(matchedProduct, matchedVariant.id)}
                    className="tb-enter-3d cursor-pointer relative w-64 h-64 sm:w-80 sm:h-80 lg:w-96 lg:h-96 flex items-center justify-center"
                    style={{
                      transform: `perspective(1200px) rotateX(${heroTilt.x}deg) rotateY(${heroTilt.y}deg)`,
                      transition: 'transform 180ms ease-out',
                    }}
                  >
                    <div className="tb-float-3d w-full h-full rounded-[2.5rem] overflow-hidden shadow-[0_32px_64px_-16px_rgba(0,0,0,0.45)] border border-white/25">
                      <img
                        src={matchedVariant?.image || HERO_IMAGE}
                        alt={`${matchedProduct?.name} - ${matchedVariant?.label}`}
                        fetchPriority="high"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>

                {/* Right HUD: Specs & 10% Combo Badge */}
                <div className="lg:col-span-3 space-y-3 order-3 hidden lg:block">
                  <div className={`rounded-2xl border p-4 backdrop-blur-md space-y-2 ${slide.pillClass}`}>
                    <p className="text-[10px] font-bold uppercase tracking-widest opacity-75">Combo Offer</p>
                    <p className="text-sm font-extrabold">Buy Any 2+ Bags = 10% Off</p>
                    <p className="text-xs opacity-80">2 bags for ৳1,170 automatically in cart.</p>
                  </div>
                  <div className={`rounded-2xl border p-4 backdrop-blur-md space-y-1.5 text-xs ${slide.pillClass}`}>
                    <p className="text-[10px] font-bold uppercase tracking-widest opacity-75">Cash on Delivery</p>
                    <p className="font-semibold">Dhaka ৳70 • Sub-Area ৳100</p>
                    <p className="font-semibold">All 64 Districts ৳130</p>
                  </div>
                </div>
              </div>

              {/* Bottom Colorway Switcher Bar */}
              <div className="absolute bottom-4 inset-x-0 z-20 flex items-center justify-center gap-3 px-4">
                <button
                  type="button"
                  onClick={() => setHeroSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                  className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/45 text-white flex items-center justify-center backdrop-blur-md text-xs font-bold transition-colors"
                  aria-label="Previous bag"
                >
                  ‹
                </button>
                <div className="flex items-center gap-2 bg-black/25 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/15">
                  {heroSlides.map((sl, i) => (
                    <button
                      key={sl.sku}
                      type="button"
                      onClick={() => setHeroSlideIdx(i)}
                      aria-label={`Show ${sl.headline}`}
                      title={sl.headline}
                      className={`h-3.5 rounded-full transition-all duration-300 border border-white/60 ${
                        i === heroSlideIdx ? 'w-8 scale-105 ring-2 ring-white' : 'w-3.5 opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: sl.swatch }}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length)}
                  className="w-8 h-8 rounded-full bg-black/25 hover:bg-black/45 text-white flex items-center justify-center backdrop-blur-md text-xs font-bold transition-colors"
                  aria-label="Next bag"
                >
                  ›
                </button>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Interactive "Try the Look" 3D Style Studio */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        {(() => {
          const findBySku = (sku: string) => {
            for (const p of products) {
              const v = p.variants.find((vr) => vr.sku === sku);
              if (v) return { product: p, variant: v };
            }
            return { product: products[0], variant: products[0]?.variants[0] };
          };

          const looks = [
            {
              id: 'everyday-neutrals',
              tag: 'Look 01 • Everyday Neutrals',
              title: 'Warm Coffee & Cream',
              note: 'Pairs effortlessly with beige coats, kurtis, and casual office fits.',
              sku: 'TB-BAG-PW-BRN',
              pairSku: 'TB-BAG-FB-KHK',
              primaryImg: '/images/bag_pw_brown.jpg',
              altImg: '/images/bag_pw_brown_alt.jpg',
            },
            {
              id: 'weekend-pastel',
              tag: 'Look 02 • Weekend Denim',
              title: 'Sky Blue & Felt',
              note: 'Fresh two-tone contrast for denim, white tops, and daytime outings.',
              sku: 'TB-BAG-PW-BLU',
              pairSku: 'TB-BAG-FB-WHT',
              primaryImg: '/images/bag_pw_blue.jpg',
              altImg: '',
            },
            {
              id: 'chic-evening',
              tag: 'Look 03 • Chic Minimal',
              title: 'Khaki Saddle + Charm',
              note: 'Compact silhouette with detachable fur charm for dinners & cafes.',
              sku: 'TB-BAG-FB-KHK',
              pairSku: 'TB-BAG-PW-BRN',
              primaryImg: '/images/bag_fb_khaki.jpg',
              altImg: '/images/bag_fb_khaki_alt.jpg',
            },
            {
              id: 'monochrome-pro',
              tag: 'Look 04 • Monochrome Edit',
              title: 'Classic Black Structured',
              note: 'Sharp everyday essential that matches every formal or casual outfit.',
              sku: 'TB-BAG-PW-BLK',
              pairSku: 'TB-BAG-FB-BLK',
              primaryImg: '/images/bag_pw_black.jpg',
              altImg: '',
            },
          ];

          const currentLook = looks[activeLookIdx] || looks[0];
          const mainItem = findBySku(currentLook.sku);
          const pairItem = findBySku(currentLook.pairSku);
          const activeImg = lookAltAngle && currentLook.altImg ? currentLook.altImg : currentLook.primaryImg;
          const comboTotal = Math.round(((mainItem.variant?.priceBdt || 650) + (pairItem.variant?.priceBdt || 650)) * 0.9);

          return (
            <div className="bg-stone-50 border border-stone-200 rounded-[2rem] p-5 sm:p-8 lg:p-10 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-orange-600">
                    Interactive Style Studio
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 mt-0.5">
                    Try the Look<span className="text-orange-500">.</span>
                  </h2>
                </div>
                <p className="text-xs text-zinc-500 max-w-sm">
                  Tap any curated style card to inspect the bag, switch angles, or add the full 2-bag combo with 10% off.
                </p>
              </div>

              <div className="grid lg:grid-cols-12 gap-6 items-center">
                {/* Interactive Perspective Carousel Stage */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-4 gap-2.5 sm:gap-3 items-center py-2">
                    {looks.map((look, idx) => {
                      const isActive = idx === activeLookIdx;
                      return (
                        <button
                          key={look.id}
                          type="button"
                          onClick={() => {
                            setActiveLookIdx(idx);
                            setLookAltAngle(false);
                          }}
                          className={`group relative rounded-2xl overflow-hidden text-left transition-all duration-300 ${
                            isActive
                              ? 'aspect-[3/4] ring-2 ring-zinc-950 shadow-2xl scale-[1.04] z-10 bg-white'
                              : 'aspect-[3/4] opacity-70 scale-95 hover:opacity-95 hover:scale-100 border border-stone-200 bg-white'
                          }`}
                        >
                          <img
                            src={isActive ? activeImg : look.primaryImg}
                            alt={look.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-transparent to-transparent" />
                          <div className="absolute bottom-2 inset-x-2 text-white">
                            <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-orange-300 truncate">
                              0{idx + 1}
                            </p>
                            <p className="text-[10px] sm:text-xs font-bold leading-tight truncate">{look.title}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Active Focus Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 rounded-2xl px-4 py-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600">{currentLook.tag}</p>
                      <p className="text-xs text-zinc-600 mt-0.5">{currentLook.note}</p>
                    </div>
                    {currentLook.altImg && (
                      <button
                        type="button"
                        onClick={() => setLookAltAngle((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold transition-colors shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{lookAltAngle ? 'Front View' : 'Alternate Angle'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Right Panel: In This Look */}
                <div className="lg:col-span-5 bg-white border border-stone-200 rounded-3xl p-5 sm:p-6 shadow-md space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <h3 className="text-sm font-extrabold uppercase tracking-wider text-zinc-950">In This Look</h3>
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                      In Stock
                    </span>
                  </div>

                  {/* Primary Look Item */}
                  {mainItem.product && mainItem.variant && (
                    <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-stone-50 border border-stone-200">
                      <img
                        src={activeImg}
                        alt={mainItem.product.name}
                        onClick={() => openProduct(mainItem.product, mainItem.variant.id)}
                        className="w-16 h-16 rounded-xl object-cover cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p
                          onClick={() => openProduct(mainItem.product, mainItem.variant.id)}
                          className="text-xs font-bold text-zinc-950 truncate cursor-pointer hover:text-orange-600"
                        >
                          {mainItem.product.name}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {mainItem.variant.label} • {mainItem.variant.stock} pcs
                        </p>
                        <p className="text-sm font-extrabold text-zinc-950 mt-0.5">
                          {formatBDT(mainItem.variant.priceBdt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={mainItem.variant.stock === 0}
                        onClick={() => addToCart(mainItem.product, mainItem.variant, 1, false)}
                        className="px-3.5 py-2 rounded-full bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold transition-colors shrink-0 disabled:opacity-40"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  {/* Smart Combo Pair */}
                  {pairItem.product && pairItem.variant && mainItem.product && mainItem.variant && (
                    <div className="p-4 rounded-2xl bg-zinc-950 text-white space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-orange-400">
                          Complete 2-Bag Combo • 10% Off
                        </span>
                        <span className="text-xs font-extrabold text-orange-400">{formatBDT(comboTotal)}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <img
                          src={pairItem.variant.image || pairItem.product.image}
                          alt={pairItem.product.name}
                          className="w-11 h-11 rounded-lg object-cover shrink-0 border border-zinc-800"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold truncate">+ {pairItem.product.name}</p>
                          <p className="text-[11px] text-zinc-400">{pairItem.variant.label} • Save ৳130</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={mainItem.variant.stock === 0 || pairItem.variant.stock === 0}
                        onClick={() => {
                          addToCart(mainItem.product, mainItem.variant, 1, false);
                          addToCart(pairItem.product, pairItem.variant, 1, false);
                          showToast('Added 2-Bag Combo (10% Off Applied!)');
                        }}
                        className="w-full py-2.5 rounded-full bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors disabled:opacity-40"
                      >
                        Add Both Bags ({formatBDT(comboTotal)})
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Featured Collections */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        <div className="flex items-end justify-between mb-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-orange-600">Curated Edit</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 mt-0.5">Shop by Collection</h2>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-5">
          {[
            {
              title: 'Crossbody & Top-Handle',
              subtitle: 'Structured two-tone patchwork bags for daily wear & office',
              image: '/images/bag_pw_blue.jpg',
              count: '4 Colors • ৳650',
              cat: 'Crossbody & Top-Handle' as Category,
            },
            {
              title: 'Mini Saddle Bags',
              subtitle: 'Compact magnetic-flap saddle bags with detachable fur charm',
              image: '/images/bag_fb_khaki_alt.jpg',
              count: '4 Colors • ৳650',
              cat: 'Mini Saddle Bags' as Category,
            },
          ].map((col) => (
            <button
              key={col.title}
              type="button"
              onClick={() => {
                setActiveCategory(col.cat);
                navigate('shop');
              }}
              className="group relative rounded-3xl overflow-hidden bg-stone-100 border border-stone-200 text-left h-56 sm:h-64 flex items-end p-6 hover:border-zinc-950 transition-all"
            >
              <img
                src={col.image}
                alt={col.title}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/35 to-transparent" />
              <div className="relative z-10 text-white space-y-1">
                <span className="inline-block text-[10px] font-bold uppercase tracking-widest bg-orange-500 text-white px-2.5 py-0.5 rounded-full">
                  {col.count}
                </span>
                <h3 className="text-xl font-extrabold">{col.title}</h3>
                <p className="text-xs text-zinc-200 max-w-sm">{col.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Best-Selling & New Arrivals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-orange-600">{t.featuredEyebrow}</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 mt-0.5">{t.featuredTitle}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('All');
              navigate('shop');
            }}
            className="px-5 py-2.5 rounded-full bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
          >
            {t.viewShop}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* Trust & Service Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { icon: Tag, title: '2+ Bags = 10% Off', desc: 'Automatic combo discount in cart' },
            { icon: ShieldCheck, title: 'Cash on Delivery', desc: 'Pay cash when parcel arrives' },
            { icon: Truck, title: 'Fast BD Delivery', desc: '24–48h Dhaka, 48–72h Nationwide' },
            { icon: RefreshCw, title: '7-Day Replacement', desc: 'Easy exchange for defects' },
          ].map((item) => (
            <div
              key={item.title}
              className="bg-stone-50 border border-stone-200 rounded-2xl p-4 sm:p-5 flex items-start gap-3"
            >
              <div className="p-2.5 rounded-xl bg-zinc-950 text-orange-500 shrink-0">
                <item.icon className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-bold text-zinc-950">{item.title}</h2>
                <p className="text-[11px] sm:text-xs text-zinc-500 mt-0.5">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Combo Promotional Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-orange-950 text-white rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-zinc-800">
          <div className="space-y-2 max-w-xl">
            <span className="inline-block bg-orange-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
              {t.comboTag}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">{t.comboTitle}</h2>
            <p className="text-sm text-zinc-300">
              {t.comboDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="shrink-0 bg-white text-zinc-950 hover:bg-orange-500 hover:text-white font-bold px-6 py-3.5 rounded-xl text-sm transition-colors"
          >
            {t.pickTwo}
          </button>
        </div>
      </section>

      {/* Homepage FAQ Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">Support &amp; Clarity</span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950">Frequently Asked Questions</h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('faq')}
            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-950 text-xs font-bold transition-colors"
          >
            View All FAQs
          </button>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {FAQ_ITEMS.slice(0, 4).map((faq) => (
            <div key={faq.q} className="bg-zinc-50 border border-zinc-200 rounded-2xl p-5 space-y-1.5">
              <h3 className="font-bold text-sm text-zinc-950">{faq.q}</h3>
              <p className="text-xs text-zinc-600 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );

  const renderShop = () => (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Shop Ladies’ Bags</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {filteredProducts.length} styles available • ৳650 each • 10% off on 2+ bags
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search color or style..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort products"
            className="px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-orange-500"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <label className="inline-flex items-center gap-2 px-3 py-2 border border-zinc-300 rounded-xl text-xs font-semibold cursor-pointer select-none bg-white">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-orange-500"
            />
            In Stock Only
          </label>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Filter className="w-4 h-4 text-zinc-400 shrink-0 mr-1" />
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setActiveCategory(cat)}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              activeCategory === cat
                ? 'bg-orange-500 text-white'
                : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filteredProducts.length === 0 ? (
        <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-12 text-center space-y-3">
          <Search className="w-10 h-10 text-zinc-400 mx-auto" />
          <h2 className="text-lg font-bold text-zinc-950">No matching bags found</h2>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setActiveCategory('All');
              setInStockOnly(false);
            }}
            className="bg-zinc-950 text-white text-xs font-bold px-5 py-2.5 rounded-xl hover:bg-orange-500 transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );

  const renderProductDetails = () => {
    const discountPct = currentProduct.compareAtBdt
      ? Math.round(((currentProduct.compareAtBdt - currentVariant.priceBdt) / currentProduct.compareAtBdt) * 100)
      : 0;
    const related = products.filter((p) => p.id !== currentProduct.id);

    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        <nav className="flex items-center gap-2 text-xs text-zinc-500">
          <button type="button" onClick={() => navigate('home')} className="hover:text-zinc-950">
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5" />
          <button type="button" onClick={() => navigate('shop')} className="hover:text-zinc-950">
            Shop
          </button>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-zinc-950 font-semibold truncate">{currentProduct.name}</span>
        </nav>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Dynamic Variant Image + Color Thumbnails */}
          <div className="lg:col-span-6 space-y-3">
            <div className="bg-zinc-50 border border-zinc-200 rounded-3xl overflow-hidden">
              <img
                src={currentVariant.image || currentProduct.image}
                alt={`${currentProduct.name} - ${currentVariant.label}`}
                className="w-full h-auto object-cover"
              />
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {currentProduct.variants.map((variant) => (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => {
                    setSelectedVariantId(variant.id);
                    setDetailQty(1);
                  }}
                  className={`rounded-xl overflow-hidden border-2 bg-zinc-50 aspect-square transition-all ${
                    currentVariant.id === variant.id
                      ? 'border-orange-500 ring-2 ring-orange-500/20'
                      : 'border-zinc-200 opacity-80 hover:opacity-100'
                  }`}
                  title={variant.label}
                >
                  <img
                    src={variant.image || currentProduct.image}
                    alt={variant.label}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Product Info */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-orange-500/10 text-orange-600 text-xs font-bold px-3 py-1 rounded-full">
                {currentProduct.category}
              </span>
              <span className="text-xs text-zinc-500 font-mono">SKU: {currentVariant.sku}</span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">{currentProduct.name}</h1>
              <p className="text-sm text-zinc-500 mt-1">{currentProduct.shortTagline}</p>
            </div>

            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-extrabold text-zinc-950">{formatBDT(currentVariant.priceBdt)}</span>
              {currentProduct.compareAtBdt && (
                <span className="text-base text-zinc-400 line-through">
                  {formatBDT(currentProduct.compareAtBdt)}
                </span>
              )}
              {discountPct > 0 && (
                <span className="bg-orange-500 text-white text-xs font-bold px-2.5 py-0.5 rounded-full">
                  Save {discountPct}%
                </span>
              )}
            </div>

            <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-xs text-orange-800 font-semibold flex items-center gap-2">
              <Tag className="w-4 h-4 text-orange-600 shrink-0" />
              Buy 2 or more bags together &amp; get 10% instant discount (৳585/bag instead of ৳650)!
            </div>

            <p className="text-sm text-zinc-700 leading-relaxed">{currentProduct.description}</p>

            {/* Variant Selector */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-zinc-900 uppercase tracking-wider">{t.selectColor}</span>
                <span className={`font-semibold ${currentVariant.stock > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {currentVariant.stock > 0 ? `${currentVariant.stock} pcs available` : 'Out of Stock'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {currentProduct.variants.map((variant) => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(variant.id);
                      setDetailQty(1);
                    }}
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-all ${
                      currentVariant.id === variant.id
                        ? 'border-orange-500 bg-orange-50 text-zinc-950 ring-2 ring-orange-500/20'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {variant.colorHex && (
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-zinc-300"
                        style={{ backgroundColor: variant.colorHex }}
                      />
                    )}
                    <span>{variant.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity + Actions */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <div className="inline-flex items-center justify-between border border-zinc-300 rounded-xl px-2 py-1.5 sm:w-32">
                <button
                  type="button"
                  onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  className="p-1.5 text-zinc-700 hover:text-zinc-950"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-sm font-bold text-zinc-950">{detailQty}</span>
                <button
                  type="button"
                  onClick={() => setDetailQty((q) => Math.min(Math.max(1, currentVariant.stock), q + 1))}
                  className="p-1.5 text-zinc-700 hover:text-zinc-950"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={currentVariant.stock === 0}
                onClick={() => addToCart(currentProduct, currentVariant, detailQty, false)}
                className="flex-1 py-3.5 px-5 rounded-xl border-2 border-zinc-950 text-zinc-950 font-bold text-sm hover:bg-zinc-100 disabled:opacity-40 transition-colors"
              >
                {t.addToCart}
              </button>
              <button
                type="button"
                disabled={currentVariant.stock === 0}
                onClick={() => addToCart(currentProduct, currentVariant, detailQty, true)}
                className="flex-1 py-3.5 px-5 rounded-xl bg-orange-500 text-white font-bold text-sm hover:bg-orange-600 disabled:opacity-40 transition-colors shadow-lg shadow-orange-500/20"
              >
                {t.buyNowCod}
              </button>
            </div>

            {/* Highlights & BD Delivery */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-900">{t.productDetails}</h2>
              <ul className="space-y-1.5">
                {currentProduct.highlights.map((h) => (
                  <li key={h} className="text-xs sm:text-sm text-zinc-700 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-orange-500 shrink-0" />
                    {h}
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-zinc-200 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-700">Everyday Carry Fit</p>
                <p className="text-xs text-zinc-600">
                  Comfortable daily space for a smartphone, compact wallet, keys, sunglasses, and lip balm/power bank with an adjustable strap.
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-zinc-600">
                <div className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-zinc-900 shrink-0" /> Dhaka City: ৳70
                </div>
                <div className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-zinc-900 shrink-0" /> Sub-Area: ৳100
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-zinc-900 shrink-0" /> Outside Dhaka: ৳130
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="pt-6 border-t border-zinc-200">
            <h2 className="text-xl font-extrabold text-zinc-950 mb-5">Pair It With Another Style for 10% Off</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 max-w-3xl">
              {related.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </section>
        )}
      </div>
    );
  };

  const renderCart = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">{t.shoppingCart} ({cartCount})</h1>
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="text-xs sm:text-sm font-bold text-orange-600 hover:underline"
        >
          {t.continueShopping}
        </button>
      </div>

      {cartCount === 1 && (
        <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-semibold text-orange-900">
            Add <strong>1 more bag</strong> to unlock your automatic <strong>10% Combo Discount</strong>!
          </p>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="bg-orange-500 text-white text-xs font-bold px-4 py-2 rounded-xl self-start sm:self-center"
          >
            Add 2nd Bag
          </button>
        </div>
      )}
      {hasComboDiscount && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs sm:text-sm font-semibold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          10% Combo Discount applied! You are saving {formatBDT(comboDiscountBdt)} on this order.
        </div>
      )}

      {cart.length === 0 ? (
        <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-3xl p-12 text-center space-y-4">
          <ShoppingBag className="w-12 h-12 text-zinc-400 mx-auto" />
          <h2 className="text-xl font-bold text-zinc-950">Your cart is empty</h2>
          <p className="text-sm text-zinc-500 max-w-sm mx-auto">
            Pick any 2 bags for 10% off and pay Cash on Delivery anywhere in Bangladesh.
          </p>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="bg-orange-500 hover:bg-orange-600 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors"
          >
            Browse Bags
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            {cart.map((item) => (
              <div
                key={`${item.productId}-${item.variantId}`}
                className="bg-white border border-zinc-200 rounded-2xl p-4 flex items-center gap-4"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="w-20 h-20 rounded-xl object-cover bg-zinc-50 border border-zinc-100 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-sm sm:text-base text-zinc-950 truncate">{item.name}</h3>
                  <p className="text-xs text-zinc-500">{item.variantLabel}</p>
                  <p className="text-sm font-extrabold text-zinc-950 mt-1">{formatBDT(item.priceBdt)}</p>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                  <div className="inline-flex items-center border border-zinc-300 rounded-xl px-1.5 py-1">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, item.variantId, -1)}
                      className="p-1 text-zinc-600 hover:text-zinc-950"
                      aria-label="Decrease"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2.5 text-xs font-bold">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, item.variantId, 1)}
                      className="p-1 text-zinc-600 hover:text-zinc-950"
                      aria-label="Increase"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.productId, item.variantId)}
                    className="p-2 text-zinc-400 hover:text-red-600 transition-colors"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 bg-zinc-50 border border-zinc-200 rounded-2xl p-5 space-y-4">
            <h2 className="font-extrabold text-base text-zinc-950">{t.orderSummary}</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal ({cartCount} items)</span>
                <span className="font-semibold text-zinc-950">{formatBDT(cartSubtotal)}</span>
              </div>
              {hasComboDiscount && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>10% Combo Discount (2+ Bags)</span>
                  <span>-{formatBDT(comboDiscountBdt)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Delivery ({DELIVERY_ZONES[checkoutZone].label})</span>
                <span className="font-semibold text-zinc-950">{formatBDT(shippingFee)}</span>
              </div>
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-extrabold text-zinc-950">
                <span>Total</span>
                <span>{formatBDT(orderTotal)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                trackEvent('begin_checkout', { value: orderTotal, currency: 'BDT', items_count: cartCount });
                navigate('checkout');
              }}
              className="w-full py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm transition-colors shadow-lg shadow-orange-500/20"
            >
              {t.proceedCheckout}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderCheckout = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-orange-600">One-Page Express</span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">{t.fastCheckout}</h1>
      </div>

      {cart.length === 0 ? (
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-zinc-600">Your cart is currently empty.</p>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="bg-zinc-950 text-white text-xs font-bold px-5 py-2.5 rounded-xl"
          >
            Add Bags First
          </button>
        </div>
      ) : (
        <form onSubmit={handleCheckoutSubmit} className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="font-extrabold text-lg text-zinc-950">{t.deliveryDetails}</h2>

            {checkoutError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm rounded-xl p-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {checkoutError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  required
                  value={checkoutName}
                  onChange={(e) => setCheckoutName(e.target.value)}
                  placeholder="e.g., Nusrat Jahan"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">Mobile Number (BD) *</label>
                <input
                  type="tel"
                  required
                  value={checkoutPhone}
                  onChange={(e) => setCheckoutPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-zinc-700">Delivery Zone *</label>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(Object.keys(DELIVERY_ZONES) as DeliveryZoneId[]).map((zId) => {
                  const zone = DELIVERY_ZONES[zId];
                  return (
                    <button
                      key={zId}
                      type="button"
                      onClick={() => setCheckoutZone(zId)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        checkoutZone === zId
                          ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-500/20'
                          : 'border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      <p className="text-xs font-bold text-zinc-950">{zone.label}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">{zone.eta}</p>
                      <p className="text-xs font-extrabold text-orange-600 mt-1">{formatBDT(zone.feeBdt)}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">District *</label>
                <select
                  value={checkoutDistrict}
                  onChange={(e) => {
                    const nextDist = e.target.value;
                    setCheckoutDistrict(nextDist);
                    if (nextDist === 'Dhaka') {
                      setCheckoutZone('inside_dhaka');
                    } else if (checkoutZone === 'inside_dhaka') {
                      setCheckoutZone('outside_dhaka');
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-orange-500"
                >
                  {BD_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">Area / Thana *</label>
                <input
                  type="text"
                  required
                  value={checkoutArea}
                  onChange={(e) => setCheckoutArea(e.target.value)}
                  placeholder="e.g., Uttara / Mirpur"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">Delivery Note (Optional)</label>
                <input
                  type="text"
                  value={checkoutNote}
                  onChange={(e) => setCheckoutNote(e.target.value)}
                  placeholder="e.g., Call before arriving"
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1.5">Full Street Address *</label>
              <textarea
                required
                rows={2}
                value={checkoutAddress}
                onChange={(e) => setCheckoutAddress(e.target.value)}
                placeholder="House, Road, Block/Sector, Thana/Area..."
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
              />
            </div>

            <div className="pt-2 border-t border-zinc-200 space-y-3">
              <h2 className="font-extrabold text-lg text-zinc-950">{t.paymentMethod}</h2>
              <div className="p-3.5 rounded-xl border-2 border-orange-500 bg-orange-50/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Truck className="w-5 h-5 text-orange-600" />
                  <div>
                    <p className="text-sm font-bold text-zinc-950">{t.codTitle}</p>
                    <p className="text-xs text-zinc-600">{t.codDesc}</p>
                  </div>
                </div>
                <span className="text-xs font-bold text-orange-600 bg-white px-2.5 py-1 rounded-full border border-orange-200">
                  Selected
                </span>
              </div>

              <div className="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50 flex items-center justify-between opacity-75">
                <div className="flex items-center gap-3">
                  <CreditCard className="w-5 h-5 text-zinc-500" />
                  <div>
                    <p className="text-sm font-bold text-zinc-800">bKash / SSLCommerz</p>
                    <p className="text-xs text-zinc-500">Online payment gateway integration planned</p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-zinc-600 bg-zinc-200 px-2.5 py-1 rounded-full">
                  Coming Soon
                </span>
              </div>
            </div>
          </div>

          {/* Summary */}
          <div className="lg:col-span-5 bg-zinc-950 text-white rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-extrabold text-lg">Order Summary</h2>
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {cart.map((item) => (
                <div key={`${item.productId}-${item.variantId}`} className="flex items-center gap-3 text-xs">
                  <img src={item.image} alt={item.name} className="w-12 h-12 rounded-lg object-cover bg-white" />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate">{item.name}</p>
                    <p className="text-zinc-400">
                      {item.variantLabel} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-bold">{formatBDT(item.priceBdt * item.quantity)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-zinc-800 pt-3 space-y-2 text-sm">
              <div className="flex justify-between text-zinc-300">
                <span>Subtotal</span>
                <span>{formatBDT(cartSubtotal)}</span>
              </div>
              {hasComboDiscount && (
                <div className="flex justify-between text-emerald-400 font-semibold">
                  <span>10% Combo Discount</span>
                  <span>-{formatBDT(comboDiscountBdt)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-300">
                <span>Shipping ({DELIVERY_ZONES[checkoutZone].label})</span>
                <span>{formatBDT(shippingFee)}</span>
              </div>
              <div className="flex justify-between text-lg font-extrabold text-orange-400 pt-2 border-t border-zinc-800">
                <span>Total Payable (COD)</span>
                <span>{formatBDT(orderTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmittingOrder}
              className="w-full py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-sm transition-colors"
            >
              {isSubmittingOrder ? 'Confirming Order...' : `Confirm Order (${formatBDT(orderTotal)})`}
            </button>
          </div>
        </form>
      )}
    </div>
  );

  const renderConfirmation = () => {
    const order = latestOrder || orders[0];
    if (!order) return null;

    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
        <div className="bg-white border border-zinc-200 rounded-3xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-orange-500/15 text-orange-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">
            Thank You, {order.customerName}!
          </h1>
          <p className="text-sm text-zinc-600 max-w-md mx-auto">
            Your order <span className="font-mono font-bold text-zinc-950">{order.orderNumber}</span> has been saved. Our team will call <span className="font-semibold">{order.phone}</span> to confirm before dispatch.
          </p>

          <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 text-left text-xs sm:text-sm space-y-2 mt-4">
            <div className="flex justify-between">
              <span className="text-zinc-500">Order ID</span>
              <span className="font-mono font-bold text-zinc-950">{order.orderNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Phone</span>
              <span className="font-semibold text-zinc-950">{order.phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Address</span>
              <span className="font-semibold text-zinc-950 text-right max-w-xs">
                {order.address}, {order.district}
              </span>
            </div>
            {order.discountBdt > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>10% Combo Discount</span>
                <span>-{formatBDT(order.discountBdt)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-zinc-200 font-extrabold text-zinc-950">
              <span>Total Cash on Delivery</span>
              <span className="text-orange-600">{formatBDT(order.totalBdt)}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <a
              href={`https://wa.me/8801616396889?text=${encodeURIComponent(
                `Hello TREND BOX! My Order ID: ${order.orderNumber}\nName: ${order.customerName}\nPhone: ${order.phone}\nAddress: ${order.address}, ${order.district}\nItems: ${order.items
                  .map((i) => `${i.name} (${i.variantLabel}) x${i.quantity}`)
                  .join(', ')}\nTotal COD: ৳${order.totalBdt}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors"
            >
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>Send Order on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={() => navigate('tracking')}
              className="px-6 py-3 rounded-xl bg-zinc-950 text-white text-sm font-bold hover:bg-orange-500 transition-colors"
            >
              Track This Order
            </button>
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="px-6 py-3 rounded-xl border border-zinc-300 text-zinc-900 text-sm font-bold hover:bg-zinc-50 transition-colors"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderTracking = () => {
    const steps = ['Pending Confirmation', 'Confirmed', 'Packed', 'In Transit', 'Delivered'];
    const currentStepIdx = trackedOrder ? Math.max(0, steps.indexOf(trackedOrder.orderStatus)) : 0;

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">{t.trackTitle}</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {t.trackSubtitle}
          </p>
        </div>

        <form onSubmit={handleTrackSubmit} className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={trackOrderInput}
            onChange={(e) => setTrackOrderInput(e.target.value)}
            placeholder="Order ID (e.g. TB-202612-...)"
            className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
          />
          <input
            type="tel"
            value={trackPhoneInput}
            onChange={(e) => setTrackPhoneInput(e.target.value)}
            placeholder="Phone (01XXXXXXXXX)"
            className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
          />
          <button
            type="submit"
            disabled={isTrackingLoading}
            className="bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-sm rounded-xl py-2.5 transition-colors"
          >
            {isTrackingLoading ? 'Checking...' : 'Check Status'}
          </button>
        </form>

        {orders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-500 font-semibold">Recent on this device:</span>
            {orders.slice(0, 4).map((ro) => (
              <button
                key={ro.orderNumber}
                type="button"
                onClick={() => {
                  setTrackOrderInput(ro.orderNumber);
                  setTrackPhoneInput(ro.phone);
                  setTrackedOrder(ro);
                  setTrackError('');
                }}
                className="px-3 py-1 rounded-full bg-zinc-100 hover:bg-orange-500 hover:text-white font-mono font-bold text-zinc-800 transition-colors"
              >
                {ro.orderNumber}
              </button>
            ))}
          </div>
        )}

        {trackError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4">{trackError}</div>
        )}

        {trackedOrder ? (
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
              <div>
                <p className="text-xs text-zinc-500">Order Reference</p>
                <h2 className="text-lg font-extrabold font-mono text-zinc-950">{trackedOrder.orderNumber}</h2>
                <p className="text-xs text-zinc-500 mt-0.5">{trackedOrder.createdAt} • {trackedOrder.district}</p>
              </div>
              <span className="bg-orange-500/10 text-orange-600 text-xs font-bold px-3 py-1.5 rounded-full">
                {trackedOrder.orderStatus}
              </span>
            </div>

            {trackedOrder.orderStatus === 'Cancelled' ? (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs sm:text-sm text-red-700 font-semibold">
                This order has been cancelled. Contact WhatsApp (+880 1616-396889) for assistance.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {steps.map((step, idx) => {
                  const active = idx <= currentStepIdx;
                  return (
                    <div
                      key={step}
                      className={`p-3 rounded-xl border text-xs ${
                        active ? 'border-orange-500 bg-orange-50 text-zinc-950 font-bold' : 'border-zinc-200 text-zinc-400'
                      }`}
                    >
                      <p className="text-[10px] uppercase mb-1">Step {idx + 1}</p>
                      {step}
                    </div>
                  );
                })}
              </div>
            )}

            {trackedOrder.items.length > 0 && (
              <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-2 text-xs sm:text-sm">
                {trackedOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{it.name} ({it.variantLabel}) × {it.quantity}</span>
                    <span className="font-bold">{formatBDT(it.priceBdt * it.quantity)}</span>
                  </div>
                ))}
                <div className="border-t border-zinc-200 pt-2 flex justify-between font-extrabold text-zinc-950">
                  <span>Total Payable (COD)</span>
                  <span className="text-orange-600">{formatBDT(trackedOrder.totalBdt)}</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-8 text-center text-sm text-zinc-500">
            Enter your Order ID and phone number above to check your order status.
          </div>
        )}
      </div>
    );
  };

  const renderAccount = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Customer Account</h1>
          <p className="text-xs sm:text-sm text-zinc-500">View your recent orders from this browser session</p>
        </div>
        <div className="flex gap-2">
          {(['orders', 'profile', 'addresses'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setAccountTab(tab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold capitalize ${
                accountTab === tab ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {accountTab === 'orders' && (
        orders.length === 0 ? (
          <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-8 text-center text-sm text-zinc-500">
            You haven’t placed any orders in this session yet. Use Track Order to look up past orders by ID and phone.
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((o) => (
              <div
                key={o.orderNumber}
                className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-mono font-bold text-sm text-zinc-950">{o.orderNumber}</p>
                  <p className="text-xs text-zinc-500">
                    {o.createdAt} • {o.items.length} item(s) • {o.zoneLabel}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-sm text-zinc-950">{formatBDT(o.totalBdt)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackedOrder(o);
                      setTrackOrderInput(o.orderNumber);
                      setTrackPhoneInput(o.phone);
                      navigate('tracking');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-orange-500 hover:text-white text-xs font-bold transition-colors"
                  >
                    Track
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {accountTab === 'profile' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 max-w-lg">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center">
              TB
            </div>
            <div>
              <h2 className="font-bold text-zinc-950">Guest Checkout Enabled</h2>
              <p className="text-xs text-zinc-500">No account required to place Cash on Delivery orders</p>
            </div>
          </div>
          <div className="text-xs bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-zinc-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-orange-500 shrink-0" />
            Order records are protected by Supabase Row Level Security (RLS).
          </div>
        </div>
      )}

      {accountTab === 'addresses' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 max-w-lg space-y-2">
          <h2 className="font-bold text-sm text-zinc-950">Delivery Coverage</h2>
          <p className="text-xs text-zinc-500">
            We deliver nationwide across all 64 districts of Bangladesh from Uttara, Dhaka-1230.
          </p>
        </div>
      )}
    </div>
  );

  const renderAbout = () => (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">About TREND BOX</h1>
      <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 text-sm text-zinc-700 leading-relaxed">
        <p>
          <strong>TREND BOX</strong> is a Bangladesh-based online boutique operating from Uttara, Dhaka-1230, focused on curated imported ladies’ crossbody and mini saddle bags at honest prices.
        </p>
        <p>
          We believe online shopping in Bangladesh should be straightforward and risk-free: transparent BDT pricing (৳650 per bag), automatic 10% savings when you buy 2 or more bags together, and 100% Cash on Delivery across all 64 districts.
        </p>
        <p>
          Every parcel is checked before dispatch and backed by our 7-day replacement guarantee for manufacturing defects.
        </p>
      </div>
    </div>
  );

  const renderFaq = () => (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center gap-2">
        <HelpCircle className="w-6 h-6 text-orange-500" />
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Frequently Asked Questions</h1>
      </div>
      <div className="space-y-3">
        {FAQ_ITEMS.map((item) => (
          <div key={item.q} className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-1.5">
            <h2 className="font-bold text-sm sm:text-base text-zinc-950">{item.q}</h2>
            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );

  const renderContact = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid md:grid-cols-12 gap-8">
      <div className="md:col-span-5 space-y-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Contact TREND BOX</h1>
        <p className="text-sm text-zinc-600">
          Questions about bag colors, combo discounts, or delivery in Bangladesh? Reach our support desk.
        </p>
        <div className="space-y-3 pt-2 text-sm">
          <a
            href="tel:+8801616396889"
            className="flex items-center gap-3 p-3 bg-zinc-50 hover:bg-zinc-100 rounded-xl border border-zinc-200 transition"
          >
            <Phone className="w-4 h-4 text-orange-500 shrink-0" />
            <span>+880 1616-396889 (Call / WhatsApp)</span>
          </a>
          <a
            href="mailto:shoptrendbox.bd@gmail.com"
            className="flex items-center gap-3 p-3 bg-zinc-50 hover:bg-zinc-100 rounded-xl border border-zinc-200 transition"
          >
            <Mail className="w-4 h-4 text-orange-500 shrink-0" />
            <span>shoptrendbox.bd@gmail.com</span>
          </a>
          <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
            <MapPin className="w-4 h-4 text-orange-500 shrink-0" />
            <span>Uttara, Dhaka-1230, Bangladesh</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <a
              href="https://wa.me/8801616396889"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
            >
              <WhatsAppIcon className="w-4 h-4 shrink-0" />
              <span>WhatsApp Chat</span>
            </a>
            <a
              href="https://www.facebook.com/share/1dXpzfiCiw/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
            >
              <FacebookIcon className="w-4 h-4 shrink-0" />
              <span>Facebook Page</span>
            </a>
          </div>
        </div>
      </div>

      <div className="md:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6">
        {contactSubmitted ? (
          <div className="text-center py-8 space-y-3">
            <CheckCircle2 className="w-10 h-10 text-orange-500 mx-auto" />
            <h2 className="font-bold text-lg text-zinc-950">Message Sent</h2>
            <p className="text-sm text-zinc-500">Thank you for contacting TREND BOX. We will reply shortly.</p>
            <button
              type="button"
              onClick={() => {
                setContactSubmitted(false);
                setContactForm({ name: '', phone: '', topic: 'Order Support', message: '' });
              }}
              className="text-xs font-bold text-orange-600 underline"
            >
              Send another inquiry
            </button>
          </div>
        ) : (
          <form onSubmit={handleContactSubmit} className="space-y-4">
            {contactError && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl p-3">
                {contactError}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                placeholder="Your Name"
                className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl"
              />
              <input
                type="tel"
                required
                value={contactForm.phone}
                onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                placeholder="Phone (01XXXXXXXXX)"
                className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl"
              />
            </div>
            <select
              value={contactForm.topic}
              onChange={(e) => setContactForm({ ...contactForm, topic: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl bg-white"
            >
              <option>Order Support</option>
              <option>Warranty &amp; Return</option>
              <option>Wholesale / Bulk Inquiry</option>
            </select>
            <textarea
              required
              rows={4}
              value={contactForm.message}
              onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
              placeholder="How can we help?"
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl"
            />
            <button
              type="submit"
              disabled={contactSubmitting}
              className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-orange-500 disabled:opacity-50 text-white font-bold text-sm transition-colors"
            >
              {contactSubmitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </div>
    </div>
  );

  const renderPolicy = (type: 'privacy' | 'terms' | 'returns') => (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">
        {type === 'privacy'
          ? 'Privacy Policy'
          : type === 'returns'
          ? 'Return & Replacement Policy'
          : 'Terms & Conditions'}
      </h1>
      <p className="text-xs text-zinc-500">Effective Date: December 2026 • TREND BOX Bangladesh</p>

      {type === 'privacy' && (
        <div className="space-y-4 text-sm text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-2xl p-6">
          <p>
            <strong>1. Information We Collect:</strong> When you place an order on TREND BOX, we collect your name, Bangladesh mobile number, delivery address, and order details solely to fulfill and deliver your purchase.
          </p>
          <p>
            <strong>2. Courier Sharing:</strong> Your delivery contact details are shared strictly with authorized Bangladesh courier partners to complete Cash on Delivery shipments.
          </p>
          <p>
            <strong>3. Data Security:</strong> Customer records are stored securely in Supabase PostgreSQL with Row Level Security (RLS).
          </p>
        </div>
      )}

      {type === 'terms' && (
        <div className="space-y-4 text-sm text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-2xl p-6">
          <p>
            <strong>1. Pricing &amp; Combo Discount:</strong> All prices are in BDT (৳). Buying 2 or more bags in a single order automatically applies a 10% combo discount on the product subtotal.
          </p>
          <p>
            <strong>2. Cash on Delivery:</strong> Orders may require a brief phone confirmation before dispatch. Inside Dhaka City delivery takes 24–48 hours (৳70); Dhaka Sub-Area takes 24–72 hours (৳100); Outside Dhaka takes 48–72 hours (৳130).
          </p>
          <p>
            <strong>3. 7-Day Replacement Policy:</strong> Manufacturing defects or wrong items reported within 7 days of delivery qualify for free replacement.
          </p>
        </div>
      )}

      {type === 'returns' && (
        <div className="space-y-4 text-sm text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-2xl p-6">
          <p>
            <strong>1. Eligibility:</strong> If you receive a defective, damaged, or wrong-color bag, you may request a free replacement within 7 days of delivery.
          </p>
          <p>
            <strong>2. How to Request:</strong> Send your Order ID and a clear photo or unboxing clip to our WhatsApp support (+880 1616-396889) or email shoptrendbox.bd@gmail.com.
          </p>
          <p>
            <strong>3. Condition:</strong> Returned items must be unused with original tags and fur-ball charm (if included).
          </p>
        </div>
      )}
    </div>
  );

  const renderAdmin = () => (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="bg-zinc-950 text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
            TREND BOX Admin
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold">Operations &amp; Live Orders</h1>
          <p className="text-xs text-zinc-400 mt-1">
            {adminUserEmail
              ? `Signed in as ${adminUserEmail}`
              : 'Sign in with your Supabase Admin account to view and manage live customer orders.'}
          </p>
        </div>
        {adminUserEmail && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={fetchLiveAdminOrders}
              className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-xs font-bold text-white"
            >
              {adminLoading ? 'Refreshing...' : 'Refresh Orders'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await supabase?.auth.signOut();
                setAdminUserEmail(null);
                setLiveAdminOrders([]);
              }}
              className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200"
            >
              Sign Out
            </button>
          </div>
        )}
      </div>

      {(() => {
        const stats = computeAdminStats(liveAdminOrders);
        const lowStockCount = products.reduce(
          (acc, p) => acc + p.variants.filter((v) => v.stock <= 5).length,
          0
        );
        const kpis = adminUserEmail
          ? [
              { label: 'Live Orders', value: stats.totalOrders.toString() },
              { label: 'Total Sales (COD)', value: formatBDT(stats.totalRevenueBdt) },
              { label: 'Pending / Active', value: stats.pendingOrders.toString() },
              { label: 'Delivered / Cancelled', value: `${stats.deliveredOrders} / ${stats.cancelledOrders}` },
              { label: 'Low Stock SKUs (≤5)', value: `${lowStockCount} SKUs` },
            ]
          : [
              { label: 'Session Orders', value: orders.length.toString() },
              { label: 'Active SKUs', value: products.reduce((s, p) => s + p.variants.length, 0).toString() },
              { label: 'Total Stock', value: `${products.reduce((s, p) => s + p.variants.reduce((x, v) => x + v.stock, 0), 0)} pcs` },
              { label: 'Low Stock SKUs (≤5)', value: `${lowStockCount} SKUs` },
              { label: 'Combo Rule', value: '2+ Bags = 10% Off' },
            ];
        return (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {kpis.map((kpi) => (
              <div key={kpi.label} className="bg-white border border-zinc-200 rounded-2xl p-4">
                <p className="text-xs text-zinc-500">{kpi.label}</p>
                <p className="text-lg sm:text-xl font-extrabold text-zinc-950 mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>
        );
      })()}

      {!adminUserEmail ? (
        <form onSubmit={handleAdminLogin} className="bg-white border border-zinc-200 rounded-2xl p-6 max-w-md space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-orange-500" />
            <h2 className="font-bold text-base text-zinc-950">Admin Sign In (Supabase Auth)</h2>
          </div>
          {adminAuthError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5">
              {adminAuthError}
            </p>
          )}
          <input
            type="email"
            required
            value={adminEmailInput}
            onChange={(e) => setAdminEmailInput(e.target.value)}
            placeholder="Admin Email"
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl"
          />
          <input
            type="password"
            required
            value={adminPasswordInput}
            onChange={(e) => setAdminPasswordInput(e.target.value)}
            placeholder="Password"
            className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl"
          />
          <button
            type="submit"
            disabled={adminLoading}
            className="w-full py-2.5 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white text-sm font-bold transition-colors"
          >
            {adminLoading ? 'Signing in...' : 'Sign In to View Live Orders'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAdminTab('orders')}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                adminTab === 'orders' ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              Live Orders ({liveAdminOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('inventory')}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                adminTab === 'inventory' ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              Inventory &amp; Stock
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('business')}
              className={`px-4 py-2 rounded-xl text-xs font-bold ${
                adminTab === 'business' ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              Business &amp; Shipping
            </button>
            <button
              type="button"
              onClick={() => setAdminTab('ai_inbox')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                adminTab === 'ai_inbox' ? 'bg-orange-500 text-white' : 'bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Agent &amp; Inbox
            </button>
          </div>

          {adminTab === 'orders' ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-bold text-base text-zinc-950">Customer Orders ({liveAdminOrders.length})</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={adminOrderSearch}
                    onChange={(e) => setAdminOrderSearch(e.target.value)}
                    placeholder="Search Order ID, phone, name..."
                    className="px-3 py-1.5 text-xs border border-zinc-300 rounded-xl"
                  />
                  <select
                    value={adminStatusFilter}
                    onChange={(e) => setAdminStatusFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-zinc-300 rounded-xl bg-white font-semibold"
                  >
                    <option value="all">All Statuses</option>
                    <option value="pending_confirmation">Pending Confirmation</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="packed">Packed</option>
                    <option value="in_transit">In Transit</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleExportOrdersCsv(liveAdminOrders)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              {adminAuthError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
                  {adminAuthError} — Make sure your user UUID is added to public.admin_users in Supabase.
                </p>
              )}

              {(() => {
                const q = adminOrderSearch.trim().toLowerCase();
                const visibleOrders = liveAdminOrders.filter((o) => {
                  const matchesStatus = adminStatusFilter === 'all' || o.order_status === adminStatusFilter;
                  const matchesQuery =
                    !q ||
                    String(o.order_number || '').toLowerCase().includes(q) ||
                    String(o.customer_name || '').toLowerCase().includes(q) ||
                    String(o.phone || '').toLowerCase().includes(q);
                  return matchesStatus && matchesQuery;
                });

                if (visibleOrders.length === 0) {
                  return <p className="text-sm text-zinc-500">No matching orders found.</p>;
                }

                return (
                  <div className="space-y-3">
                    {visibleOrders.map((o) => {
                      const waPhone = String(o.phone || '').replace(/\D/g, '').replace(/^0/, '880');
                      return (
                        <div key={o.id} className="border border-zinc-200 rounded-xl p-4 space-y-2 text-xs sm:text-sm">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-zinc-950">{o.order_number}</span>
                              <span className="text-zinc-500">• {o.customer_name} ({o.phone})</span>
                              {waPhone && (
                                <a
                                  href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                                    `Hello ${o.customer_name}, update from TREND BOX: your order ${o.order_number} (৳${o.total_bdt} COD) is now "${mapDbStatusToLabel(o.order_status)}". Thank you for shopping with us!`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold hover:bg-emerald-100"
                                >
                                  <WhatsAppIcon className="w-3 h-3" />
                                  WhatsApp
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => handlePrintOrderSlip(o)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-800 border border-zinc-300 text-[11px] font-bold hover:bg-zinc-950 hover:text-white transition-colors"
                              >
                                <Printer className="w-3 h-3" />
                                Print Slip
                              </button>
                              {(() => {
                                const ship = Array.isArray(o.courier_shipments)
                                  ? o.courier_shipments[0]
                                  : o.courier_shipments;
                                if (ship?.tracking_code) {
                                  return (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                                      <Truck className="w-3 h-3" />
                                      Steadfast: {ship.tracking_code}
                                    </span>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    disabled={bookingOrderId === o.id || o.order_status === 'cancelled'}
                                    onClick={() => handleAdminBookSteadfast(o)}
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-500 text-white text-[11px] font-bold hover:bg-orange-600 disabled:opacity-40 transition-colors"
                                  >
                                    <Truck className="w-3 h-3" />
                                    {bookingOrderId === o.id ? 'Booking...' : 'Send to Steadfast'}
                                  </button>
                                );
                              })()}
                            </div>
                            <select
                              value={o.order_status}
                              onChange={(e) => handleAdminStatusChange(o.id, e.target.value)}
                              className="px-2.5 py-1 rounded-lg border border-zinc-300 text-xs font-bold bg-zinc-50"
                            >
                              <option value="pending_confirmation">Pending Confirmation</option>
                              <option value="confirmed">Confirmed</option>
                              <option value="packed">Packed</option>
                              <option value="in_transit">In Transit</option>
                              <option value="delivered">Delivered</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </div>
                          <p className="text-xs text-zinc-600">
                            {o.street_address}, {o.district} ({o.shipping_zone_id})
                          </p>
                          {Array.isArray(o.order_items) && o.order_items.length > 0 && (
                            <div className="text-xs text-zinc-700 bg-zinc-50 rounded-lg p-2 space-y-1">
                              {o.order_items.map((it: any) => (
                                <div key={it.id} className="flex justify-between">
                                  <span>{it.product_name} ({it.variant_label}) × {it.quantity}</span>
                                  <span className="font-semibold">৳{it.unit_price_bdt * it.quantity}</span>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="flex justify-between font-bold text-zinc-950 pt-1">
                            <span>Discount: -৳{o.discount_bdt || 0} • Shipping: ৳{o.shipping_bdt}</span>
                            <span className="text-orange-600">Total COD: ৳{o.total_bdt}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : adminTab === 'inventory' ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5">
              <form onSubmit={handleAdminCreateProduct} className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3">
                <h3 className="font-bold text-sm text-zinc-950 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-orange-500" />
                  Add New Product &amp; Initial SKU
                </h3>
                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={newProdName}
                    onChange={(e) => setNewProdName(e.target.value)}
                    placeholder="Product Name (e.g., Quilted Tote Bag)"
                    className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    required
                    value={newProdSku}
                    onChange={(e) => setNewProdSku(e.target.value)}
                    placeholder="SKU (e.g., TB-QT-BLK)"
                    className="px-3 py-2 border border-zinc-300 rounded-lg bg-white font-mono"
                  />
                  <input
                    type="text"
                    value={newProdColor}
                    onChange={(e) => setNewProdColor(e.target.value)}
                    placeholder="Color / Variant Label"
                    className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newProdPrice}
                    onChange={(e) => setNewProdPrice(Number(e.target.value))}
                    placeholder="Price (BDT)"
                    className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newProdStock}
                    onChange={(e) => setNewProdStock(Number(e.target.value))}
                    placeholder="Initial Stock"
                    className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
                  />
                  <button
                    type="submit"
                    disabled={creatingProduct}
                    className="py-2 px-4 rounded-lg bg-zinc-950 hover:bg-orange-500 text-white font-bold disabled:opacity-50"
                  >
                    {creatingProduct ? 'Adding...' : 'Add Product'}
                  </button>
                </div>
              </form>
              <h2 className="font-bold text-base text-zinc-950">Manage Bag Stock &amp; Pricing</h2>
              <div className="space-y-3">
                {products.map((p) => (
                  <div key={p.id} className="border border-zinc-200 rounded-xl p-4 space-y-3">
                    <h3 className="font-bold text-sm text-zinc-950">{p.name}</h3>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {p.variants.map((v) => {
                        const editVal = inventoryEdits[v.id] || { stock: v.stock, priceBdt: v.priceBdt };
                        return (
                          <div key={v.id} className="bg-zinc-50 border border-zinc-200 rounded-xl p-3 flex flex-col gap-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-zinc-900">{v.label}</span>
                              <span className="font-mono text-zinc-500">{v.sku}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 items-end">
                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">Price (৳)</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={editVal.priceBdt}
                                  onChange={(e) =>
                                    setInventoryEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...editVal, priceBdt: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-full px-2 py-1.5 border border-zinc-300 rounded-lg bg-white font-bold"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-zinc-500 mb-1">Stock (pcs)</label>
                                <input
                                  type="number"
                                  min={0}
                                  value={editVal.stock}
                                  onChange={(e) =>
                                    setInventoryEdits((prev) => ({
                                      ...prev,
                                      [v.id]: { ...editVal, stock: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-full px-2 py-1.5 border border-zinc-300 rounded-lg bg-white font-bold"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={savingVariantId === v.id}
                                onClick={() => handleAdminVariantSave(p.id, v)}
                                className="py-1.5 px-3 rounded-lg bg-zinc-950 hover:bg-orange-500 text-white font-bold disabled:opacity-50"
                              >
                                {savingVariantId === v.id ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : adminTab === 'business' ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-5">
              <div>
                <h2 className="font-bold text-base text-zinc-950">Delivery Charges &amp; Shipping Zones</h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Updates live delivery fees in Supabase (requires migration 003 RLS policy).
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                {(['inside_dhaka', 'dhaka_sub', 'outside_dhaka'] as const).map((zid) => {
                  const edit = zoneEdits[zid];
                  return (
                    <div key={zid} className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 space-y-3 text-xs">
                      <p className="font-bold text-zinc-950 uppercase tracking-wider">{zid.replace('_', ' ')}</p>
                      <div>
                        <label className="block text-[11px] text-zinc-500 mb-1">Fee (BDT)</label>
                        <input
                          type="number"
                          min={0}
                          value={edit.feeBdt}
                          onChange={(e) =>
                            setZoneEdits((prev) => ({
                              ...prev,
                              [zid]: { ...prev[zid], feeBdt: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-500 mb-1">Estimated ETA</label>
                        <input
                          type="text"
                          value={edit.eta}
                          onChange={(e) =>
                            setZoneEdits((prev) => ({
                              ...prev,
                              [zid]: { ...prev[zid], eta: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={savingZoneId === zid}
                        onClick={() => handleAdminSaveZone(zid)}
                        className="w-full py-2 rounded-lg bg-zinc-950 hover:bg-orange-500 text-white font-bold disabled:opacity-50"
                      >
                        {savingZoneId === zid ? 'Saving...' : 'Save Zone'}
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="border-t border-zinc-200 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-zinc-950">Steadfast Courier Integration</h3>
                    <p className="text-xs text-zinc-600 mt-0.5">
                      Set <code className="font-mono bg-zinc-100 px-1 rounded">STEADFAST_API_KEY</code> and <code className="font-mono bg-zinc-100 px-1 rounded">STEADFAST_SECRET_KEY</code> in Vercel Environment Variables to enable 1-click parcel booking from Live Orders.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={checkingBalance}
                    onClick={handleCheckSteadfastBalance}
                    className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                  >
                    {checkingBalance ? 'Checking...' : 'Test Steadfast & Balance'}
                  </button>
                </div>
                {steadfastBalance && (
                  <p className="text-xs font-bold text-zinc-800 bg-zinc-100 border border-zinc-200 rounded-xl px-3.5 py-2">
                    {steadfastBalance}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Top Row: AI Controls + Meta Webhook Setup */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-bold text-base text-zinc-950">AI Seller Agent Controls</h2>
                      <p className="text-xs text-zinc-500">Auto-replies in Bangla/Banglish &amp; captures COD orders.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiEnabled((v) => !v)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                        aiEnabled ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-700'
                      }`}
                    >
                      {aiEnabled ? 'AI is ON' : 'AI is OFF'}
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                      Custom Instructions (Bangla / English)
                    </label>
                    <textarea
                      rows={4}
                      value={aiInstructions}
                      onChange={(e) => setAiInstructions(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-zinc-300 text-xs text-zinc-800"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingAiSettings}
                    onClick={handleSaveAiSettings}
                    className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                  >
                    {savingAiSettings ? 'Saving...' : 'Save AI Settings'}
                  </button>
                </div>

                <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
                  <h2 className="font-bold text-base text-zinc-950">Meta Messenger &amp; WhatsApp Webhook</h2>
                  <p className="text-xs text-zinc-600">
                    Connect your Facebook Page &amp; WhatsApp Cloud API in Meta Developers using this Callback URL:
                  </p>
                  <div className="flex items-center gap-2 bg-zinc-100 border border-zinc-200 rounded-xl px-3 py-2">
                    <code className="text-[11px] font-mono text-zinc-900 truncate flex-1">
                      https://trend-box-green.vercel.app/api/meta-webhook
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText('https://trend-box-green.vercel.app/api/meta-webhook');
                        showToast('Webhook URL copied!');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-zinc-950 text-white text-[11px] font-bold shrink-0"
                    >
                      Copy
                    </button>
                  </div>
                  <div className="text-[11px] text-zinc-600 space-y-1 bg-zinc-50 border border-zinc-200 rounded-xl p-3">
                    <p className="font-bold text-zinc-800">Vercel Environment Variables Needed:</p>
                    <p>• <code className="font-mono">GEMINI_API_KEY</code> (AI brain)</p>
                    <p>• <code className="font-mono">META_VERIFY_TOKEN</code> (e.g. <code className="font-mono">trendbox_meta_verify_2026</code>)</p>
                    <p>• <code className="font-mono">META_PAGE_ACCESS_TOKEN</code> (Facebook Messenger)</p>
                    <p>• <code className="font-mono">WHATSAPP_CLOUD_TOKEN</code> &amp; <code className="font-mono">WHATSAPP_PHONE_NUMBER_ID</code></p>
                    <p>• <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> (Auto-save chat &amp; orders)</p>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Unified Inbox + Live AI Phone Simulator */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-base text-zinc-950">Omnichannel Inbox ({aiConversations.length})</h2>
                    <button
                      type="button"
                      onClick={fetchAiInboxData}
                      className="text-xs font-bold text-orange-600 hover:underline"
                    >
                      Refresh
                    </button>
                  </div>
                  {aiConversations.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-8 text-center">
                      No Messenger or WhatsApp messages yet. Once Meta Webhook is connected, customer chats will appear here.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                      <div className="sm:col-span-2 space-y-1.5 max-h-80 overflow-y-auto pr-1">
                        {aiConversations.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedConvId(c.id)}
                            className={`w-full text-left p-2.5 rounded-xl border text-xs transition-colors ${
                              selectedConvId === c.id
                                ? 'bg-zinc-950 text-white border-zinc-950'
                                : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:bg-zinc-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold truncate">{c.customer_name || c.external_user_id}</span>
                              <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400">
                                {c.channel}
                              </span>
                            </div>
                            <p className="text-[11px] opacity-75 truncate mt-0.5">{c.last_message}</p>
                          </button>
                        ))}
                      </div>
                      <div className="sm:col-span-3 border border-zinc-200 rounded-xl p-3 flex flex-col justify-between h-80 bg-zinc-50">
                        {(() => {
                          const activeConv = aiConversations.find((c) => c.id === selectedConvId);
                          if (!activeConv) return <p className="text-xs text-zinc-500 m-auto">Select a conversation</p>;
                          return (
                            <>
                              <div className="flex items-center justify-between border-b border-zinc-200 pb-2 mb-2">
                                <span className="text-xs font-bold text-zinc-900">
                                  {activeConv.customer_name || activeConv.external_user_id}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleConvAiPause(activeConv.id, activeConv.ai_paused)}
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                    activeConv.ai_paused ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {activeConv.ai_paused ? 'AI Paused' : 'AI Active'}
                                </button>
                              </div>
                              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                                {convMessages.map((m) => (
                                  <div
                                    key={m.id}
                                    className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                                      m.sender === 'customer'
                                        ? 'bg-white border border-zinc-200 text-zinc-900 mr-auto'
                                        : 'bg-zinc-950 text-white ml-auto'
                                    }`}
                                  >
                                    <p>{m.message_text}</p>
                                    {m.image_url && (
                                      <img src={m.image_url} alt="Product" className="mt-1.5 w-24 h-24 object-cover rounded-lg" />
                                    )}
                                  </div>
                                ))}
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Phone Preview Test Chat */}
                <div className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-base text-zinc-950">Test AI Agent (Live Preview)</h2>
                      <p className="text-xs text-zinc-500">Test how your AI replies before connecting Messenger.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setTestChatMessages([
                          { sender: 'ai', text: 'Assalamu Alaikum! TREND BOX-e apnake shagotom. Kon bag-ta dekhte chachen?' },
                        ])
                      }
                      className="text-xs font-bold text-zinc-500 hover:text-zinc-900"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="border border-zinc-200 rounded-2xl bg-zinc-50 p-3 h-72 overflow-y-auto space-y-2.5">
                    {testChatMessages.map((m, i) => (
                      <div
                        key={i}
                        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                          m.sender === 'customer'
                            ? 'bg-orange-500 text-white ml-auto'
                            : 'bg-white border border-zinc-200 text-zinc-900 mr-auto'
                        }`}
                      >
                        <p className="whitespace-pre-line">{m.text}</p>
                        {m.imageUrl && (
                          <img src={m.imageUrl} alt="Matched bag" className="mt-2 w-24 h-24 object-cover rounded-xl border border-zinc-200" />
                        )}
                      </div>
                    ))}
                    {testChatLoading && (
                      <p className="text-[11px] text-zinc-400 italic">AI is typing...</p>
                    )}
                  </div>
                  <form onSubmit={handleSendTestChat} className="flex gap-2">
                    <input
                      type="text"
                      value={testChatInput}
                      onChange={(e) => setTestChatInput(e.target.value)}
                      placeholder="Type like a customer: 'Brown bag ta koto?'..."
                      className="flex-1 px-3 py-2 rounded-xl border border-zinc-300 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={testChatLoading}
                      className="px-4 py-2 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                    >
                      Send
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );

  // ==========================================================================
  // LAYOUT SHELL
  // ==========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-950 font-sans">
      {/* Announcement Bar */}
      <div className="bg-zinc-950 text-white text-[11px] sm:text-xs py-2 px-4 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <p className="truncate">{t.announcement}</p>
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
            className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-zinc-800 hover:bg-orange-500 text-zinc-100 font-semibold transition-colors"
            title="Switch Language"
          >
            <Globe className="w-3.5 h-3.5 text-orange-400" />
            <span>{lang === 'en' ? 'EN | বাংলা' : 'বাংলা | EN'}</span>
          </button>
        </div>
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 -ml-2 text-zinc-700 hover:text-zinc-950"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2 text-left"
            >
              <span className="w-8 h-8 rounded-lg bg-zinc-950 text-orange-500 font-black text-sm flex items-center justify-center border border-orange-500/40">
                TB
              </span>
              <span className="text-lg font-black tracking-tight text-zinc-950">
                TREND <span className="text-orange-500">BOX</span>
              </span>
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-zinc-700">
            {[
              { id: 'home', label: t.navHome },
              { id: 'shop', label: t.navShop },
              { id: 'tracking', label: t.navTrack },
              { id: 'faq', label: t.navFaq },
              { id: 'contact', label: t.navContact },
              { id: 'admin', label: t.navAdmin },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id as PageRoute)}
                className={`transition-colors ${
                  page === item.id ? 'text-orange-600 font-bold' : 'hover:text-zinc-950'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="p-2 rounded-xl text-zinc-700 hover:bg-zinc-100"
              aria-label="Search products"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('cart')}
              className="relative inline-flex items-center gap-2 bg-zinc-950 hover:bg-orange-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">{t.cartBtn}</span>
              <span className="bg-orange-500 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">
                {cartCount}
              </span>
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-zinc-200 bg-white px-4 py-3 space-y-1">
            {[
              { id: 'home', label: 'Home' },
              { id: 'shop', label: 'Shop All Bags' },
              { id: 'cart', label: `Shopping Cart (${cartCount})` },
              { id: 'tracking', label: 'Order Tracking' },
              { id: 'faq', label: 'FAQ' },
              { id: 'about', label: 'About Us' },
              { id: 'contact', label: 'Contact Us' },
              { id: 'admin', label: 'Admin' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id as PageRoute)}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold text-zinc-800 hover:bg-zinc-100"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {page === 'home' && renderHome()}
        {page === 'shop' && renderShop()}
        {page === 'product' && renderProductDetails()}
        {page === 'cart' && renderCart()}
        {page === 'checkout' && renderCheckout()}
        {page === 'confirmation' && renderConfirmation()}
        {page === 'tracking' && renderTracking()}
        {page === 'account' && renderAccount()}
        {page === 'about' && renderAbout()}
        {page === 'faq' && renderFaq()}
        {page === 'returns' && renderPolicy('returns')}
        {page === 'contact' && renderContact()}
        {page === 'privacy' && renderPolicy('privacy')}
        {page === 'terms' && renderPolicy('terms')}
        {page === 'admin' && renderAdmin()}
      </main>

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 px-3 py-2 grid grid-cols-4 gap-1">
        {[
          { id: 'home' as PageRoute, label: 'Home', icon: Sparkles },
          { id: 'shop' as PageRoute, label: 'Shop', icon: ShoppingBag },
          { id: 'cart' as PageRoute, label: `Cart (${cartCount})`, icon: CreditCard },
          { id: 'tracking' as PageRoute, label: 'Track', icon: Truck },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => navigate(item.id)}
            className={`flex flex-col items-center justify-center py-1 rounded-xl text-[11px] font-bold transition-colors ${
              page === item.id ? 'text-orange-600 bg-orange-50' : 'text-zinc-600'
            }`}
          >
            <item.icon className="w-4 h-4 mb-0.5" />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Footer */}
      <footer className="bg-zinc-950 text-zinc-300 border-t border-zinc-800 mt-12 pb-16 sm:pb-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="text-lg font-black text-white">
              TREND <span className="text-orange-500">BOX</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Unbox What’s Trending. Stylish ladies’ bags delivered all over Bangladesh from Uttara, Dhaka-1230.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href="https://wa.me/8801616396889"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-emerald-500 text-[11px] font-semibold text-zinc-200 transition"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>01616-396889</span>
              </a>
              <a
                href="https://www.facebook.com/share/1dXpzfiCiw/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-blue-500 text-[11px] font-semibold text-zinc-200 transition"
              >
                <FacebookIcon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>Facebook Page</span>
              </a>
            </div>
            <p className="text-[11px] text-zinc-500">shoptrendbox.bd@gmail.com</p>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Shop &amp; Orders</h3>
            <button type="button" onClick={() => navigate('shop')} className="block hover:text-orange-400">
              All Bags
            </button>
            <button type="button" onClick={() => navigate('cart')} className="block hover:text-orange-400">
              Shopping Cart
            </button>
            <button type="button" onClick={() => navigate('tracking')} className="block hover:text-orange-400">
              Track Order
            </button>
            <button type="button" onClick={() => navigate('account')} className="block hover:text-orange-400">
              Customer Account
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Support &amp; Legal</h3>
            <button type="button" onClick={() => navigate('about')} className="block hover:text-orange-400">
              About Us
            </button>
            <button type="button" onClick={() => navigate('faq')} className="block hover:text-orange-400">
              FAQ
            </button>
            <button type="button" onClick={() => navigate('returns')} className="block hover:text-orange-400">
              Return &amp; Replacement Policy
            </button>
            <button type="button" onClick={() => navigate('contact')} className="block hover:text-orange-400">
              Contact Us
            </button>
            <button type="button" onClick={() => navigate('privacy')} className="block hover:text-orange-400">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('terms')} className="block hover:text-orange-400">
              Terms &amp; Conditions
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Bangladesh Delivery</h3>
            <p className="text-zinc-400">Cash on Delivery (BDT ৳)</p>
            <p className="text-zinc-500">Dhaka City ৳70 • Sub-Area ৳100 • Outside ৳130</p>
            <p className="text-zinc-500">Combo: Buy 2+ Bags for 10% Off</p>
          </div>
        </div>
        <div className="border-t border-zinc-900 py-4 px-4 text-center text-[11px] text-zinc-500">
          © 2026 TREND BOX Bangladesh. All rights reserved.
        </div>
      </footer>

      {/* Slide-Over Cart Drawer */}
      {cartDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-xs"
            onClick={() => setCartDrawerOpen(false)}
          />
          <aside className="relative z-10 w-full max-w-md bg-white h-full shadow-2xl flex flex-col">
            <div className="p-4 sm:p-5 border-b border-zinc-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-orange-500" />
                <h2 className="font-extrabold text-base text-zinc-950">Your Bag ({cartCount})</h2>
              </div>
              <button
                type="button"
                onClick={() => setCartDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-100 text-zinc-500"
                aria-label="Close cart drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cartCount === 1 && (
              <div className="mx-4 mt-3 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2 text-xs text-orange-900 font-medium">
                Add <strong>1 more bag</strong> to unlock your automatic <strong>10% combo discount</strong>!
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {cart.length === 0 ? (
                <p className="text-sm text-zinc-500 text-center py-10">Your shopping bag is empty.</p>
              ) : (
                cart.map((item) => (
                  <div key={`${item.productId}-${item.variantId}`} className="flex gap-3 border border-zinc-200 rounded-xl p-3">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-16 h-16 rounded-lg object-cover bg-zinc-100 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-zinc-950 truncate">{item.name}</p>
                      <p className="text-[11px] text-zinc-500">{item.variantLabel} • {formatBDT(item.priceBdt)}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <div className="inline-flex items-center border border-zinc-300 rounded-lg">
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.variantId, -1)}
                            className="p-1 hover:bg-zinc-100"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-xs font-bold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(item.productId, item.variantId, 1)}
                            className="p-1 hover:bg-zinc-100"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.productId, item.variantId)}
                          className="ml-auto text-zinc-400 hover:text-red-600 p-1"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-4 sm:p-5 border-t border-zinc-200 bg-zinc-50 space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-bold text-zinc-950">{formatBDT(cartSubtotal)}</span>
                  </div>
                  {hasComboDiscount && (
                    <div className="flex justify-between text-emerald-600 font-bold">
                      <span>10% Combo Discount</span>
                      <span>-{formatBDT(comboDiscountBdt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-extrabold text-zinc-950 pt-1">
                    <span>Estimated Total (with {DELIVERY_ZONES[checkoutZone].label})</span>
                    <span>{formatBDT(orderTotal)}</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      navigate('cart');
                    }}
                    className="py-2.5 rounded-xl border border-zinc-950 text-zinc-950 text-xs font-bold hover:bg-zinc-100"
                  >
                    View Bag
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      trackEvent('begin_checkout', { value: orderTotal, currency: 'BDT', items_count: cartCount });
                      navigate('checkout');
                    }}
                    className="py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-md"
                  >
                    Checkout Now
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-zinc-950 text-white border border-orange-500/40 px-4 py-3 rounded-xl shadow-2xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-orange-500" />
          {toastMsg}
        </div>
      )}
    </div>
  );
}
