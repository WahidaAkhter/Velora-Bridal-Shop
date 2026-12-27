import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCatalog, getCatalog } from '../services/catalogStore';
import { getProducts, isSupabaseConfigured } from '../services/productsService';
import { supabase } from '../lib/supabaseClient';
import {
  isAuthAvailable,
  signInUser,
  signInWithGoogle,
  signUpUser,
  signOutUser,
  fetchUserProfile,
  mergeWishlistOnAuth,
} from '../services/authService';
import { INITIAL_USER } from '../data/vouchers';
import { CURRENCIES, FREE_SHIPPING_THRESHOLD, TAX_RATE } from '../data/channels';
import { routeFor, viewFor, accountTabFor, productFor, toProductSlug } from '../routes/routeMap';
import {
  unwrap,
  rpc,
  feedback,
  orderView,
  fittingView,
  addressView,
  ownerRows,
  persist,
  readSection,
  checkout,
  forgetCheckoutAttempts,
  startCardPayment,
} from '../services/boutique';

import { AppContext } from './useApp';

const LEGACY_DEFAULT_WISHLIST = ['prod-1', 'prod-2'];
const WISHLIST_TOUCHED_KEY = 'velora_wishlist_touched';
const WISHLIST_STORAGE_KEY = 'aura_wishlist';
const WISHLIST_PICKS_KEY = 'velora_wishlist_picks';

const loadJSON = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

// Sanitizes wishlist IDs to keep only valid, unique IDs that actually exist in the catalog
const sanitizeWishlistIds = (rawIds, catalogList = getCatalog()) => {
  if (!Array.isArray(rawIds)) return [];
  if (!Array.isArray(catalogList) || catalogList.length === 0) return [];
  const validIdSet = new Set(catalogList.filter((p) => p && p.id).map((p) => p.id));
  const seen = new Set();
  const clean = [];
  for (const id of rawIds) {
    if (typeof id === 'string' && validIdSet.has(id) && !seen.has(id)) {
      seen.add(id);
      clean.push(id);
    }
  }
  return clean;
};

// Records user wishlist toggle history in localStorage
const recordWishlistPick = (productId, isAdding) => {
  if (typeof window === 'undefined' || !productId) return;
  try {
    const raw = localStorage.getItem(WISHLIST_PICKS_KEY);
    let picks = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) picks = parsed;
    }
    if (isAdding) {
      if (!picks.includes(productId)) {
        picks.push(productId);
      }
    } else {
      picks = picks.filter((id) => id !== productId);
    }
    localStorage.setItem(WISHLIST_PICKS_KEY, JSON.stringify(picks));
  } catch {
    // ignore
  }
};

// Checks if an array consists only of legacy default IDs (e.g. ['prod-1'], ['prod-2'], ['prod-1', 'prod-2'])
const isLegacyDefaultWishlist = (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) return false;
  return ids.every((id) => LEGACY_DEFAULT_WISHLIST.includes(id));
};

// Initializes the wishlist state with safe cleanup of legacy default gowns
const getInitialWishlist = () => {
  if (typeof window === 'undefined') return [];
  try {
    const rawSaved = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!rawSaved) return [];

    const parsed = JSON.parse(rawSaved);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];

    // If localStorage holds only legacy default items ('prod-1', 'prod-2'), clear it
    if (isLegacyDefaultWishlist(parsed)) {
      localStorage.removeItem(WISHLIST_STORAGE_KEY);
      return [];
    }

    // For a guest (not logged in), ensure items were actually picked via velora_wishlist_picks
    const loggedIn = localStorage.getItem('velora_logged_in') === 'true';
    if (!loggedIn) {
      const rawPicks = localStorage.getItem(WISHLIST_PICKS_KEY);
      let picks = [];
      if (rawPicks) {
        try {
          const parsedPicks = JSON.parse(rawPicks);
          if (Array.isArray(parsedPicks)) picks = parsedPicks;
        } catch {
          picks = [];
        }
      }
      // If guest has no recorded picks in this browser, start at 0 and clear storage
      if (picks.length === 0) {
        localStorage.removeItem(WISHLIST_STORAGE_KEY);
        return [];
      }
      // If guest has picks, return only those picks
      const validPicks = parsed.filter((id) => picks.includes(id));
      if (validPicks.length === 0) {
        localStorage.removeItem(WISHLIST_STORAGE_KEY);
        return [];
      }
      return sanitizeWishlistIds(validPicks);
    }

    return sanitizeWishlistIds(parsed);
  } catch {
    return [];
  }
};

// Detects legacy hardcoded default cart items (LISSY and WARD from template seed)
const isLegacyDefaultCart = (items) => {
  if (!Array.isArray(items) || items.length === 0) return false;
  return items.every(
    (i) =>
      (i?.id === 'cart-1' && i?.productId === 'prod-1') || (i?.id === 'cart-2' && i?.productId === 'prod-3'),
  );
};

// Initializes the cart with clean empty bag fallback and legacy cleanup
const getInitialCart = () => {
  if (typeof window === 'undefined') return [];
  try {
    const rawSaved = localStorage.getItem('aura_cart');
    if (!rawSaved) return [];
    const parsed = JSON.parse(rawSaved);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    if (isLegacyDefaultCart(parsed)) {
      localStorage.removeItem('aura_cart');
      return [];
    }
    return parsed;
  } catch {
    return [];
  }
};

export const AppProvider = ({ children }) => {
  // Catalog store subscription & Supabase loading
  const catalog = useCatalog();
  const [isProductsLoading, setIsProductsLoading] = useState(isSupabaseConfigured);
  const [productsError, setProductsError] = useState(null);

  const catalogLoad = useRef(null);
  const fetchCatalog = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    try {
      catalogLoad.current = getProducts();
      const res = await catalogLoad.current;
      if (!res.success && res.error) {
        setProductsError(res.error);
      }
    } catch (err) {
      setProductsError(err);
    } finally {
      setIsProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const loadProducts = useCallback(() => {
    if (!isSupabaseConfigured) return;
    setIsProductsLoading(true);
    setProductsError(null);
    return fetchCatalog();
  }, [fetchCatalog]);

  // Theme — VELORA is an editorial bridal luxury storefront (Light Palette)
  const [isDark, setIsDark] = useState(() => {
    const saved = localStorage.getItem('aura_theme');
    if (saved === 'dark') {
      localStorage.setItem('aura_theme', 'light');
    }
    return false;
  });

  // Channel / currency
  const [currencyCode, setCurrencyCode] = useState(() => localStorage.getItem('aura_currency') || 'USD');
  const currency = CURRENCIES.find((c) => c.code === currencyCode) || CURRENCIES[0];

  const location = useLocation();
  const navigate = useNavigate();

  // Track visited routes for reliable in-app Previous button navigation
  const navStackRef = useRef([`${location.pathname}${location.search}`]);
  useEffect(() => {
    const full = `${location.pathname}${location.search}`;
    const stack = navStackRef.current;
    if (stack[stack.length - 1] !== full) {
      stack.push(full);
      if (stack.length > 30) stack.shift();
    }
  }, [location.pathname, location.search]);

  const goBack = useCallback(
    (fallbackPath = '/') => {
      if (
        navStackRef.current.length > 1 ||
        (typeof window !== 'undefined' && (window.history.state?.idx ?? 0) > 0)
      ) {
        navigate(-1);
      } else {
        navigate(fallbackPath || '/');
      }
    },
    [navigate],
  );

  // Navigation: derived from current location via viewFor
  const currentView = viewFor(location.pathname, location.search);
  const pathAccountTab = accountTabFor(location.pathname);
  const [internalAccountTab, setInternalAccountTab] = useState('overview');
  const accountTab = pathAccountTab || internalAccountTab;

  const setCurrentView = useCallback(
    (view) => {
      navigate(routeFor(view));
    },
    [navigate],
  );

  const setAccountTab = useCallback(
    (tab) => {
      setInternalAccountTab(tab);
      navigate(routeFor('account', { accountTab: tab }));
    },
    [navigate],
  );

  // Filters
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [priceRange, setPriceRange] = useState([0, 10000]);
  const [sortBy, setSortBy] = useState('featured');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minRating, setMinRating] = useState(0);

  // Product detail page resolution
  const routeProduct = productFor(location.pathname);
  const stateProduct = currentView === 'product-detail' ? location.state?.product || null : null;
  const [internalSelectedProduct, setInternalSelectedProduct] = useState(null);
  const selectedProduct =
    routeProduct || stateProduct || (currentView === 'product-detail' ? internalSelectedProduct : null);

  const setSelectedProduct = useCallback(
    (product) => {
      if (product) {
        setInternalSelectedProduct(product);
        const slug = toProductSlug(product);
        const target = slug ? `/dresses/${slug}` : '/dresses';
        navigate(target, { state: { fromInternal: true, product } });
      } else {
        setInternalSelectedProduct(null);
        if (location.pathname.startsWith('/dresses/') && location.pathname !== '/dresses') {
          goBack('/dresses');
        }
      }
    },
    [location.pathname, navigate, goBack],
  );
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('modal') === 'appointment';
    }
    return false;
  });
  const [activeWeddingDressOption, setActiveWeddingDressOption] = useState(null);

  // Recently viewed (product ids, newest first)
  const [recentlyViewed, setRecentlyViewed] = useState(() => loadJSON('aura_recent', []));

  // Cart
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [cartRows, setCartItems] = useState(getInitialCart);
  const cartItems = useMemo(() =>
    cartRows.map((row) => {
        const product = catalog.find((p) => p.id === row.productId);
        const variant = product?.variants?.find((v) => v.id === row.variant?.id);
        return variant ? { ...row, product, variant } : row;
      }), [cartRows, catalog]);

  const [savedWishlist, setWishlist] = useState(getInitialWishlist);
  const wishlist = useMemo(() => sanitizeWishlistIds(savedWishlist, catalog), [savedWishlist, catalog]);
  const wishlistRef = useRef(wishlist);
  useEffect(() => {
    wishlistRef.current = wishlist;
  }, [wishlist]);

  // Discounts
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [appliedGiftCard, setAppliedGiftCard] = useState(null); // gift card code
  const [shippingMethod, setShippingMethod] = useState({
    id: 'std',
    name: 'Standard Express Shipping',
    time: '2 - 4 Business Days',
    cost: 5.0,
  });

  const [user, setUser] = useState(INITIAL_USER);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [cartOwner, setCartOwner] = useState(null);
  const [restoringBag, setRestoringBag] = useState(Boolean(supabase));
  const identity = useRef(null);

  const [tier, setTier] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      const logged = loadJSON('velora_logged_in', false);
      const path = window.location.pathname;
      return !logged && (path === '/account' || path.startsWith('/account/'));
    }
    return false;
  });
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register' | 'forgot'

  const setAuthTarget = useCallback((path) => {
    try {
      if (path) sessionStorage.setItem('velora_auth_target', path);
      else sessionStorage.removeItem('velora_auth_target');
    } catch {
      // ignore
    }
  }, []);

  // 1. Redirect /account directly to the first tab /account/overview
  useEffect(() => {
    if (location.pathname === '/account' || location.pathname === '/account/') {
      navigate('/account/overview', { replace: true });
    }
  }, [location.pathname, navigate]);

  // Custom Product Reviews State
  const [customReviews, setCustomReviews] = useState({});

  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => setToast((prev) => (prev?.id === id ? null : prev)), 3200);
  }, []);

  // Persistence
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    localStorage.setItem('aura_theme', isDark ? 'dark' : 'light');
  }, [isDark]);
  useEffect(() => localStorage.setItem('aura_currency', currencyCode), [currencyCode]);
  useEffect(() => {
    if (cartOwner && cartOwner === user.id) {
      localStorage.removeItem('aura_cart');
      persist(
        cartOwner,
        'cart',
        cartItems.map(({ productId, variant, quantity, id }) => ({
          productId,
          variantId: variant.id,
          quantity,
          id,
        })),
      ).catch(() => showToast('Bag changes could not sync.', 'error'));
    } else if (!user.id) {
      if (cartItems.length) localStorage.setItem('aura_cart', JSON.stringify(cartItems));
      else localStorage.removeItem('aura_cart');
    }
  }, [cartItems, cartOwner, user.id, showToast]);
  useEffect(() => {
    const toSave = wishlist;
    if (toSave.length === 0 && !isLoggedIn) {
      localStorage.removeItem(WISHLIST_STORAGE_KEY);
    } else {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(toSave));
    }
  }, [wishlist, catalog, isLoggedIn]);
  useEffect(() => {
    localStorage.removeItem('aura_user');
  }, []);
  useEffect(() => localStorage.setItem('aura_recent', JSON.stringify(recentlyViewed)), [recentlyViewed]);

  // Track recently viewed whenever a product is opened
  const openedId = (selectedProduct || quickViewProduct)?.id;
  if (openedId && recentlyViewed[0] !== openedId) {
    setRecentlyViewed([openedId, ...recentlyViewed.filter(id => id !== openedId)].slice(0, 8));
  }

  const toggleTheme = () => setIsDark((prev) => !prev);

  // Price formatting in the active channel currency (input is always USD)
  const formatPrice = useCallback(
    (usdAmount) => {
      const value = (usdAmount || 0) * currency.rate;
      return new Intl.NumberFormat(currency.locale, {
        style: 'currency',
        currency: currency.code,
        maximumFractionDigits: currency.code === 'BDT' ? 0 : 2,
      }).format(value);
    },
    [currency],
  );

  // Cart helpers
  const addToCart = (product, variant = null, quantity = 1) => {
    const defaultVariant = {
      id: `${product.id}-default`,
      name: 'Standard Atelier Sizing',
      price: product.price || 0,
      stock: product.stock ?? 10,
    };
    const selectedVar =
      variant || (product.variants && product.variants.length > 0 ? product.variants[0] : defaultVariant);
    const existing = cartItems.find(
      (i) => i.productId === product.id && i.variant?.id === selectedVar.id,
    );
    if ((existing?.quantity || 0) + quantity > (selectedVar.stock ?? Infinity))
      return showToast('No more stock for this option.', 'warning');
    if (existing) {
      setCartItems((prev) =>
        prev.map((i) => (i.id === existing.id ? { ...i, quantity: i.quantity + quantity } : i)),
      );
    } else {
      setCartItems((prev) => [
        ...prev,
        {
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          productId: product.id,
          product,
          variant: selectedVar,
          quantity,
        },
      ]);
    }
    showToast(`Added "${product.name}" to cart!`);
    setIsCartOpen(true);
  };

  const removeFromCart = (cartItemId) => {
    setCartItems((prev) => prev.filter((i) => i.id !== cartItemId));
    showToast('Item removed from cart', 'info');
  };

  const updateCartQuantity = (cartItemId, newQty) => {
    if (newQty <= 0) return removeFromCart(cartItemId);
    setCartItems((prev) => prev.map((i) => (i.id === cartItemId ? { ...i, quantity: newQty } : i)));
  };

  const clearCart = () => {
    setCartItems([]);
    setAppliedVoucher(null);
    setAppliedGiftCard(null);
  };

  const toggleWishlist = (productId) => {
    const item = catalog.find((p) => p.id === productId);
    if (!item) return;

    try {
      localStorage.setItem(WISHLIST_TOUCHED_KEY, 'true');
    } catch {
      // ignore
    }

    const isAdding = !wishlist.includes(productId);
    if (!user.id) recordWishlistPick(productId, isAdding);

    if (!isAdding) {
      setWishlist((prev) => prev.filter((id) => id !== productId));
      showToast('Removed from wishlist', 'info');
      if (supabase && user?.id) {
        unwrap(supabase.from('wishlists').delete().eq('user_id', user.id).eq('product_id', productId)).catch(
          () => {
            setWishlist(wishlist);
            showToast('Wishlist change failed. Please retry.', 'error');
          },
        );
      }
    } else {
      setWishlist((prev) => sanitizeWishlistIds([...prev, productId]));
      showToast(`Saved "${item.name}" to wishlist`);
      if (supabase && user?.id) {
        unwrap(
          supabase
            .from('wishlists')
            .upsert(
              { user_id: user.id, product_id: productId },
              { onConflict: 'user_id, product_id', ignoreDuplicates: true },
            ),
        ).catch(() => {
          setWishlist(wishlist);
          showToast('Wishlist change failed. Please retry.', 'error');
        });
      }
    }
  };

  // ---- Pricing pipeline (all USD) ----
  const getCartSubtotal = () => cartItems.reduce((acc, i) => acc + i.variant.price * i.quantity, 0);

  const getShippingCost = () => {
    if (cartItems.length === 0) return 0;
    if (appliedVoucher?.type === 'shipping' && getCartSubtotal() >= appliedVoucher.minSpend) return 0;
    if (shippingMethod.id === 'std' && getCartSubtotal() >= FREE_SHIPPING_THRESHOLD) return 0;
    return shippingMethod.cost;
  };

  const getVoucherDiscount = () => {
    if (!appliedVoucher || getCartSubtotal() < appliedVoucher.minSpend) return 0;
    const subtotal = getCartSubtotal();
    if (appliedVoucher.type === 'percentage') return Math.round(subtotal * appliedVoucher.value + 1e-7) / 100;
    if (appliedVoucher.type === 'fixed') return Math.min(subtotal, appliedVoucher.value);
    return 0; // shipping vouchers are handled in getShippingCost
  };

  const getTax = () =>
    Math.round(Math.max(0, getCartSubtotal() - getVoucherDiscount()) * TAX_RATE * 100 + 1e-7) / 100;

  const getTotalBeforeGiftCard = () =>
    Math.max(0, getCartSubtotal() - getVoucherDiscount() + getShippingCost() + getTax());

  const getGiftCardCredit = () => {
    if (isSupabaseConfigured) return 0;
    if (!appliedGiftCard) return 0;
    const card = (user?.giftCards || []).find((g) => g.code === appliedGiftCard);
    if (!card) return 0;
    return Math.min(card.currentBalance, getTotalBeforeGiftCard());
  };

  const getCartTotal = () => Math.max(0, getTotalBeforeGiftCard() - getGiftCardCredit());

  // Vouchers
  const applyVoucherCode = async (code) => {
    let voucher;
    try {
      voucher = await rpc('voucher_preview', { input_code: code });
    } catch (e) {
      return { success: false, message: feedback(e) };
    }
    if (!voucher) return { success: false, message: 'Invalid promo code' };
    if (voucher.minSpend && getCartSubtotal() < voucher.minSpend) {
      const msg = `Minimum spend of ${formatPrice(voucher.minSpend)} required for ${voucher.code}`;
      showToast(msg, 'warning');
      return { success: false, message: msg };
    }
    setAppliedVoucher(voucher);
    showToast(`Voucher "${voucher.code}" applied!`);
    return { success: true, message: 'Voucher applied successfully!' };
  };

  const removeVoucher = () => {
    setAppliedVoucher(null);
    showToast('Voucher removed', 'info');
  };

  // Gift cards
  const applyGiftCard = (code) => {
    if (isSupabaseConfigured) {
      const msg = 'Gift card redemption is temporarily disabled during backend upgrade.';
      showToast(msg, 'warning');
      return { success: false, message: msg };
    }
    const card = (user?.giftCards || []).find((g) => g.code === code.trim().toUpperCase());
    if (!card) return { success: false, message: 'Gift card not found on your account' };
    if (card.currentBalance <= 0)
      return { success: false, message: 'This gift card has no remaining balance' };
    setAppliedGiftCard(card.code);
    showToast(`Gift card ${card.code} applied`);
    return { success: true };
  };
  const removeGiftCard = () => setAppliedGiftCard(null);

  const perform = async (operation, message) => {
    try {
      await operation();
      showToast(message);
      return true;
    } catch (e) {
      showToast(feedback(e), 'error');
      return false;
    }
  };
  const patchAccount = (id, fields) => setUser((prev) => (prev.id === id ? { ...prev, ...fields } : prev));
  const refreshOrders = async (id) =>
    patchAccount(id, { orders: (await ownerRows('orders', id, '*,order_items(*)')).map(orderView) });
  const refreshFittings = async (id) =>
    patchAccount(id, { appointments: (await ownerRows('appointments', id)).map(fittingView) });
  const refreshAddresses = async (id) =>
    patchAccount(id, { addresses: (await ownerRows('addresses', id)).map(addressView) });
  const saveAddress = (aid, details, remove_entry = false) =>
    perform(
      async () => {
        await rpc('save_address', { aid, details, remove_entry });
        await refreshAddresses(user.id);
      },
      remove_entry ? 'Address removed' : 'Address saved',
    );
  const addAddress = (details) => saveAddress(null, details);
  const updateAddress = (id, details) => saveAddress(id, details);
  const deleteAddress = (id) => saveAddress(id, {}, true);
  const setDefaultAddress = (id) =>
    saveAddress(id, { ...user.addresses.find((a) => a.id === id), isDefault: true });
  const saveProfile = (name, phone) =>
    perform(async () => {
      await unwrap(
        supabase.from('profiles').update({ full_name: name, phone }).eq('id', user.id).select('id').single(),
      );
      patchAccount(user.id, { name, phone });
    }, 'Profile updated');
  const addAppointment = async (details) => {
    const id = await rpc('book_fitting', { day: details.appointmentDate, slot: details.timeSlot, details });
    if (user.id)
      refreshFittings(user.id).catch(() => showToast('Refresh your account for the new booking.', 'info'));
    return id;
  };
  const cancelAppointment = (aid) =>
    perform(async () => {
      await rpc('close_fitting', { aid, outcome: 'Cancelled' });
      await refreshFittings(user.id);
    }, 'Reservation cancelled');
  const changeOrder = (oid, action) =>
    perform(async () => {
      await rpc('manage_order', { oid, action });
      await refreshOrders(user.id);
      loadProducts();
    }, 'Order updated');
  // Synchronizes authenticated Supabase user & public.profiles row with context
  const syncUserSession = useCallback(async (authUser) => {
    if (!authUser || identity.current === authUser.id) return;
    const id = authUser.id;
    identity.current = id;
    const profile = await fetchUserProfile(id);
    if (identity.current !== id) return;
    setUser({
      ...INITIAL_USER,
      id,
      name: profile?.full_name || authUser.user_metadata?.full_name || authUser.email?.split('@')[0],
      phone: profile?.phone || '',
      email: authUser.email,
      role: profile?.role || 'customer',
    });
    Promise.all([refreshOrders(id), refreshFittings(id), refreshAddresses(id)]).catch(() =>
      showToast('Some account details could not load. Refresh to retry.', 'warning'),
    );
    Promise.all([readSection(id, 'cart'), catalogLoad.current])
      .then(([rows, loaded]) => {
        if (!loaded?.fromDb) throw Error('No inventory');
        if (identity.current !== id) return;
        setCartItems((current) => {
          const merged = [...current];
          for (const row of rows || []) {
            const product = getCatalog().find((p) => p.id === row.productId);
            const variant = product?.variants?.find((v) => v.id === row.variantId);
            if (variant && !merged.some((i) => i.variant.id === variant.id))
              merged.push({ ...row, product, variant });
          }
          return merged;
        });
        setCartOwner(id);
      })
      .catch(() => showToast('Saved bag unavailable. Sync paused.', 'warning'))
      .finally(() => {
        if (identity.current === id) setRestoringBag(false);
      });
    setIsLoggedIn(true);
    localStorage.setItem('velora_logged_in', 'true');

    // Merge any local picks and hydrate account wishlist from Supabase
    try {
      const mergedWishlist = await mergeWishlistOnAuth(authUser.id, wishlistRef.current);
      if (identity.current === id && Array.isArray(mergedWishlist)) {
        setWishlist(sanitizeWishlistIds(mergedWishlist));
      }
    } catch (err) {
      console.warn('[VELORA Auth] Wishlist sync error:', err);
    }

    // Hydrate member tier in memory from Supabase (never localStorage)
    if (isSupabaseConfigured && supabase) {
      try {
        const { data: tierData, error: tierError } = await supabase.rpc('get_my_tier');
        if (identity.current !== id) return;
        if (!tierError && tierData) {
          setTier(tierData);
        } else {
          setTier(null);
        }
      } catch (err) {
        console.warn('[VELORA Auth] Tier fetch error:', err);
        setTier(null);
      }
    }
  }, [showToast]);

  const goAfterAuth = React.useEffectEvent(destination => navigate(destination));

  // Listen to Supabase Auth State changes & restore session on page load
  useEffect(() => {
    if (!supabase) return;

    let isMounted = true;

    // 1. Restore active session on load
    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!isMounted) return;
        if (session?.user) {
          await syncUserSession(session.user);
        } else {
          setRestoringBag(false);
          setIsLoggedIn(false);
          localStorage.removeItem('velora_logged_in');
        }
      })
      .catch((err) => {
        setRestoringBag(false);
        console.warn('[VELORA Auth] Error restoring session:', err);
      });

    // 2. Subscribe to auth state updates
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      if (event === 'SIGNED_IN' || event === 'USER_UPDATED' || event === 'TOKEN_REFRESHED') {
        if (session?.user) {
          setTimeout(async () => {
            const current = await supabase.auth.getSession();
            if (isMounted && current.data.session?.user.id === session.user.id) syncUserSession(session.user);
          }, 0);

          // Return trip from a Google OAuth redirect: close the modal, honour the pending destination
          try {
            const oauthDest = sessionStorage.getItem('velora_oauth_target');
            if (oauthDest) {
              sessionStorage.removeItem('velora_oauth_target');
              sessionStorage.removeItem('velora_auth_target');
              setIsAuthModalOpen(false);
              goAfterAuth(oauthDest);
            }
          } catch {
            // ignore
          }
        }
      } else if (event === 'SIGNED_OUT') {
        identity.current = null;
        setRestoringBag(false);
        setCartOwner(null);
        setSelectedOrderDetails(null);
        setIsLoggedIn(false);
        setTier(null);
        setUser(INITIAL_USER);
        setWishlist([]);
        setCartItems([]);
        setAppliedVoucher(null);
        setAppliedGiftCard(null);
        localStorage.removeItem('velora_logged_in');
        localStorage.removeItem('aura_user');
        localStorage.removeItem(WISHLIST_STORAGE_KEY);
        localStorage.removeItem(WISHLIST_PICKS_KEY);
        localStorage.removeItem('aura_cart');
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, [syncUserSession]);

  // Authentication Helpers using Supabase Auth
  const loginUser = async (email, password) => {
    if (!isAuthAvailable) {
      showToast('Accounts are temporarily unavailable.', 'error');
      return { success: false, message: 'Accounts are temporarily unavailable.' };
    }

    const res = await signInUser({ email, password });
    if (!res.success) {
      return res;
    }

    const authUser = res.user;
    await syncUserSession(authUser);

    showToast(
      `Welcome back, ${authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'VIP Bride'}!`,
    );
    setIsAuthModalOpen(false);

    let dest = null;
    try {
      dest = sessionStorage.getItem('velora_auth_target');
      sessionStorage.removeItem('velora_auth_target');
    } catch {
      // ignore
    }
    if (dest) navigate(dest);
    return { success: true };
  };

  const loginWithGoogle = async () => {
    if (!isAuthAvailable) {
      showToast('Accounts are temporarily unavailable.', 'error');
      return { success: false, message: 'Accounts are temporarily unavailable.' };
    }

    // Preserve the destination the guest was heading to before the OAuth redirect
    try {
      const dest = sessionStorage.getItem('velora_auth_target');
      if (dest) sessionStorage.setItem('velora_oauth_target', dest);
    } catch {
      // ignore
    }

    const res = await signInWithGoogle(typeof window !== 'undefined' ? window.location.origin : undefined);
    if (!res.success) {
      showToast(res.message || 'Google sign-in is unavailable right now.', 'error');
    }
    return res;
  };

  const registerUser = async ({ name, email, password, phone }) => {
    if (!isAuthAvailable) {
      showToast('Accounts are temporarily unavailable.', 'error');
      return { success: false, message: 'Accounts are temporarily unavailable.' };
    }

    // Signup sends ONLY full_name and phone in options.data
    const res = await signUpUser({ email, password, fullName: name, phone });
    if (!res.success) {
      return res;
    }

    const authUser = res.user;
    if (!res.session) {
      showToast('Check your email to confirm your account.', 'info');
      setIsAuthModalOpen(false);
      return { success: true };
    }
    if (authUser) {
      await syncUserSession(authUser);
    }

    showToast(`Welcome to VELORA, ${name.trim()}! Your VIP account is ready.`);
    setIsAuthModalOpen(false);

    let dest = null;
    try {
      dest = sessionStorage.getItem('velora_auth_target');
      sessionStorage.removeItem('velora_auth_target');
    } catch {
      // ignore
    }
    if (dest) navigate(dest);
    return { success: true };
  };

  const logoutUser = async () => {
    await signOutUser();
    setUser(INITIAL_USER);
    setIsLoggedIn(false);
    setTier(null);
    setWishlist([]);
    setCartItems([]);
    setAppliedVoucher(null);
    setAppliedGiftCard(null);
    localStorage.removeItem('velora_logged_in');
    localStorage.removeItem('aura_user');
    localStorage.removeItem(WISHLIST_STORAGE_KEY);
    localStorage.removeItem(WISHLIST_PICKS_KEY);
    localStorage.removeItem('aura_cart');
    showToast('Signed out of VELORA account', 'info');
  };

  useEffect(() => {
    if (!supabase) return;
    unwrap(
      supabase
        .from('product_reviews')
        .select('id,product_id,author,rating,title,comment,created_at')
        .eq('approved', true)
        .order('created_at', { ascending: false }),
    )
      .then((rows) => {
        const groups = Object.create(null);
        for (const row of rows)
          (groups[row.product_id] ??= []).push({
            ...row,
            name: row.author,
            date: row.created_at.slice(0, 10),
            verified: false,
          });
        setCustomReviews(groups);
      })
      .catch(() => {});
  }, [currentView]);
  const addProductReview = (product_id, { author, rating, comment }) => {
    if (!user.id) {
      setIsAuthModalOpen(true);
      return false;
    }
    return perform(
      () => unwrap(supabase.from('product_reviews').insert({ product_id, author, rating, comment })),
      'Thank you. Your review is awaiting approval.',
    );
  };
  const finishOrder = (order) => {
    if (user.id)
      setUser((prev) =>
        prev.id === user.id
          ? { ...prev, orders: [order, ...prev.orders.filter((o) => o.id !== order.id)] }
          : prev,
      );
    forgetCheckoutAttempts();
    setSelectedOrderDetails(order);
    clearCart();
    navigate(user.id ? '/account/orders' : '/', { replace: true });
    loadProducts();
    return order;
  };
  const placeOrder = async ({ shippingAddress, payment }) => {
    try {
      const order = await checkout(
        cartItems,
        shippingAddress,
        shippingMethod.id,
        appliedVoucher?.code,
        getCartTotal(),
        payment,
      );
      if (payment === 'card') {
        const next = await startCardPayment(order.id);
        // The bag stays as it is until Stripe confirms the payment.
        if (next.url) return { redirect: next.url };
        return finishOrder(orderView(next.order));
      }
      return finishOrder(order);
    } catch (e) {
      showToast(feedback(e), 'error');
      loadProducts();
      return null;
    }
  };
  return (
    <AppContext.Provider
      value={{
        restoringBag,
        catalog,
        isProductsLoading,
        productsError,
        isSupabaseConfigured,
        reloadProducts: loadProducts,
        isDark,
        toggleTheme,
        currency,
        currencyCode,
        setCurrencyCode,
        formatPrice,
        currentView,
        setCurrentView,
        accountTab,
        setAccountTab,
        goBack,
        selectedCategory,
        setSelectedCategory,
        searchQuery,
        setSearchQuery,
        priceRange,
        setPriceRange,
        sortBy,
        setSortBy,
        inStockOnly,
        setInStockOnly,
        minRating,
        setMinRating,
        selectedProduct,
        setSelectedProduct,
        quickViewProduct,
        setQuickViewProduct,
        isAppointmentModalOpen,
        setIsAppointmentModalOpen,
        activeWeddingDressOption,
        setActiveWeddingDressOption,
        recentlyViewed,
        isCartOpen,
        setIsCartOpen,
        cartItems,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        appliedVoucher,
        applyVoucherCode,
        removeVoucher,
        appliedGiftCard,
        applyGiftCard,
        removeGiftCard,
        shippingMethod,
        setShippingMethod,
        user,
        saveProfile,
        changeOrder,
        addAddress,
        updateAddress,
        deleteAddress,
        setDefaultAddress,
        addAppointment,
        cancelAppointment,
        isLoggedIn,
        tier,
        isAuthModalOpen,
        setIsAuthModalOpen,
        authMode,
        setAuthMode,
        setAuthTarget,
        isAuthAvailable,
        loginUser,
        loginWithGoogle,
        registerUser,
        logoutUser,
        customReviews,
        addProductReview,
        getCartSubtotal,
        getVoucherDiscount,
        getShippingCost,
        getTax,
        getGiftCardCredit,
        getCartTotal,
        placeOrder,
        finishOrder,
        selectedOrderDetails,
        setSelectedOrderDetails,
        toast,
        showToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};
