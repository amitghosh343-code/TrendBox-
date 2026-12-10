import React, { useState, useMemo } from 'react';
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
  Star,
  AlertCircle,
  Lock,
  Sparkles,
  CreditCard,
  Globe,
  Filter,
} from 'lucide-react';

// ============================================================================
// TYPES & INTERFACES (Matches Supabase PostgreSQL Schema)
// ============================================================================
type PageRoute =
  | 'home'
  | 'shop'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'confirmation'
  | 'tracking'
  | 'account'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'admin';

type Category =
  | 'All'
  | 'Audio & Tech'
  | 'Wearables'
  | 'Desk & Home'
  | 'Everyday Carry'
  | 'Smart Lifestyle';

type DeliveryZoneId = 'inside_dhaka' | 'dhaka_sub' | 'outside_dhaka';

interface ProductVariant {
  id: string;
  label: string;
  colorHex?: string;
  priceBdt: number;
  stock: number;
  sku: string;
}

interface Product {
  id: string;
  slug: string;
  name: string;
  shortTagline: string;
  category: Exclude<Category, 'All'>;
  description: string;
  highlights: string[];
  image: string;
  basePriceBdt: number;
  compareAtBdt?: number;
  rating: number;
  reviewCount: number;
  featured: boolean;
  badge?: string;
  variants: ProductVariant[];
}

interface CartItem {
  productId: string;
  variantId: string;
  name: string;
  variantLabel: string;
  sku: string;
  priceBdt: number;
  image: string;
  quantity: number;
  maxStock: number;
}

interface OrderRecord {
  orderNumber: string;
  createdAt: string;
  customerName: string;
  phone: string;
  zoneId: DeliveryZoneId;
  zoneLabel: string;
  district: string;
  address: string;
  note?: string;
  paymentMethod: 'cod';
  paymentStatus: 'cod_pending_demo';
  orderStatus: 'Pending Confirmation' | 'Confirmed' | 'Packed' | 'In Transit' | 'Delivered';
  courierPartner: 'Steadfast' | 'Pathao Courier' | 'REDX' | 'Pending Assignment';
  items: CartItem[];
  subtotalBdt: number;
  shippingBdt: number;
  totalBdt: number;
  isDemo: true;
}

// ============================================================================
// CONSTANTS & DEMO INVENTORY (Replace with Supabase `products` table)
// ============================================================================
const HERO_IMAGE = '/images/opt_hero.jpg';

const DELIVERY_ZONES: Record<
  DeliveryZoneId,
  { label: string; eta: string; feeBdt: number; areas: string[] }
> = {
  inside_dhaka: {
    label: 'Inside Dhaka City',
    eta: '24–48 Hours',
    feeBdt: 70,
    areas: ['Dhaka Metro (Dhanmondi, Gulshan, Banani, Uttara, Mirpur, Mohammadpur, Badda, Motijheel)'],
  },
  dhaka_sub: {
    label: 'Dhaka Sub-Area',
    eta: '24–72 Hours',
    feeBdt: 100,
    areas: ['Savar', 'Ashulia', 'Gazipur', 'Keraniganj', 'Narayanganj', 'Tongi'],
  },
  outside_dhaka: {
    label: 'Outside Dhaka (All 64 Districts)',
    eta: '48–72 Hours',
    feeBdt: 130,
    areas: ['Chattogram', 'Sylhet', 'Rajshahi', 'Khulna', 'Cumilla', 'Bogura', 'Barishal', 'Rangpur', 'Mymensingh'],
  },
};

const BD_DISTRICTS = [
  'Dhaka',
  'Gazipur',
  'Narayanganj',
  'Chattogram',
  'Sylhet',
  'Cumilla',
  'Rajshahi',
  'Khulna',
  'Bogura',
  'Mymensingh',
  'Barishal',
  'Rangpur',
  'Cox’s Bazar',
  'Jashore',
];

const DEMO_PRODUCTS: Product[] = [
  {
    id: 'prod-1',
    slug: 'pulse-anc-pro-earbuds',
    name: 'Pulse ANC Pro Wireless Earbuds',
    shortTagline: '42dB Hybrid ANC • 36H Battery • IPX5',
    category: 'Audio & Tech',
    description:
      'Engineered for Dhaka commutes and deep focus. Features 42dB active noise cancellation, crisp dual-mic ENC calls, low-latency gaming mode, and USB-C fast charging.',
    highlights: [
      '42dB Hybrid Active Noise Cancellation',
      'Up to 36 hours total playtime with case',
      'Bluetooth 5.3 with 45ms low-latency mode',
      '7-day replacement warranty included',
    ],
    image: '/images/opt_earbuds.jpg',
    basePriceBdt: 2490,
    compareAtBdt: 3290,
    rating: 4.9,
    reviewCount: 142,
    featured: true,
    badge: 'Best Seller',
    variants: [
      { id: 'v-1a', label: 'Matte Black / Orange Ring', colorHex: '#18181b', priceBdt: 2490, stock: 18, sku: 'TB-AUD-01-BLK' },
      { id: 'v-1b', label: 'Stealth Carbon Edition', colorHex: '#3f3f46', priceBdt: 2650, stock: 9, sku: 'TB-AUD-01-CRB' },
    ],
  },
  {
    id: 'prod-2',
    slug: 'apex-amoled-smartwatch-s2',
    name: 'Apex AMOLED Smartwatch S2',
    shortTagline: '1.43" Always-On AMOLED • Bluetooth Calling',
    category: 'Wearables',
    description:
      'Ultra-sharp 1.43-inch AMOLED display with 60Hz refresh rate, built-in Bluetooth calling, 100+ sports modes, and 10-day battery life tailored for everyday Bangladesh weather (IP68).',
    highlights: [
      '1.43" HD AMOLED Always-On Display (1000 nits)',
      'Clear Bluetooth voice calls from wrist',
      'IP68 water & dust resistance',
      'Includes extra black silicone strap',
    ],
    image: '/images/opt_watch.jpg',
    basePriceBdt: 3690,
    compareAtBdt: 4500,
    rating: 4.8,
    reviewCount: 98,
    featured: true,
    badge: 'Trending',
    variants: [
      { id: 'v-2a', label: 'Charcoal + Orange Sport Band', colorHex: '#f97316', priceBdt: 3690, stock: 14, sku: 'TB-WRB-02-ORG' },
      { id: 'v-2b', label: 'Midnight Black Band', colorHex: '#111827', priceBdt: 3590, stock: 6, sku: 'TB-WRB-02-BLK' },
    ],
  },
  {
    id: 'prod-3',
    slug: 'lumina-3in1-mag-desk-station',
    name: 'Lumina 3-in-1 MagSafe Desk & Lamp Kit',
    shortTagline: '15W Fast Magnetic Charge + Eye-Care LED',
    category: 'Desk & Home',
    description:
      'Declutter your study or WFH desk in one move. Combines a foldable 15W 3-in-1 magnetic wireless charger (phone, watch, earbuds) with a minimalist stepless-dimming LED desk lamp.',
    highlights: [
      '15W Qi magnetic fast wireless charging',
      '3-color temperature eye-care LED lamp',
      'Foldable anodized aluminum alloy frame',
      'Includes 20W PD USB-C cable',
    ],
    image: '/images/opt_lamp.jpg',
    basePriceBdt: 2890,
    compareAtBdt: 3600,
    rating: 4.7,
    reviewCount: 64,
    featured: true,
    badge: 'Desk Setup',
    variants: [
      { id: 'v-3a', label: 'Combo Kit (Charger + Lamp)', colorHex: '#18181b', priceBdt: 2890, stock: 11, sku: 'TB-DSK-03-CMB' },
      { id: 'v-3b', label: '3-in-1 Mag Charger Only', colorHex: '#52525b', priceBdt: 1790, stock: 22, sku: 'TB-DSK-03-CHG' },
    ],
  },
  {
    id: 'prod-4',
    slug: 'nomad-waterproof-sling-bag',
    name: 'Nomad Waterproof Tech Sling Bag',
    shortTagline: 'Ripstop Waterproof • Quick-Access Magnetic Buckle',
    category: 'Everyday Carry',
    description:
      'Built for daily Dhaka commutes, university, and weekend rides. Features water-resistant ballistic nylon, YKK-grade zippers with orange pullers, and a padded tablet sleeve.',
    highlights: [
      'Water-resistant coated ballistic fabric',
      'Fits iPad Mini, power bank, wallet & keys',
      'Hidden rear anti-theft passport pocket',
      'Breathable padded shoulder strap',
    ],
    image: '/images/opt_sling.jpg',
    basePriceBdt: 1590,
    compareAtBdt: 2100,
    rating: 4.9,
    reviewCount: 215,
    featured: true,
    badge: 'Top Rated',
    variants: [
      { id: 'v-4a', label: 'Matte Black / Orange Accent (4L)', colorHex: '#18181b', priceBdt: 1590, stock: 27, sku: 'TB-EDC-04-4L' },
      { id: 'v-4b', label: 'Pro 6L Capacity', colorHex: '#27272a', priceBdt: 1890, stock: 8, sku: 'TB-EDC-04-6L' },
    ],
  },
  {
    id: 'prod-5',
    slug: 'snapmini-pocket-thermal-printer',
    name: 'SnapMini Pocket Thermal Printer',
    shortTagline: 'Inkless Bluetooth Printing • Notes, Labels & Photos',
    category: 'Smart Lifestyle',
    description:
      'Print study notes, to-do lists, shipping labels, or black-and-white memories straight from your phone without ever buying ink cartridges.',
    highlights: [
      'Zero ink required — thermal print technology',
      'iOS & Android Bluetooth app support',
      'Includes 3 sticker & plain thermal rolls',
      'USB-C rechargeable 1200mAh battery',
    ],
    image: '/images/opt_printer.jpg',
    basePriceBdt: 1950,
    compareAtBdt: 2550,
    rating: 4.6,
    reviewCount: 83,
    featured: false,
    badge: 'Gift Pick',
    variants: [
      { id: 'v-5a', label: 'Arctic White / Orange + 3 Rolls', colorHex: '#f97316', priceBdt: 1950, stock: 15, sku: 'TB-LFS-05-WHT' },
      { id: 'v-5b', label: 'Bundle with 10 Extra Rolls', colorHex: '#e4e4e7', priceBdt: 2350, stock: 5, sku: 'TB-LFS-05-BND' },
    ],
  },
  {
    id: 'prod-6',
    slug: 'thermoled-smart-travel-tumbler',
    name: 'ThermoLED Smart Travel Tumbler (500ml)',
    shortTagline: 'Touch Temp Display • 12H Hot / 24H Cold',
    category: 'Smart Lifestyle',
    description:
      '316 food-grade stainless steel vacuum tumbler with an integrated LED touch lid that shows exact drink temperature before you sip.',
    highlights: [
      'Instant LED temperature readout on lid',
      '316 surgical-grade stainless steel interior',
      'Leak-proof silicone seal for backpacks',
      '500ml capacity, cup-holder friendly',
    ],
    image: '/images/opt_tumbler.jpg',
    basePriceBdt: 1190,
    compareAtBdt: 1550,
    rating: 4.8,
    reviewCount: 119,
    featured: false,
    badge: 'Gift Pick',
    variants: [
      { id: 'v-6a', label: 'Matte Black / Orange Ring', colorHex: '#18181b', priceBdt: 1190, stock: 31, sku: 'TB-LFS-06-BLK' },
      { id: 'v-6b', label: 'Obsidian 2-Pack Gift Set', colorHex: '#09090b', priceBdt: 2250, stock: 0, sku: 'TB-LFS-06-2PK' },
    ],
  },
];

const INITIAL_DEMO_ORDER: OrderRecord = {
  orderNumber: 'TB-202612-1042',
  createdAt: '2026-12-08 18:30 BDT',
  customerName: 'Rafiqul Islam (Sample Demo)',
  phone: '01711000000',
  zoneId: 'inside_dhaka',
  zoneLabel: 'Inside Dhaka City',
  district: 'Dhaka',
  address: 'House 14, Road 7, Block C, Banani, Dhaka 1213',
  note: 'Call before arrival',
  paymentMethod: 'cod',
  paymentStatus: 'cod_pending_demo',
  orderStatus: 'Confirmed',
  courierPartner: 'Pending Assignment',
  items: [
    {
      productId: 'prod-1',
      variantId: 'v-1a',
      name: 'Pulse ANC Pro Wireless Earbuds',
      variantLabel: 'Matte Black / Orange Ring',
      sku: 'TB-AUD-01-BLK',
      priceBdt: 2490,
      image: '/images/opt_earbuds.jpg',
      quantity: 1,
      maxStock: 18,
    },
  ],
  subtotalBdt: 2490,
  shippingBdt: 70,
  totalBdt: 2560,
  isDemo: true,
};

const CATEGORIES: Category[] = [
  'All',
  'Audio & Tech',
  'Wearables',
  'Desk & Home',
  'Everyday Carry',
  'Smart Lifestyle',
];

const formatBDT = (amount: number): string => `৳${amount.toLocaleString('en-US')}`;

const validateBdPhone = (phone: string): boolean => {
  const cleaned = phone.replace(/[\s-]/g, '');
  return /^(\+88)?01[3-9]\d{8}$/.test(cleaned);
};

// ============================================================================
// MAIN APPLICATION
// ============================================================================
export default function App() {
  const [page, setPage] = useState<PageRoute>('home');
  const [selectedProductId, setSelectedProductId] = useState<string>(DEMO_PRODUCTS[0].id);
  const [selectedVariantId, setSelectedVariantId] = useState<string>(DEMO_PRODUCTS[0].variants[0].id);
  const [detailQty, setDetailQty] = useState<number>(1);

  // Catalog & Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeCategory, setActiveCategory] = useState<Category>('All');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'rating'>('featured');
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [isSimulatingLoad, setIsSimulatingLoad] = useState<boolean>(false);

  // Cart & Orders state (In-memory; ready to sync with Supabase)
  const [cart, setCart] = useState<CartItem[]>([
    {
      productId: 'prod-4',
      variantId: 'v-4a',
      name: 'Nomad Waterproof Tech Sling Bag',
      variantLabel: 'Matte Black / Orange Accent (4L)',
      sku: 'TB-EDC-04-4L',
      priceBdt: 1590,
      image: '/images/opt_sling.jpg',
      quantity: 1,
      maxStock: 27,
    },
  ]);
  const [orders, setOrders] = useState<OrderRecord[]>([INITIAL_DEMO_ORDER]);
  const [latestOrder, setLatestOrder] = useState<OrderRecord | null>(INITIAL_DEMO_ORDER);

  // Checkout state
  const [checkoutName, setCheckoutName] = useState<string>('');
  const [checkoutPhone, setCheckoutPhone] = useState<string>('');
  const [checkoutZone, setCheckoutZone] = useState<DeliveryZoneId>('inside_dhaka');
  const [checkoutDistrict, setCheckoutDistrict] = useState<string>('Dhaka');
  const [checkoutAddress, setCheckoutAddress] = useState<string>('');
  const [checkoutNote, setCheckoutNote] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string>('');

  // Tracking state
  const [trackOrderInput, setTrackOrderInput] = useState<string>(INITIAL_DEMO_ORDER.orderNumber);
  const [trackPhoneInput, setTrackPhoneInput] = useState<string>(INITIAL_DEMO_ORDER.phone);
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(INITIAL_DEMO_ORDER);
  const [trackError, setTrackError] = useState<string>('');

  // UI & Navigation state
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [contactSubmitted, setContactSubmitted] = useState<boolean>(false);
  const [contactForm, setContactForm] = useState({ name: '', phone: '', topic: 'Order Support', message: '' });
  const [accountTab, setAccountTab] = useState<'orders' | 'profile' | 'addresses'>('orders');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const navigate = (nextPage: PageRoute) => {
    setPage(nextPage);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openProduct = (product: Product) => {
    setSelectedProductId(product.id);
    const firstAvailable = product.variants.find((v) => v.stock > 0) || product.variants[0];
    setSelectedVariantId(firstAvailable.id);
    setDetailQty(1);
    navigate('product');
  };

  const addToCart = (product: Product, variant: ProductVariant, qty: number, goToCheckout = false) => {
    if (variant.stock <= 0) {
      showToast('This variant is currently out of stock.');
      return;
    }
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
          image: product.image,
          quantity: Math.min(qty, variant.stock),
          maxStock: variant.stock,
        },
      ];
    });
    if (goToCheckout) {
      navigate('checkout');
    } else {
      showToast(`Added ${product.name} to cart`);
    }
  };

  const updateCartQty = (productId: string, variantId: string, delta: number) => {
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
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
    showToast('Removed item from cart');
  };

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, item) => sum + item.priceBdt * item.quantity, 0), [cart]);
  const shippingFee = cart.length > 0 ? DELIVERY_ZONES[checkoutZone].feeBdt : 0;
  const orderTotal = cartSubtotal + shippingFee;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = DEMO_PRODUCTS.filter((p) => {
      const matchesCat = activeCategory === 'All' || p.category === activeCategory;
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.shortTagline.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      const matchesStock = !inStockOnly || totalStock > 0;
      return matchesCat && matchesQuery && matchesStock;
    });

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.basePriceBdt - b.basePriceBdt);
    else if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.basePriceBdt - a.basePriceBdt);
    else if (sortBy === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    else list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));

    return list;
  }, [searchQuery, activeCategory, sortBy, inStockOnly]);

  const currentProduct = useMemo(
    () => DEMO_PRODUCTS.find((p) => p.id === selectedProductId) || DEMO_PRODUCTS[0],
    [selectedProductId]
  );

  const currentVariant = useMemo(
    () => currentProduct.variants.find((v) => v.id === selectedVariantId) || currentProduct.variants[0],
    [currentProduct, selectedVariantId]
  );

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty. Add at least one product before placing an order.');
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
    if (checkoutAddress.trim().length < 8) {
      setCheckoutError('Please enter your complete delivery address (House, Road, Area).');
      return;
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const newOrder: OrderRecord = {
      orderNumber: `TB-202612-${randomSuffix}`,
      createdAt: new Date().toLocaleString('en-BD', { dateStyle: 'medium', timeStyle: 'short' }),
      customerName: checkoutName.trim(),
      phone: checkoutPhone.trim(),
      zoneId: checkoutZone,
      zoneLabel: DELIVERY_ZONES[checkoutZone].label,
      district: checkoutDistrict,
      address: checkoutAddress.trim(),
      note: checkoutNote.trim() || undefined,
      paymentMethod: 'cod',
      paymentStatus: 'cod_pending_demo',
      orderStatus: 'Pending Confirmation',
      courierPartner: 'Pending Assignment',
      items: [...cart],
      subtotalBdt: cartSubtotal,
      shippingBdt: shippingFee,
      totalBdt: orderTotal,
      isDemo: true,
    };

    setOrders((prev) => [newOrder, ...prev]);
    setLatestOrder(newOrder);
    setTrackedOrder(newOrder);
    setTrackOrderInput(newOrder.orderNumber);
    setTrackPhoneInput(newOrder.phone);
    setCart([]);
    navigate('confirmation');
  };

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError('');
    const found = orders.find(
      (o) =>
        o.orderNumber.toLowerCase() === trackOrderInput.trim().toLowerCase() &&
        o.phone.replace(/[\s-]/g, '').endsWith(trackPhoneInput.trim().replace(/[\s-]/g, '').slice(-8))
    );
    if (!found) {
      setTrackedOrder(null);
      setTrackError('No matching demo order found. Try TB-202612-1042 with phone 01711000000.');
      return;
    }
    setTrackedOrder(found);
  };

  const triggerLoadingDemo = () => {
    setIsSimulatingLoad(true);
    setTimeout(() => setIsSimulatingLoad(false), 600);
  };

  // ==========================================================================
  // RENDER HELPERS
  // ==========================================================================
  const ProductCard = ({ product }: { product: Product }) => {
    const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
    const discountPct = product.compareAtBdt
      ? Math.round(((product.compareAtBdt - product.basePriceBdt) / product.compareAtBdt) * 100)
      : 0;

    return (
      <article className="group bg-white border border-zinc-200 rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:border-zinc-900 hover:shadow-lg">
        <div
          onClick={() => openProduct(product)}
          className="relative aspect-square bg-zinc-50 overflow-hidden cursor-pointer"
        >
          <img
            src={product.image}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {product.badge && (
              <span className="bg-zinc-950 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full tracking-wide">
                {product.badge}
              </span>
            )}
            {discountPct > 0 && (
              <span className="bg-orange-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
                -{discountPct}%
              </span>
            )}
          </div>
          {totalStock === 0 && (
            <div className="absolute inset-0 bg-zinc-950/60 flex items-center justify-center">
              <span className="bg-white text-zinc-950 text-xs font-bold px-3 py-1.5 rounded-full uppercase">
                Out of Stock
              </span>
            </div>
          )}
        </div>

        <div className="p-4 flex flex-col flex-1">
          <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
            <span className="font-medium text-orange-600">{product.category}</span>
            <span className="flex items-center gap-1 font-medium text-zinc-700">
              <Star className="w-3.5 h-3.5 fill-orange-500 text-orange-500" />
              {product.rating} ({product.reviewCount})
            </span>
          </div>

          <h3
            onClick={() => openProduct(product)}
            className="font-bold text-zinc-950 text-sm sm:text-base leading-snug mb-1 cursor-pointer hover:text-orange-600 transition-colors"
          >
            {product.name}
          </h3>
          <p className="text-xs text-zinc-500 line-clamp-1 mb-3">{product.shortTagline}</p>

          <div className="mt-auto pt-2 border-t border-zinc-100">
            <div className="flex items-baseline gap-2 mb-3">
              <span className="text-lg font-extrabold text-zinc-950">{formatBDT(product.basePriceBdt)}</span>
              {product.compareAtBdt && (
                <span className="text-xs text-zinc-400 line-through">{formatBDT(product.compareAtBdt)}</span>
              )}
              <span className="ml-auto text-[11px] font-medium text-zinc-500">
                {totalStock > 0 ? `${totalStock} in stock` : 'Restocking'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={totalStock === 0}
                onClick={() => addToCart(product, product.variants[0], 1, false)}
                className="px-3 py-2 rounded-xl border border-zinc-900 text-zinc-950 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Add to Cart
              </button>
              <button
                type="button"
                disabled={totalStock === 0}
                onClick={() => addToCart(product, product.variants[0], 1, true)}
                className="px-3 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                Buy Now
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
    <div className="space-y-12 pb-12">
      {/* Hero Banner */}
      <section className="relative bg-zinc-950 text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5 z-10">
            <div className="inline-flex items-center gap-2 bg-orange-500/15 border border-orange-500/30 text-orange-400 text-xs font-semibold px-3 py-1.5 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Demo Storefront • Bangladesh Cash on Delivery</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Unbox What’s <span className="text-orange-500">Trending</span> Across Bangladesh.
            </h1>
            <p className="text-zinc-300 text-sm sm:text-base max-w-lg leading-relaxed">
              Curated viral tech, smart wearables, and everyday carry essentials — quality-checked in Dhaka with fast doorstep delivery and zero advance payment required.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => navigate('shop')}
                className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-bold px-6 py-3.5 rounded-xl text-sm transition-colors shadow-lg shadow-orange-500/20"
              >
                Shop Trending Now
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate('tracking')}
                className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 text-white font-semibold px-5 py-3.5 rounded-xl text-sm border border-white/15 transition-colors"
              >
                Track Order
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-zinc-400">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-orange-500" /> Inside Dhaka ৳70
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-orange-500" /> Outside Dhaka ৳130
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-orange-500" /> 7-Day Easy Return
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-zinc-800 shadow-2xl">
              <img
                src={HERO_IMAGE}
                alt="TREND BOX curated tech and lifestyle unboxing collection"
                className="w-full h-auto object-cover"
              />
              <div className="absolute bottom-3 left-3 right-3 bg-zinc-950/85 backdrop-blur-md border border-zinc-800 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-orange-400 font-bold">Featured Drop</p>
                  <p className="text-xs sm:text-sm font-semibold text-white">Pulse ANC Pro + Apex S2 Collection</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('shop')}
                  className="bg-white text-zinc-950 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-orange-500 hover:text-white transition-colors"
                >
                  Explore
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { icon: Truck, title: 'Fast BD Delivery', desc: '24–48h Dhaka, 48–72h Nationwide' },
            { icon: ShieldCheck, title: 'Cash on Delivery', desc: 'Inspect & pay at your doorstep' },
            { icon: RefreshCw, title: '7-Day Replacement', desc: 'Hassle-free defect warranty' },
            { icon: CheckCircle2, title: 'QC Verified Stock', desc: 'Tested before dispatch in Dhaka' },
          ].map((item) => (
            <div
              key={item.title}
              className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 flex items-start gap-3"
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

      {/* Category Pills */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950">Shop by Category</h2>
            <p className="text-xs sm:text-sm text-zinc-500">Tap a category to filter live demo inventory</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="text-xs sm:text-sm font-bold text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
          >
            View All <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex gap-2.5 overflow-x-auto pb-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setActiveCategory(cat);
                navigate('shop');
              }}
              className={`shrink-0 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                activeCategory === cat
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:border-orange-500 hover:text-orange-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-orange-600">Curated Drops</span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-zinc-950">Trending in Bangladesh</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveCategory('All');
              navigate('shop');
            }}
            className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-950 text-xs font-bold transition-colors"
          >
            See All 6 Items
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {DEMO_PRODUCTS.filter((p) => p.featured).map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* Promotional Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-zinc-950 via-zinc-900 to-orange-950 text-white rounded-3xl p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-zinc-800">
          <div className="space-y-2 max-w-xl">
            <span className="inline-block bg-orange-500 text-white text-[11px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
              One-Page Checkout
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold">Order in 30 Seconds with Cash on Delivery</h2>
            <p className="text-sm text-zinc-300">
              No complicated sign-ups required. Just enter your name, Bangladesh mobile number, and delivery address.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="shrink-0 bg-white text-zinc-950 hover:bg-orange-500 hover:text-white font-bold px-6 py-3.5 rounded-xl text-sm transition-colors"
          >
            Start Shopping
          </button>
        </div>
      </section>
    </div>
  );

  const renderShop = () => (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-zinc-200 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Shop All Products</h1>
          <p className="text-sm text-zinc-500 mt-1">
            Showing {filteredProducts.length} of {DEMO_PRODUCTS.length} demo items • Prices in BDT (৳)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search earbuds, watch, bag..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as typeof sortBy);
              triggerLoadingDemo();
            }}
            aria-label="Sort products"
            className="px-3 py-2 text-sm border border-zinc-300 rounded-xl bg-white focus:outline-none focus:border-orange-500"
          >
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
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
            onClick={() => {
              setActiveCategory(cat);
              triggerLoadingDemo();
            }}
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

      {/* Loading State */}
      {isSimulatingLoad ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white border border-zinc-200 rounded-2xl p-4 animate-pulse space-y-3">
              <div className="aspect-square bg-zinc-200 rounded-xl" />
              <div className="h-4 bg-zinc-200 rounded w-3/4" />
              <div className="h-3 bg-zinc-200 rounded w-1/2" />
              <div className="h-9 bg-zinc-200 rounded-xl" />
            </div>
          ))}
        </div>
      ) : filteredProducts.length === 0 ? (
        /* Empty State */
        <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-2xl p-12 text-center space-y-3">
          <Search className="w-10 h-10 text-zinc-400 mx-auto" />
          <h2 className="text-lg font-bold text-zinc-950">No matching products found</h2>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            Try clearing your search term or switching back to all categories.
          </p>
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
    const related = DEMO_PRODUCTS.filter((p) => p.id !== currentProduct.id).slice(0, 3);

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
          {/* Product Image */}
          <div className="lg:col-span-6 bg-zinc-50 border border-zinc-200 rounded-3xl overflow-hidden">
            <img src={currentProduct.image} alt={currentProduct.name} className="w-full h-auto object-cover" />
          </div>

          {/* Product Info */}
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="bg-orange-500/10 text-orange-600 text-xs font-bold px-3 py-1 rounded-full">
                {currentProduct.category}
              </span>
              <span className="text-xs text-zinc-500 font-mono">SKU: {currentVariant.sku}</span>
              <span className="ml-auto flex items-center gap-1 text-xs font-bold text-zinc-800">
                <Star className="w-4 h-4 fill-orange-500 text-orange-500" />
                {currentProduct.rating} ({currentProduct.reviewCount} reviews)
              </span>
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

            <p className="text-sm text-zinc-700 leading-relaxed">{currentProduct.description}</p>

            {/* Variant Selector */}
            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-zinc-900 uppercase tracking-wider">Select Variant</span>
                <span
                  className={`font-semibold ${
                    currentVariant.stock > 5
                      ? 'text-emerald-600'
                      : currentVariant.stock > 0
                      ? 'text-orange-600'
                      : 'text-red-600'
                  }`}
                >
                  {currentVariant.stock > 0 ? `${currentVariant.stock} units available` : 'Out of Stock'}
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
                    {variant.stock === 0 && <span className="text-[10px] text-red-500">(Out)</span>}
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
                Add to Cart
              </button>
              <button
                type="button"
                disabled={currentVariant.stock === 0}
                onClick={() => addToCart(currentProduct, currentVariant, detailQty, true)}
                className="flex-1 py-3.5 px-5 rounded-xl bg-orange-500 text-white font-bold text-sm hover:bg-orange-600 disabled:opacity-40 transition-colors shadow-lg shadow-orange-500/20"
              >
                Buy Now (COD)
              </button>
            </div>

            {/* Highlights & BD Delivery */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-900">Key Highlights</h2>
              <ul className="space-y-1.5">
                {currentProduct.highlights.map((h) => (
                  <li key={h} className="text-xs sm:text-sm text-zinc-700 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-orange-500 shrink-0" />
                    {h}
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-zinc-200 grid grid-cols-2 gap-2 text-xs text-zinc-600">
                <div className="flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-zinc-900" /> Inside Dhaka: ৳70 (24–48h)
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-zinc-900" /> Outside Dhaka: ৳130 (48–72h)
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products */}
        <section className="pt-6 border-t border-zinc-200">
          <h2 className="text-xl font-extrabold text-zinc-950 mb-5">You May Also Like</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      </div>
    );
  };

  const renderCart = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-200 pb-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Shopping Cart ({cartCount})</h1>
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="text-xs sm:text-sm font-bold text-orange-600 hover:underline"
        >
          Continue Shopping
        </button>
      </div>

      {cart.length === 0 ? (
        <div className="bg-zinc-50 border border-dashed border-zinc-300 rounded-3xl p-12 text-center space-y-4">
          <ShoppingBag className="w-12 h-12 text-zinc-400 mx-auto" />
          <h2 className="text-xl font-bold text-zinc-950">Your cart is empty</h2>
          <p className="text-sm text-zinc-500 max-w-sm mx-auto">
            Add trending tech or everyday essentials to unlock fast Cash on Delivery across Bangladesh.
          </p>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="bg-orange-500 hover:bg-orange-600 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors"
          >
            Browse Products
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
            <h2 className="font-extrabold text-base text-zinc-950">Order Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-semibold text-zinc-950">{formatBDT(cartSubtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Estimated Delivery ({DELIVERY_ZONES[checkoutZone].label})</span>
                <span className="font-semibold text-zinc-950">{formatBDT(shippingFee)}</span>
              </div>
              <div className="pt-2 border-t border-zinc-200 flex justify-between text-base font-extrabold text-zinc-950">
                <span>Total</span>
                <span>{formatBDT(orderTotal)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('checkout')}
              className="w-full py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm transition-colors shadow-lg shadow-orange-500/20"
            >
              Proceed to Fast Checkout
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
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Fast Checkout</h1>
      </div>

      {cart.length === 0 ? (
        <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-zinc-600">Your cart is currently empty.</p>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="bg-zinc-950 text-white text-xs font-bold px-5 py-2.5 rounded-xl"
          >
            Add Products First
          </button>
        </div>
      ) : (
        <form onSubmit={handleCheckoutSubmit} className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-5">
            <h2 className="font-extrabold text-lg text-zinc-950">1. Bangladesh Delivery Details</h2>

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
                  placeholder="e.g., Tanvir Ahmed"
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

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">District *</label>
                <select
                  value={checkoutDistrict}
                  onChange={(e) => setCheckoutDistrict(e.target.value)}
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
              <h2 className="font-extrabold text-lg text-zinc-950">2. Payment Method</h2>
              <div className="p-3.5 rounded-xl border-2 border-orange-500 bg-orange-50/60 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Truck className="w-5 h-5 text-orange-600" />
                  <div>
                    <p className="text-sm font-bold text-zinc-950">Cash on Delivery (COD)</p>
                    <p className="text-xs text-zinc-600">Pay in cash when our courier delivers to your door</p>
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
                    <p className="text-sm font-bold text-zinc-800">bKash / SSLCommerz (Cards & MFS)</p>
                    <p className="text-xs text-zinc-500">Modular adapter ready — activates after Supabase Edge Function setup</p>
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
              className="w-full py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm transition-colors"
            >
              Confirm Demo Order ({formatBDT(orderTotal)})
            </button>
            <p className="text-[11px] text-zinc-400 text-center">
              Demo Mode: Creates a local test order only. No real payment or courier booking is triggered.
            </p>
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
          <span className="inline-block bg-zinc-950 text-white text-[11px] font-bold px-3 py-1 rounded-full">
            Demo Order Recorded (Frontend Preview)
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">
            Thank You, {order.customerName}!
          </h1>
          <p className="text-sm text-zinc-600 max-w-md mx-auto">
            Your demo order <span className="font-mono font-bold text-zinc-950">{order.orderNumber}</span> has been created. Once connected to Supabase, our team calls to confirm COD orders before courier dispatch.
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
            <div className="flex justify-between pt-2 border-t border-zinc-200 font-extrabold text-zinc-950">
              <span>Total Cash on Delivery</span>
              <span className="text-orange-600">{formatBDT(order.totalBdt)}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-2">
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
          <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Track Your Order</h1>
          <p className="text-sm text-zinc-500 mt-1">
            Enter your Order ID and Bangladesh mobile number. Sample demo: <span className="font-mono font-bold">TB-202612-1042</span> / <span className="font-mono font-bold">01711000000</span>
          </p>
        </div>

        <form onSubmit={handleTrackSubmit} className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={trackOrderInput}
            onChange={(e) => setTrackOrderInput(e.target.value)}
            placeholder="Order ID (e.g. TB-202612-1042)"
            className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
          />
          <input
            type="tel"
            value={trackPhoneInput}
            onChange={(e) => setTrackPhoneInput(e.target.value)}
            placeholder="Phone (e.g. 01711000000)"
            className="px-3.5 py-2.5 text-sm border border-zinc-300 rounded-xl focus:outline-none focus:border-orange-500"
          />
          <button
            type="submit"
            className="bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm rounded-xl py-2.5 transition-colors"
          >
            Check Status
          </button>
        </form>

        {trackError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-4">{trackError}</div>
        )}

        {trackedOrder && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-4">
              <div>
                <p className="text-xs text-zinc-500">Order Reference (Demo)</p>
                <h2 className="text-lg font-extrabold font-mono text-zinc-950">{trackedOrder.orderNumber}</h2>
              </div>
              <span className="bg-orange-500/10 text-orange-600 text-xs font-bold px-3 py-1.5 rounded-full">
                {trackedOrder.orderStatus}
              </span>
            </div>

            {/* Stepper */}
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

            {/* Courier Integration Readiness */}
            <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-zinc-950">Courier Dispatch Module</p>
                <p className="text-xs text-zinc-500">
                  Modular adapters prepared for Steadfast, Pathao Courier & REDX (not live in preview).
                </p>
              </div>
              <span className="text-xs font-semibold bg-zinc-200 text-zinc-800 px-3 py-1 rounded-full self-start sm:self-center">
                {trackedOrder.courierPartner}
              </span>
            </div>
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
          <p className="text-xs sm:text-sm text-zinc-500">
            Demo view • Ready to connect with Supabase Auth (Phone OTP / Email)
          </p>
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
      )}

      {accountTab === 'profile' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 max-w-lg">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center">
              TB
            </div>
            <div>
              <h2 className="font-bold text-zinc-950">Guest / Demo Customer</h2>
              <p className="text-xs text-zinc-500">Sign-in activates once Supabase Auth is connected</p>
            </div>
          </div>
          <div className="text-xs bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-zinc-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-orange-500 shrink-0" />
            Protected by Supabase Row Level Security (RLS) so customers only access their own orders.
          </div>
        </div>
      )}

      {accountTab === 'addresses' && (
        <div className="bg-white border border-zinc-200 rounded-2xl p-6 max-w-lg space-y-2">
          <h2 className="font-bold text-sm text-zinc-950">Default Demo Address</h2>
          <p className="text-xs text-zinc-600">House 14, Road 7, Block C, Banani, Dhaka 1213</p>
          <p className="text-xs text-zinc-500">Phone: 01711000000</p>
        </div>
      )}
    </div>
  );

  const renderContact = () => (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid md:grid-cols-12 gap-8">
      <div className="md:col-span-5 space-y-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">Contact TREND BOX</h1>
        <p className="text-sm text-zinc-600">
          Questions about sizing, wholesale orders, or delivery in Bangladesh? Reach our Dhaka support desk.
        </p>
        <div className="space-y-3 pt-2 text-sm">
          <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
            <Phone className="w-4 h-4 text-orange-500" />
            <span>+880 1700-000000 (Sat–Thu, 10 AM – 8 PM)</span>
          </div>
          <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
            <Mail className="w-4 h-4 text-orange-500" />
            <span>support@trendboxbd.com</span>
          </div>
          <div className="flex items-center gap-3 p-3 bg-zinc-50 rounded-xl border border-zinc-200">
            <MapPin className="w-4 h-4 text-orange-500" />
            <span>Dhaka Fulfillment Hub, Bangladesh</span>
          </div>
        </div>
      </div>

      <div className="md:col-span-7 bg-white border border-zinc-200 rounded-2xl p-6">
        {contactSubmitted ? (
          <div className="text-center py-8 space-y-3">
            <CheckCircle2 className="w-10 h-10 text-orange-500 mx-auto" />
            <h2 className="font-bold text-lg text-zinc-950">Message Received (Demo)</h2>
            <p className="text-sm text-zinc-500">Thank you for reaching out. Connect Supabase to store support tickets.</p>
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setContactSubmitted(true);
              showToast('Support message recorded (Demo)');
            }}
            className="space-y-4"
          >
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
              <option>Warranty & Return</option>
              <option>Corporate / Bulk Inquiry</option>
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
              className="w-full py-3 rounded-xl bg-zinc-950 hover:bg-orange-500 text-white font-bold text-sm transition-colors"
            >
              Send Message
            </button>
          </form>
        )}
      </div>
    </div>
  );

  const renderPolicy = (type: 'privacy' | 'terms') => (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-5">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950">
        {type === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
      </h1>
      <p className="text-xs text-zinc-500">Effective Date: December 2026 • TREND BOX Bangladesh</p>

      {type === 'privacy' ? (
        <div className="space-y-4 text-sm text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-2xl p-6">
          <p>
            <strong>1. Information We Collect:</strong> When you place an order on TREND BOX, we collect your name, Bangladesh mobile number, delivery address, and order details solely to fulfill and deliver your purchase.
          </p>
          <p>
            <strong>2. Courier & Payment Sharing:</strong> Your delivery contact details are shared strictly with authorized Bangladesh courier partners (such as Steadfast, Pathao Courier, or REDX) to complete Cash on Delivery or prepaid shipments.
          </p>
          <p>
            <strong>3. Data Security:</strong> Customer records are designed to be stored in Supabase PostgreSQL with Row Level Security (RLS). We never store raw card or mobile-banking PINs on our servers.
          </p>
          <p>
            <strong>4. Your Rights:</strong> You may request deletion or correction of your saved customer profile at any time by contacting support@trendboxbd.com.
          </p>
        </div>
      ) : (
        <div className="space-y-4 text-sm text-zinc-700 leading-relaxed bg-white border border-zinc-200 rounded-2xl p-6">
          <p>
            <strong>1. Pricing & Currency:</strong> All product prices on TREND BOX are listed in Bangladeshi Taka (BDT ৳) and include applicable store pricing. Delivery charges are calculated separately by zone.
          </p>
          <p>
            <strong>2. Order Confirmation & COD:</strong> Cash on Delivery orders may require a brief phone confirmation before dispatch. Repeated uncollected COD parcels may restrict future COD eligibility.
          </p>
          <p>
            <strong>3. Delivery Timelines:</strong> Inside Dhaka orders typically arrive within 24–48 hours; outside Dhaka orders arrive within 48–72 hours depending on district courier schedules.
          </p>
          <p>
            <strong>4. 7-Day Replacement Policy:</strong> Manufacturing defects or wrong items reported within 7 days of delivery (with original box and accessories) qualify for free replacement.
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
            Admin Architecture Preview
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold">TREND BOX Operations Console</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Frontend blueprint only. Protect behind Supabase Auth `admin` role + RLS before going live.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="bg-zinc-800 px-3 py-1.5 rounded-lg">SSLCommerz / bKash: Modular Stub</span>
          <span className="bg-zinc-800 px-3 py-1.5 rounded-lg">Steadfast / Pathao / REDX: Stub</span>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Demo Orders', value: orders.length.toString() },
          { label: 'Active SKUs', value: DEMO_PRODUCTS.reduce((s, p) => s + p.variants.length, 0).toString() },
          { label: 'COD Revenue (Demo)', value: formatBDT(orders.reduce((s, o) => s + o.totalBdt, 0)) },
          { label: 'Payment Mode', value: 'COD Active' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-zinc-200 rounded-2xl p-4">
            <p className="text-xs text-zinc-500">{kpi.label}</p>
            <p className="text-xl font-extrabold text-zinc-950 mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Recent Orders Table */}
      <div className="bg-white border border-zinc-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="font-bold text-sm text-zinc-950">Orders & Courier Dispatch Queue (Demo)</h2>
          <span className="text-xs text-zinc-500">Read-only preview</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-zinc-50 text-zinc-600 border-b border-zinc-200">
              <tr>
                <th className="px-4 py-3 font-semibold">Order ID</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Zone</th>
                <th className="px-4 py-3 font-semibold">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Courier Adapter</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {orders.map((o) => (
                <tr key={o.orderNumber}>
                  <td className="px-4 py-3 font-mono font-bold text-zinc-950">{o.orderNumber}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-zinc-900">{o.customerName}</p>
                    <p className="text-xs text-zinc-500">{o.phone}</p>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{o.zoneLabel}</td>
                  <td className="px-4 py-3 font-bold text-zinc-950">{formatBDT(o.totalBdt)}</td>
                  <td className="px-4 py-3">
                    <span className="bg-orange-500/10 text-orange-600 text-xs font-bold px-2.5 py-1 rounded-full">
                      {o.orderStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{o.courierPartner}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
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
          <p className="truncate">
            <span className="text-orange-400 font-bold">BANGLADESH COD:</span> Inside Dhaka ৳70 • Outside Dhaka ৳130 • Demo Inventory Mode
          </p>
          <span className="shrink-0 inline-flex items-center gap-1 text-zinc-300 font-medium">
            <Globe className="w-3.5 h-3.5 text-orange-400" /> EN (বাংলা Soon)
          </span>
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
              { id: 'home', label: 'Home' },
              { id: 'shop', label: 'Shop' },
              { id: 'tracking', label: 'Track Order' },
              { id: 'account', label: 'Account' },
              { id: 'contact', label: 'Contact' },
              { id: 'admin', label: 'Admin' },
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
              <span className="hidden sm:inline">Cart</span>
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
              { id: 'shop', label: 'Shop All Products' },
              { id: 'cart', label: `Shopping Cart (${cartCount})` },
              { id: 'tracking', label: 'Order Tracking' },
              { id: 'account', label: 'Customer Account' },
              { id: 'contact', label: 'Contact Us' },
              { id: 'admin', label: 'Admin Architecture' },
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
        {page === 'contact' && renderContact()}
        {page === 'privacy' && renderPolicy('privacy')}
        {page === 'terms' && renderPolicy('terms')}
        {page === 'admin' && renderAdmin()}
      </main>

      {/* Footer */}
      <footer className="bg-zinc-950 text-zinc-300 border-t border-zinc-800 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="text-lg font-black text-white">
              TREND <span className="text-orange-500">BOX</span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Unbox What’s Trending. Bangladesh’s modern D2C destination for curated tech, wearables, and everyday essentials.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Shop & Orders</h3>
            <button type="button" onClick={() => navigate('shop')} className="block hover:text-orange-400">
              All Products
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
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Support & Legal</h3>
            <button type="button" onClick={() => navigate('contact')} className="block hover:text-orange-400">
              Contact Us
            </button>
            <button type="button" onClick={() => navigate('privacy')} className="block hover:text-orange-400">
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('terms')} className="block hover:text-orange-400">
              Terms & Conditions
            </button>
            <button type="button" onClick={() => navigate('admin')} className="block hover:text-orange-400">
              Admin Architecture
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <h3 className="font-bold text-white uppercase tracking-wider mb-3">Bangladesh Integrations</h3>
            <p className="text-zinc-400">Active: Cash on Delivery (BDT ৳)</p>
            <p className="text-zinc-500">Payment Ready: bKash, SSLCommerz</p>
            <p className="text-zinc-500">Courier Ready: Steadfast, Pathao, REDX</p>
          </div>
        </div>
        <div className="border-t border-zinc-900 py-4 px-4 text-center text-[11px] text-zinc-500">
          © 2026 TREND BOX Bangladesh. Demo Storefront UI — Connect Supabase for live inventory & orders.
        </div>
      </footer>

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
