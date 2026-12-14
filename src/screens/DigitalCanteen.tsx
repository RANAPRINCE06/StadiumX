import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Compass,
  Info,
  MapPin,
  Minus,
  PackageCheck,
  Plus,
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
import {
  Button,
  EmptyState,
  FilterPillGroup,
  PageHeader,
  SearchField,
  StatusBadge,
  SurfaceCard,
} from '@/shared/components/ui';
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
  const setCurrentScreen = useAppStore((state) => state.setCurrentScreen);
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
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 space-y-6">
      <PageHeader
        eyebrow="Matchday Companion • Refreshments"
        title="Digital Canteen"
        description="Browse concourse food & beverage selections and track live order preparation status inside the stadium ecosystem."
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="warning" icon={<Info className="w-3 h-3" aria-hidden="true" />}>
              Sample Menu • Orders Persist to Firestore (/orders)
            </StatusBadge>
            <StatusBadge tone="neutral" icon={<MapPin className="w-3 h-3 text-[#00D9FF]" aria-hidden="true" />}>
              Sample Concourse Menu (No live POS payment processed)
            </StatusBadge>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentScreen('nav')}
              leftIcon={<Compass className="w-4 h-4 text-[#16C784]" aria-hidden="true" />}
            >
              Find Food Facilities
            </Button>
          </div>
        }
      />

      {/* Search & Category Strip */}
      <SurfaceCard
        tone="default"
        padding="sm"
        className="flex flex-col md:flex-row gap-3.5 md:items-center justify-between"
      >
        <FilterPillGroup
          ariaLabel="Menu categories"
          value={activeCategory}
          onChange={setActiveCategory}
          options={CANTEEN_CATEGORIES.map((category) => ({
            id: category,
            label: category,
          }))}
        />

        <SearchField
          id="canteen-menu-search"
          label="Search canteen menu items"
          placeholder="Search menu items..."
          value={searchTerm}
          onChange={setSearchTerm}
          className="md:w-72"
        />
      </SurfaceCard>

      {/* Main Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Menu Cards + Firestore Order History */}
        <section className="lg:col-span-8 space-y-6" aria-label="Menu catalog">
          {filteredItems.length === 0 ? (
            <EmptyState
              title="No Menu Items Match Your Search"
              description="Reset category filters or adjust your search term to see all sample items."
              icon={<UtensilsCrossed className="w-5 h-5" aria-hidden="true" />}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSearchTerm('');
                    setActiveCategory('All');
                  }}
                >
                  Show Full Menu
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredItems.map((item) => {
                const qtyInCart =
                  cart.find((entry) => entry.id === item.id)?.quantity ?? 0;

                return (
                  <SurfaceCard
                    key={item.id}
                    tone="interactive"
                    padding="none"
                    className={cn(
                      'group relative overflow-hidden min-h-[235px] flex flex-col justify-end',
                      item.isLarge ? 'md:col-span-2' : 'md:col-span-1',
                    )}
                  >
                    <div className="absolute inset-0 z-0 bg-surface-primary">
                      <img
                        src={item.img}
                        alt={item.name}
                        className="w-full h-full object-cover opacity-55 group-hover:opacity-75 transition-opacity duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/65 to-transparent" />
                    </div>

                    <div className="relative z-10 p-5 md:p-6 flex flex-col justify-between h-full gap-6">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge tone="info">{item.category}</StatusBadge>
                          {item.dietaryTag && (
                            <StatusBadge tone="neutral">{item.dietaryTag}</StatusBadge>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => updateQuantity(item.id, 1)}
                          aria-label={`Add ${item.name} to order`}
                          className="w-10 h-10 rounded-full bg-[#080D18]/80 backdrop-blur-md border border-[rgba(130,144,168,0.3)] flex items-center justify-center text-text-primary hover:bg-[#00D9FF] hover:text-[#080D18] hover:border-[#00D9FF] transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-end justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-headline font-bold text-text-primary">
                            {item.name}
                          </h2>
                          <p className="text-xs font-mono text-text-secondary mt-0.5">
                            {item.prepWindow}
                            {qtyInCart > 0 ? ` • ${qtyInCart} in cart` : ''}
                          </p>
                        </div>

                        <div className="font-mono text-lg font-bold text-text-primary bg-[#080D18]/85 border border-[rgba(130,144,168,0.28)] px-3.5 py-1.5 rounded-xl backdrop-blur-md shrink-0">
                          ${item.price.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}

          {/* Firestore Order History Panel */}
          <SurfaceCard tone="default" padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(130,144,168,0.16)] pb-3.5">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-[#00D9FF]" aria-hidden="true" />
                <h2 className="font-headline font-bold text-base text-text-primary">
                  Firestore Order History &amp; Fulfillment Status
                </h2>
              </div>
              <span className="font-mono text-xs text-text-secondary">
                {activeUser ? `${orders.length} order(s) synced` : 'Sign in required for sync'}
              </span>
            </div>

            {!activeUser ? (
              <p className="text-xs text-text-secondary">
                Sign in to view persisted canteen orders from Firestore.
              </p>
            ) : orders.length === 0 ? (
              <EmptyState
                title="No Canteen Orders Recorded Yet"
                description="Submitted orders persist in Firestore (/orders) with status updates from staff operations."
              />
            ) : (
              <div className="space-y-3">
                {orders.map((order, idx) => {
                  const statusMeta =
                    ORDER_STATUS_META[order.status] ?? ORDER_STATUS_META.pending;
                  return (
                    <div
                      key={order.id ?? `order-${idx}`}
                      className="rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-text-primary">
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
                        <p className="text-xs text-text-secondary font-mono">
                          {order.items
                            .map((item) => `${item.quantity}× ${item.name}`)
                            .join(', ')}
                        </p>
                      </div>
                      <div className="font-mono text-sm font-bold text-[#00D9FF] shrink-0">
                        ${Number(order.total ?? 0).toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>
        </section>

        {/* Right: Active Order Panel */}
        <SurfaceCard
          tone="elevated"
          padding="md"
          className="lg:col-span-4 space-y-5 lg:sticky lg:top-24"
        >
          <div className="flex items-center justify-between border-b border-[rgba(130,144,168,0.16)] pb-4">
            <h2 className="text-lg font-headline font-bold text-text-primary flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-[#00D9FF]" aria-hidden="true" />
              Active Order
            </h2>
            <StatusBadge tone="info">{totals.itemCount} ITEMS</StatusBadge>
          </div>

          {orderFeedback && (
            <div
              role={orderFeedback.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'rounded-xl border p-3.5 flex items-start gap-2.5 text-xs',
                orderFeedback.type === 'error'
                  ? 'border-[#FF5D73]/40 bg-[#FF5D73]/12 text-[#FFD7DD]'
                  : 'border-[#16C784]/40 bg-[#16C784]/12 text-[#D6FAEC]',
              )}
            >
              {orderFeedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[#FF5D73] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#16C784] shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{orderFeedback.message}</span>
            </div>
          )}

          {cart.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-[rgba(130,144,168,0.22)] bg-surface-primary/60 space-y-2">
              <ShoppingCart className="w-8 h-8 text-text-secondary mx-auto" aria-hidden="true" />
              <p className="font-headline text-sm font-semibold text-text-primary">
                Your Order Is Empty
              </p>
              <p className="text-xs text-text-secondary">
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
                    className="flex gap-3 items-center rounded-xl border border-[rgba(130,144,168,0.18)] bg-surface-primary/80 p-3"
                  >
                    <img
                      src={item.img}
                      alt={item.name}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[rgba(130,144,168,0.18)]"
                    />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-xs font-semibold text-text-primary truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs font-mono text-[#00D9FF] mt-0.5">
                        ${item.price.toFixed(2)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 bg-surface-secondary rounded-lg p-1 border border-[rgba(130,144,168,0.2)]">
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.name}`}
                        onClick={() => updateQuantity(item.id, -1)}
                        className="w-6 h-6 rounded flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-white/[0.08]"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-5 text-center font-mono text-xs font-bold text-text-primary">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase quantity of ${item.name}`}
                        onClick={() => updateQuantity(item.id, 1)}
                        className="w-6 h-6 rounded flex items-center justify-center text-[#00D9FF] hover:bg-[#00D9FF] hover:text-[#080D18]"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="border-t border-[rgba(130,144,168,0.16)] pt-4 space-y-2 text-xs font-mono">
            <div className="flex justify-between text-text-secondary">
              <span>Subtotal</span>
              <span>${totals.subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-text-secondary">
              <span>Sample Runner Fee</span>
              <span>${totals.deliveryFee.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-text-primary text-base font-bold pt-2 border-t border-[rgba(130,144,168,0.14)]">
              <span>Order Total</span>
              <span className="text-[#00D9FF]">${totals.total.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <Button
              variant="primary"
              size="md"
              fullWidth
              loading={isProcessing}
              disabled={cart.length === 0 || !activeUser}
              onClick={() => {
                void handleCheckout();
              }}
              leftIcon={<Clock className="w-4 h-4" aria-hidden="true" />}
            >
              {isProcessing ? 'Recording Order...' : 'Submit Firestore Order'}
            </Button>
            <p className="text-[11px] font-mono text-text-secondary text-center">
              Records an order document directly to Firestore without charging a card.
            </p>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
