// Firebase Types matching Delito data structure

export interface Vendor {
  vendorId: string;
  fullName: string;
  shopName: string;
  email: string;
  phoneNumber: string;
  profileImageUrl: string;
  address: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
  gstNumber: string;
  fssaiLicense: string;
  rating: number;
  totalOrders: number;
  isOnline: boolean;
  isVerified: boolean;
  hasCompletedSetup: boolean;
  cuisineTypes: string[];
  deliveryRadius: number;
  minimumOrderAmount: number;
  averageDeliveryTime: number;
  createdAt: string;
  updatedAt: string;
  isHidden?: boolean;
  // Verification fields
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  verificationNotes?: string;
  fssaiLicenseUrl?: string;
  gstDocumentUrl?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface DeliveryPerson {
  deliveryPersonId: string;
  email: string;
  fullName: string;
  phoneNumber: string;
  vehicleType: string;
  vehicleNumber: string;
  city: string;
  pincode: string;
  isOnline: boolean;
  isAvailable: boolean;
  isVerified: boolean;
  currentOrderId: string | null;
  currentLatitude: number;
  currentLongitude: number;
  rating: number;
  totalDeliveries: number;
  totalEarnings: number;
  createdAt: string;
  updatedAt: string;
  // Verification fields
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  verificationNotes?: string;
  driverLicenseUrl?: string;
  vehicleDocumentUrl?: string;
  profilePhotoUrl?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface MenuItem {
  itemId: string;
  vendorId: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  isVeg: boolean;
  isAvailable: boolean;
  preparationTime: number;
  rating: number;
  totalOrders: number;
  isBestSeller: boolean;
  discount: number;
  createdAt: string;
  updatedAt: string;
  // Verification fields
  isVerified?: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  verificationNotes?: string;
  verifiedAt?: string;
  verifiedBy?: string;
}

export interface Customer {
  customerId: string;
  fullName: string;
  email: string;
  phoneNumber: string;
  profileImageUrl: string;
  addresses: Address[];
  defaultAddressId: string;
  favoriteVendors: string[];
  totalOrders: number;
  createdAt: string;
  updatedAt: string;
}

export interface Address {
  addressId: string;
  label: string;
  fullAddress: string;
  landmark: string;
  city: string;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
}

export interface Order {
  orderId: string;
  vendorId: string;
  vendorName: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: OrderItem[];
  itemNames: string[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  status: OrderStatus;
  paymentMode: string;
  paymentStatus: string;
  deliveryAddress: string;
  deliveryInstructions: string;
  estimatedDeliveryTime: number;
  deliveryPersonId: string | null;
  deliveryPersonName: string;
  deliveryPersonPhone: string;
  vendorAddress: string;
  vendorLatitude: number;
  vendorLongitude: number;
  customerLatitude: number;
  customerLongitude: number;
  rating: number;
  ratingComment: string;
  isRated: boolean;
  createdAt: string;
  acceptedAt: string | null;
  preparingAt: string | null;
  preparedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
}

export interface OrderItem {
  itemId: string;
  name: string;
  price: number;
  quantity: number;
  specialInstructions: string;
}

/**
 * Raw orders.status values as the apps write them. For anything shown to a
 * person, derive the real stage with src/lib/order-stage.ts instead — the vendor
 * app writes Accepted/Prepared (never Preparing), and "Sent for delivery" means
 * the rider search started, not that the food left.
 */
export type OrderStatus =
  | 'Pending'
  | 'Accepted'
  | 'Declined'
  | 'Preparing'
  | 'Prepared'
  | 'Picked Up'
  | 'Sent for delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Cancelled by Admin'
  | 'Not Responded'
  | 'Expired';

export interface SpecialOffer {
  offerId: string;
  vendorId: string;
  title: string;
  description: string;
  imageUrl: string;
  promoCode: string;
  discountPercentage: number;
  isActive: boolean;
  validUntil: string;
  createdAt: string;
}

// Dashboard Stats
export interface DashboardStats {
  totalOrdersToday: number;
  totalRevenue: number;
  activeVendors: number;
  activeDelivery: number;
  pendingVendorVerifications: number;
  pendingDeliveryVerifications: number;
  pendingMenuVerifications: number;
  // Legacy stats object for backward compatibility
  stats?: {
    totalOrders: number;
    totalRevenue: number;
    activeVendors: number;
    activeDelivery: number;
    todayOrders: number;
    weeklyOrderTrend: { day: string; orders: number }[];
  };
  verification?: {
    pendingVendors: number;
    pendingDeliveryPersons: number;
  };
  // Comprehensive analytics
  platformEarnings?: {
    today: EarningsData;
    thisWeek: EarningsData;
    thisMonth: EarningsData;
    allTime: EarningsData;
  };
  ordersOverview?: {
    total: number;
    completed: number;
    pending: number;
    cancelled: number;
    avgOrderValue: number;
  };
  vendorStats?: {
    total: number;
    verified: number;
    suspended: number;
    online: number;
    topPerformers: TopPerformer[];
  };
  deliveryStats?: {
    total: number;
    verified: number;
    suspended: number;
    online: number;
    topPerformers: TopPerformer[];
  };
  customerMetrics?: {
    total: number;
    newThisMonth: number;
    activeThisMonth: number;
    activeLast30Days?: number;
    retentionRate: number;
    retentionBase?: number;
    retainedCustomers?: number;
  };
  revenueTrend?: { date: string; revenue: number; orders: number; platformEarnings: number }[];
}

export interface EarningsData {
  totalRevenue: number;
  platformEarnings: number;
  commission: number;
  gst: number;
  deliveryFees: number;
  orderCount: number;
}

export interface TopPerformer {
  id: string;
  name: string;
  totalOrders: number;
  revenue: number;
  rating: number;
}

// Verification Item for unified display
export interface VerificationItem {
  id: string;
  type: 'vendor' | 'delivery' | 'menu';
  name: string;
  imageUrl?: string;
  documentUrl?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedAt: string;
  details: Record<string, string | number | boolean>;
}

export interface MenuItemVariant {
  variantId: string;
  name: string;
  price: number;
  isDefault: boolean;
}

export interface MenuItemAddOn {
  addOnId: string;
  name: string;
  price: number;
  isVeg: boolean;
}

export interface MealCombo {
  comboId: string;
  name: string;
  description: string;
  extraPrice: number;
}

export interface AdminMenuItem {
  itemId: string;
  vendorId: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  isVeg: boolean;
  isAvailable: boolean;
  preparationTime: number;
  rating: number;
  totalOrders: number;
  isBestSeller: boolean;
  discount: number;
  subCategoryName: string;
  tags: string[];
  /** Admin "item mark": short note shown under the item name in the customer app (icon + text, no background). */
  itemMark?: string;
  /** Icon for the item mark — one of ITEM_MARK_ICONS keys (info, star, spicy, leaf, new, time). */
  itemMarkIcon?: string;
  variants: MenuItemVariant[];
  addOns: MenuItemAddOn[];
  mealCombos: MealCombo[];
  isVerified: boolean;
  verificationStatus: string;
  verificationNotes: string;
  adminApprovedPrice: number;
  adminNotes: string;
  rejectionReason: string;
  originalPrice: number;
  priceChangedByAdmin: boolean;
  createdAt: any;
  updatedAt: any;
}

export interface VendorCategory {
  categoryId: string;
  vendorId: string;
  name: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}
