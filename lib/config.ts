// App-wide constants. Change APP_NAME here to rename the app everywhere.
export const APP_NAME = "OpsLedger";
export const APP_TAGLINE = "Daily operations for EcomAuto & EcomDigitz";

export type BrandId = "ecomauto" | "ecomdigitz";
export type PlatformId = "shopify" | "amazon" | "etsy" | "walmart" | "tiktok" | "ebay";
export type ModuleId = "listings" | "orders" | "replies" | "refunds";
export type Role = "developer" | "owner" | "admin" | "manager" | "team";

export const BRANDS: { id: BrandId; name: string; logo: string | null }[] = [
  { id: "ecomauto", name: "EcomAuto", logo: "/img/logo.png" },
  { id: "ecomdigitz", name: "EcomDigitz", logo: "/img/ecomdigitz.png" },
];

export const PLATFORMS: { id: PlatformId; name: string; img: string | null }[] = [
  { id: "shopify", name: "Shopify", img: "/img/shopify.png" },
  { id: "amazon", name: "Amazon", img: "/img/amazon.png" },
  { id: "etsy", name: "Etsy", img: null },
  { id: "walmart", name: "Walmart", img: "/img/walmart.png" },
  { id: "tiktok", name: "TikTok Shop", img: "/img/tiktok-shop.png" },
  { id: "ebay", name: "eBay", img: "/img/ebay.png" },
];

export const MODULES: Record<ModuleId, { name: string; unit: string }> = {
  listings: { name: "Listings", unit: "listed" },
  orders: { name: "Orders", unit: "orders" },
  replies: { name: "Buyer replies", unit: "replied" },
  refunds: { name: "Refunds", unit: "refunds" },
};
export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];

export const DELIVERY = ["Processing", "Shipped", "In transit", "Out for delivery", "Delivered", "Returned"] as const;
export const REFUND_STATUS = ["Requested", "Approved", "Refunded", "Rejected"] as const;
export const SOURCES = ["Amazon", "Walmart", "AliExpress", "Home Depot", "Target", "CJ Dropshipping", "eBay", "Zendrop"];
export const CLIENT_STATUS = { active: "Active", pending: "Pending setup", paused: "Paused" } as const;

export const ROLE_LABEL: Record<Role, string> = { developer: "Developer", owner: "Owner", admin: "Admin", manager: "Account Manager", team: "Team" };

/** "Client · Store", or just the client when no store name is saved yet. */
export const clientLabel = (c: { name: string; store: string }) => (c.store ? `${c.name} · ${c.store}` : c.name);

export const brandOf = (id: string) => BRANDS.find((b) => b.id === id);
export const platformOf = (id: string) => PLATFORMS.find((p) => p.id === id);
export const isModule = (m: string): m is ModuleId => m in MODULES;
