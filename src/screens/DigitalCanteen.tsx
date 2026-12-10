import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShoppingCart,
  UtensilsCrossed,
} from 'lucide-react';
import {
  CANTEEN_CATEGORIES,
  DEFAULT_CANTEEN_DELIVERY_FEE,
  ORDER_STATUS_META,
  calculateCanteenTotals,
  filterCanteenItems,
  type CanteenCartEntry,
  type CanteenCategory,
  type CanteenMenuItem,
} from '@/features/matchday/matchdayUtils';
import { createOrder, subscribeToOrders, type Order } from '@/lib/db';
import { cn } from '@/shared/lib/utils';
import { useAppStore } from '@/shared/store/useAppStore';
import type { UserProfile } from '@/shared/types';

export const CANTEEN_MENU_ITEMS: readonly CanteenMenuItem[] = [
  {
    id: 1,
    name: 'Signature Matchday Burger',
    price: 24.0,
    category: 'Hot Food',
    img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&q=80&w=800',
    isLarge: true,
    prepWindow: '8–12 min prep (Sample)',
    dietaryTag: 'Chef Special',
  },
  {
    id: 2,
    name: 'Truffle Parm Fries',
    price: 8.5,
    category: 'Snacks',
    img: 'https://images.unsplash.com/photo-1534080564583-6be75777b70a?auto=format&fit=crop&q=80&w=800',
    isLarge: false,
    prepWindow: '4–6 min prep (Sample)',
    dietaryTag: 'Vegetarian',
  },
  {
    id: 3,
    name: 'Chilled Citrus Cooler',
    price: 9.0,
    category: 'Beverages',
    img: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&q=80&w=800',
    isLarge: false,
    prepWindow: '2 min pour (Sample)',
    dietaryTag: 'Zero Alcohol',
  },
  {
    id: 4,
    name: 'Artisan Pizza Slice',
    price: 11.0,
    category: 'Hot Food',
    img: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&q=80&w=800',
    isLarge: false,
    prepWindow: '5–8 min prep (Sample)',
    dietaryTag: 'Vegetarian',
  },
  {
    id: 5,
    name: 'Loaded Stadium Nachos',
    price: 14.0,
    category: 'Snacks',
    img: 'https://images.unsplash.com/photo-1513442542281-bfd850ec43b1?auto=format&fit=crop&q=80&w=800',
    isLarge: true,
    prepWindow: '5 min prep (Sample)',
    dietaryTag: 'Shareable',
  },
  {
    id: 6,
    name: 'Spiced Masala Lemonade',
    price: 6.5,
    category: 'Beverages',
    img: 'https://images.unsplash.com/photo-1523677011781-c91d1bbe2f9e?auto=format&fit=crop&q=80&w=800',
    isLarge: false,
    prepWindow: '2 min pour (Sample)',
    dietaryTag: 'Refreshing',
  },
];

interface DigitalCanteenProps {
  user?: UserProfile | null;
}

export default function DigitalCanteen({ user: propUser }: DigitalCanteenProps) {
  const storeUser = useAppStore((state) => state.user);
  const addToast = useAppStore((state) => state.addToast);
  const activeUser = propUser ?? storeUser;

  const [cart, setCart] = useState<CanteenCartEntry[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<CanteenCategory>('All');
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!activeUser?.uid) {
      setOrders([]);
      return;
    }
    const unsubscribe = subscribeToOrders(activeUser.uid, (data) => {
      setOrders(data);
    });
    return () => unsubscribe();
  }, [activeUser?.uid]);

  const filteredItems = useMemo(
    () =>
      filterCanteenItems(CANTEEN_MENU_ITEMS, {
        searchTerm,
        category: activeCategory,
      }),
    [searchTerm, activeCategory],
  );

  const totals = useMemo(
    () => calculateCanteenTotals(cart, CANTEEN_MENU_ITEMS, DEFAULT_CANTEEN_DELIVERY_FEE),
    [cart],
  );

  const updateQuantity = (id: number, delta: number) => {
    setOrderFeedback(null);
    setCart((current) => {
      const existing = current.find((item) => item.id === id);
      if (existing) {
        const nextQty = existing.quantity + delta;
        if (nextQty <= 0) {
          return current.filter((item) => item.id !== id);
        }
        return current.map((item) =>
          item.id === id ? { ...item, quantity: nextQty } : item,
        );
      }
      if (delta > 0) {
        return [...current, { id, quantity: 1 }];
      }
      return current;
    });
  };

  const handleCheckout = async () => {
    if (!activeUser?.uid) {
      setOrderFeedback({
        type: 'error',
        message: 'Sign in first to persist canteen orders to Firestore.',
      });
      return;
    }
    if (cart.length === 0) return;

    setIsProcessing(true);
    setOrderFeedback(null);

    try {
      await createOrder({
        userId: activeUser.uid,
        items: cart.map((entry) => {
          const menuItem = CANTEEN_MENU_ITEMS.find((item) => item.id === entry.id);
          return {
            itemId: menuItem?.id ?? entry.id,
            name: menuItem?.name ?? 'Menu Item',
            price: menuItem?.price ?? 0,
            quantity: entry.quantity,
          };
        }),
        total: totals.total,
        status: 'pending',
      });
      setCart([]);
      setOrderFeedback({
        type: 'success',
        message:
          'Order recorded in Firestore (/orders) with status "Pending Sync". Track fulfillment below.',
      });
      addToast({
        title: 'Canteen Order Submitted',
        message: 'Order persisted to Firestore pending preparation.',
        type: 'success',
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unable to submit order to Firestore right now.';
      setOrderFeedback({
        type: 'error',
        message,
      });
      addToast({
        title: 'Order Submission Failed',
        message,
        type: 'error',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 md:px-8 pt-6 pb-14 space-y-6">
      {/* Header Banner */}
      <section className="sx-surface rounded-3xl p-6 md:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300">
              Matchday Companion • Refreshments
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-amber-200">
              <Info className="w-3 h-3" aria-hidden="true" />
              Sample Menu • Orders Persist to Firestore (/orders)
            </span>
          </div>
          <h1 className="font-headline font-black text-3xl md:text-4xl uppercase tracking-tight text-white">
            Digital Canteen
          </h1>
          <p className="text-xs md:text-sm text-zinc-400 leading-relaxed flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-zinc-300">
              <MapPin className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              Sample Concourse Menu (No live POS payment processed)
            </span>
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full lg:w-80">
          <Search
            className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search canteen menu items"
            placeholder="Search menu items..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl bg-black/50 border border-white/10 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-cyan-400 outline-none"
          />
        </div>
      </section>

      {/* Category Filter Pills */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Menu categories"
      >
        {CANTEEN_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            aria-pressed={activeCategory === category}
            onClick={() => setActiveCategory(category)}
            className={cn(
              'px-4 py-2 rounded-full text-xs font-mono font-bold uppercase tracking-wider transition-colors border',
              activeCategory === category
                ? 'border-cyan-300 bg-cyan-400 text-black'
                : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white',
            )}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Menu Cards */}
        <section className="lg:col-span-8 space-y-6" aria-label="Menu catalog">
          {filteredItems.length === 0 ? (
            <div className="sx-surface rounded-3xl p-10 text-center space-y-3">
              <UtensilsCrossed className="w-8 h-8 text-zinc-500 mx-auto" aria-hidden="true" />
              <h2 className="font-headline font-bold text-lg text-white">
                No Menu Items Match Your Search
              </h2>
              <p className="text-xs text-zinc-400">
                Reset category filters or adjust your search term to see all sample items.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setActiveCategory('All');
                }}
                className="px-4 py-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs font-mono font-bold uppercase tracking-wider text-cyan-200"
              >
                Show Full Menu
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredItems.map((item) => {
                const qtyInCart =
                  cart.find((entry) => entry.id === item.id)?.quantity ?? 0;

                return (
                  <article
                    key={item.id}
                    className={cn(
                      'group relative rounded-3xl overflow-hidden sx-surface-interactive min-h-[235px] flex flex-col justify-end',
                      item.isLarge ? 'md:col-span-2' : 'md:col-span-1',
                    )}
                  >
                    <div className="absolute inset-0 z-0 bg-zinc-900">
                      <img
                        src={item.img}
                        alt={item.name}
                        className="w-full h-full object-cover opacity-55 group-hover:opacity-75 transition-opacity duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080b11] via-black/55 to-transparent" />
                    </div>

                    <div className="relative z-10 p-5 md:p-6 flex flex-col justify-between h-full gap-6">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <span className="rounded-full border border-white/15 bg-black/65 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-200 backdrop-blur-md">
                            {item.category}
                          </span>
                          {item.dietaryTag && (
                            <span className="rounded-full border border-white/10 bg-black/55 px-2.5 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur-md">
                              {item.dietaryTag}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          aria-label={`Add ${item.name} to order`}
                          className="w-10 h-10 rounded-full bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center text-white hover:bg-cyan-400 hover:text-black hover:border-cyan-300 transition-colors"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-end justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-headline font-black text-white">
                            {item.name}
                          </h2>
                          <p className="text-[11px] font-mono text-zinc-400 mt-0.5">
                            {item.prepWindow}
                            {qtyInCart > 0 ? ` • ${qtyInCart} in cart` : ''}
                          </p>
                        </div>

                        <div className="font-mono text-lg font-black text-white bg-black/75 border border-white/15 px-3.5 py-1.5 rounded-xl backdrop-blur-md shrink-0">
                          ${item.price.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Firestore Order History Panel */}
          <section className="sx-surface rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-cyan-300" aria-hidden="true" />
                <h2 className="font-headline font-bold text-base uppercase tracking-wide text-white">
                  Firestore Order History &amp; Fulfillment Status
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                {activeUser ? `${orders.length} order(s) synced` : 'Sign in required for sync'}
              </span>
            </div>

            {!activeUser ? (
              <p className="text-xs text-zinc-400">
                Sign in to view persisted canteen orders from Firestore.
              </p>
            ) : orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-6 text-center space-y-1">
                <p className="font-mono text-xs uppercase tracking-wider text-zinc-300">
                  No Canteen Orders Recorded Yet
                </p>
                <p className="text-xs text-zinc-500">
                  Submitted orders persist in Firestore (/orders) with status updates from staff operations.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order, idx) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending;
                  return (
                    <div
                      key={order.id ?? `order-${idx}`}
                      className="rounded-2xl border border-white/10 bg-black/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-white">
                            Order {order.id ? `#${order.id.slice(0, 8)}` : idx + 1}
                          </span>
                          <span
                            className={cn(
                              'rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider',
                              statusMeta.toneClass,
                            )}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 font-mono">
                          {order.items
                            .map((item) => `${item.quantity}× ${item.name}`)
                            .join(', ')}
                        </p>
                      </div>
                      <div className="font-mono text-sm font-bold text-cyan-300 shrink-0">
                        ${Number(order.total ?? 0).toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </section>

        {/* Right / Responsive Stacked Order & Checkout Panel */}
        <aside className="lg:col-span-4 sx-surface rounded-3xl p-6 space-y-5 lg:sticky lg:top-24">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <h2 className="text-lg font-headline font-black text-white flex items-center gap-2.5 uppercase">
              <ShoppingCart className="w-5 h-5 text-cyan-400" aria-hidden="true" /> Active Order
            </h2>
            <span className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-1 text-xs font-mono font-bold text-cyan-200">
              {totals.itemCount} ITEMS
            </span>
          </div>

          {orderFeedback && (
            <div
              role={orderFeedback.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'rounded-xl border p-3.5 flex items-start gap-2.5 text-xs',
                orderFeedback.type === 'error'
                  ? 'border-rose-400/40 bg-rose-950/30 text-rose-100'
                  : 'border-emerald-400/40 bg-emerald-950/30 text-emerald-100',
              )}
            >
              {orderFeedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{orderFeedback.message}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-white/15 bg-black/25 space-y-2">
              <ShoppingCart className="w-8 h-8 text-zinc-500 mx-auto" aria-hidden="true" />
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
                Your Order Is Empty
              </p>
              <p className="text-[11px] text-zinc-500">
                Add items from the sample concourse menu to test Firestore order persistence.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto no-scrollbar">
              {cart.map((entry) => {
                const item = CANTEEN_MENU_ITEMS.find((f) => f.id === entry.id);
                if (!item) return null;
                return (
                  <div
                    key={entry.id}
                    className="flex gap-3 items-center rounded-2xl border border-white/10 bg-black/40 p-3"
                  >
                    <img
                      src={item.img}
                      alt={item.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/10"
                    />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs font-bold text-white truncate">{item.name}</h3>
                      <p className="text-[11px] font-mono text-cyan-300 mt-0.5">
                        ${item.price.toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 bg-black/55 rounded-lg p-1 border border-white/10">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => updateQuantity(item.id, -1)}
                        className="w-6 h-6 rounded flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-5 text-center font-mono text-xs font-bold text-white">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => updateQuantity(item.id, 1)}
                        className="w-6 h-6 rounded flex items-center justify-center text-cyan-300 hover:bg-cyan-400 hover:text-black"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-white/10 pt-4 space-y-2.5 text-xs font-mono">
            <div className="flex justify-between text-zinc-400">
              <span>Subtotal</span>
              <span>${totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Sample Runner Fee</span>
              <span>${totals.deliveryFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-white text-base font-bold pt-2 border-t border-white/10">
              <span>Order Total</span>
              <span className="text-cyan-300">${totals.total.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                void handleCheckout();
              }}
              disabled={cart.length === 0 || isProcessing || !activeUser}
              className="w-full py-3.5 rounded-xl font-headline font-bold uppercase tracking-wider text-xs bg-gradient-to-r from-cyan-400 to-sky-500 text-black hover:brightness-110 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              {isProcessing ? 'Recording Order...' : 'Submit Firestore Order'}
            </button>
            <p className="text-[10px] font-mono text-zinc-500 text-center">
              Records an order document directly to Firestore without charging a card.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
