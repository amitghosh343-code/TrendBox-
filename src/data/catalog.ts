import type { DeliveryZoneId } from '../lib/commerce';

export type Category = 'All' | 'Crossbody & Top-Handle' | 'Mini Saddle Bags';

export interface ProductVariant {
  id: string;
  label: string;
  colorHex?: string;
  image?: string;
  priceBdt: number;
  stock: number;
  sku: string;
}

export interface Product {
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
  featured: boolean;
  badge?: string;
  variants: ProductVariant[];
}

export interface CartItem {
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

export interface OrderRecord {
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
  paymentStatus: 'cod_pending';
  orderStatus: string;
  courierPartner: string;
  items: CartItem[];
  subtotalBdt: number;
  discountBdt: number;
  shippingBdt: number;
  totalBdt: number;
  persistedToServer?: boolean;
}

export const HERO_IMAGE = '/images/bag_pw_brown.jpg';

export const SKU_IMAGE_MAP: Record<string, string> = {
  'TB-BAG-PW-BRN': '/images/bag_pw_brown.jpg',
  'TB-BAG-PW-BLK': '/images/bag_pw_black.jpg',
  'TB-BAG-PW-WHT': '/images/bag_pw_white.jpg',
  'TB-BAG-PW-BLU': '/images/bag_pw_blue.jpg',
  'TB-BAG-FB-KHK': '/images/bag_fb_khaki.jpg',
  'TB-BAG-FB-BRN': '/images/bag_fb_khaki_alt.jpg',
  'TB-BAG-FB-BLK': '/images/bag_fb_khaki_alt.jpg',
  'TB-BAG-FB-WHT': '/images/bag_fb_khaki.jpg',
};

export const BD_DISTRICTS = [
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

export const CATEGORIES: Category[] = ['All', 'Crossbody & Top-Handle', 'Mini Saddle Bags'];

export const REAL_PRODUCTS: Product[] = [
  {
    id: 'prod-patchwork-bag',
    slug: 'two-tone-patchwork-crossbody-bag',
    name: 'Two-Tone Patchwork Crossbody & Top-Handle Bag',
    shortTagline: '4 Colors • Detachable Strap • 10% Off on Any 2+ Bags',
    category: 'Crossbody & Top-Handle',
    description:
      'Stylish Korean-inspired two-tone patchwork ladies’ bag crafted with textured suede-finish panels and smooth PU leather. Carry it by the top handle or wear it as an adjustable crossbody for university, office, or casual outings.',
    highlights: [
      'Two-tone PU leather & textured panel finish',
      'Top handle + adjustable long crossbody strap included',
      'Buy any 2+ bags together and get 10% instant combo discount',
      'Cash on Delivery available all over Bangladesh',
    ],
    image: '/images/bag_pw_brown.jpg',
    basePriceBdt: 650,
    compareAtBdt: 890,
    featured: true,
    badge: 'Buy 2 Get 10% Off',
    variants: [
      {
        id: 'var-pw-brown',
        label: 'Coffee Brown',
        colorHex: '#6b3e26',
        image: '/images/bag_pw_brown.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-PW-BRN',
      },
      {
        id: 'var-pw-black',
        label: 'Classic Black',
        colorHex: '#18181b',
        image: '/images/bag_pw_black.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-PW-BLK',
      },
      {
        id: 'var-pw-white',
        label: 'Cream White',
        colorHex: '#f5f2eb',
        image: '/images/bag_pw_white.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-PW-WHT',
      },
      {
        id: 'var-pw-blue',
        label: 'Dusty Sky Blue',
        colorHex: '#6c8ea4',
        image: '/images/bag_pw_blue.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-PW-BLU',
      },
    ],
  },
  {
    id: 'prod-furball-bag',
    slug: 'mini-saddle-bag-fur-ball-charm',
    name: 'Mini Saddle Crossbody Bag (with Fur Ball Charm)',
    shortTagline: '4 Colors • Free Fur Keychain • 10% Off on Any 2+ Bags',
    category: 'Mini Saddle Bags',
    description:
      'Chic rounded mini saddle bag with contrast piping, magnetic button flap, and an adorable detachable fluffy fur-ball charm. Compact yet roomy enough for your smartphone, wallet, keys, and lip gloss.',
    highlights: [
      'Includes detachable fluffy fur-ball keychain charm',
      'Smooth structured PU leather with contrast piping',
      'Buy any 2+ bags together and get 10% instant combo discount',
      '7-day easy replacement for manufacturing defects',
    ],
    image: '/images/bag_fb_khaki.jpg',
    basePriceBdt: 650,
    compareAtBdt: 850,
    featured: true,
    badge: 'Combo Offer',
    variants: [
      {
        id: 'var-fb-khaki',
        label: 'Khaki (with Fur Ball)',
        colorHex: '#c8b698',
        image: '/images/bag_fb_khaki.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-FB-KHK',
      },
      {
        id: 'var-fb-brown',
        label: 'Brown (with Fur Ball)',
        colorHex: '#5c3a21',
        image: '/images/bag_fb_khaki_alt.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-FB-BRN',
      },
      {
        id: 'var-fb-black',
        label: 'Black (with Fur Ball)',
        colorHex: '#18181b',
        image: '/images/bag_fb_khaki_alt.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-FB-BLK',
      },
      {
        id: 'var-fb-white',
        label: 'White (with Fur Ball)',
        colorHex: '#f5f5f4',
        image: '/images/bag_fb_khaki.jpg',
        priceBdt: 650,
        stock: 20,
        sku: 'TB-BAG-FB-WHT',
      },
    ],
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Do I need to pay any advance before delivery?',
    a: 'No! TREND BOX offers 100% Cash on Delivery (COD) all over Bangladesh. You pay the courier only when you receive your parcel.',
  },
  {
    q: 'How does the 10% Combo Discount work?',
    a: 'Add any 2 or more bags (same style or mixed colors) to your cart and a 10% discount is automatically applied on the product subtotal (৳1,300 → ৳1,170).',
  },
  {
    q: 'What are the delivery charges and delivery times?',
    a: 'Inside Dhaka City is ৳70 (24–48 hours), Dhaka Sub-Area is ৳100 (24–72 hours), and Outside Dhaka across all 64 districts is ৳130 (48–72 hours).',
  },
  {
    q: 'What if I receive a damaged or wrong color bag?',
    a: 'We provide a 7-day replacement guarantee for any manufacturing defect or wrong item. Contact us on WhatsApp (+880 1616-396889) with your Order ID and unboxing photo.',
  },
];
