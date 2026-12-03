export interface Doc { _id: string }

export interface Product extends Doc {
  name: string;
  price: number;
  quantity: number;
  discount?: number;
  cost?: number;
  images?: string[];
  productGroupId?: string;
  isMainProduct?: boolean;
  variantCount?: number;
  variants?: Record<string, object>;
  [key: string]: unknown;
}

export const ORDER_STATUSES = ["pending", "confirmed", "on the way", "delivered"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** The courier parcel of an order. "check": nobody knows whether Pathao made it; a manager must look. */
export interface Courier {
  state: "sending" | "check" | "sent";
  attempt: string;
  at: string;
  /** cash the courier was asked to collect */
  collect: number;
  sandbox: boolean;
  consignmentId?: string;
  status?: string;
  /** what Pathao charges the shop; no part of the order's own money */
  fee?: number;
  invoiceId?: string;
  statusAt?: string;
  reason?: string;
}

export interface Order extends Doc {
  /** advance already paid by the customer */
  paid?: number;
  courier?: Courier;
  /** consignment ids of parcels a manager said were cancelled when moving the order back */
  oldParcels?: string[];
  orderId: string;
  email: string;
  name: string;
  phone: string;
  address: string;
  deliveryFee: number;
  /** items after discount; stored on orders placed from now on */
  subtotal?: number;
  total?: number;
  status: OrderStatus;
  createdAt: string;
}

export interface OrderItem extends Doc {
  orderId: string;
  productId: string;
  name: string;
  price: number;
  discount?: number;
  orderedQuantity: number;
  images?: string[];
  code?: string;
  variantName?: string;
}

export interface User extends Doc { email: string; role?: string; name?: string; phone?: string; location?: string; image?: string }
export interface CartRow extends Doc { email: string; productId: string; quantity: number; code?: string; variantName?: string }
export interface Wish extends Doc { email: string; productId: string }
export interface TopSell extends Doc { name: string; typ: string }
export interface Review extends Doc { productId: string; email: string; rating: number; comment?: string; image?: string }

export interface Tables {
  products: Product;
  users: User;
  cart: CartRow;
  wish: Wish;
  orders: Order;
  parsesproducts: OrderItem;
  topsells: TopSell;
  reviews: Review;
  maincategories: Doc;
  categories: Doc;
  subcategories: Doc;
  banners: Doc;
  offertag: Doc;
}
export type Table = keyof Tables;

export interface AuthUser { email: string; uid: string }

declare global {
  namespace Express {
    interface Request { user?: AuthUser; isAdmin?: boolean }
  }
}
