// hunch — waitlist form handling

document.getElementById('year').textContent = new Date().getFullYear();

const form = document.getElementById('waitlist-form');
const status = document.getElementById('form-status');
const signupBlock = document.getElementById('waitlist-signup');
const thanksBlock = document.getElementById('waitlist-thanks');

// ---------- ad attribution: carry utm_* into the hidden form fields ----------
// Persisted in sessionStorage so a visitor who lands with UTMs and scrolls/reloads
// still submits with them. Storage can throw (private mode), so it's best-effort.

['utm_source', 'utm_campaign', 'utm_content'].forEach(function (key) {
  const field = form.elements[key];
  if (!field) return;
  let value = new URLSearchParams(window.location.search).get(key);
  try {
    if (value) {
      sessionStorage.setItem(key, value);
    } else {
      value = sessionStorage.getItem(key);
    }
  } catch (err) {}
  field.value = value || '';
});

form.addEventListener('submit', async function (e) {
  e.preventDefault();

  const endpoint = form.getAttribute('action') || '';
  const email = form.email.value.trim();

  if (!email) return;

  // If the Formspree endpoint hasn't been swapped in yet, don't send a
  // request that will just fail — tell whoever's testing the page.
  if (endpoint.includes('YOUR_FORM_ID')) {
    status.textContent = "waitlist isn't wired up yet — add your Formspree endpoint in index.html.";
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  status.classList.remove('is-error');
  status.textContent = 'joining…';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(form),
    });

    if (res.ok) {
      // Tracking must never turn a successful signup into an error message.
      try {
        if (typeof window.fbq === 'function') window.fbq('track', 'Lead');
        if (typeof window.gtag === 'function') window.gtag('event', 'generate_lead', { method: 'waitlist' });
      } catch (trackErr) {}
      form.reset();
      status.textContent = '';
      signupBlock.hidden = true;
      thanksBlock.hidden = false;
      thanksBlock.focus();
    } else {
      status.classList.add('is-error');
      status.textContent = 'something went wrong — try again in a bit.';
    }
  } catch (err) {
    status.classList.add('is-error');
    status.textContent = 'something went wrong — check your connection and try again.';
  } finally {
    submitBtn.disabled = false;
  }
});

// ---------- scroll-reveal (fade + rise) ----------
// Respects prefers-reduced-motion; degrades to "always visible" without IntersectionObserver.

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const revealEls = document.querySelectorAll('.reveal');

if (prefersReducedMotion || !('IntersectionObserver' in window)) {
  revealEls.forEach((el) => el.classList.add('is-visible'));
} else {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );
  revealEls.forEach((el) => revealObserver.observe(el));
}

// ---------- persistent mobile CTA bar ----------
// Shows once the hero has scrolled out of view; hides again once the real
// waitlist form is on screen so it never covers the thing it points at.

const mobileCta = document.getElementById('mobile-cta');
const heroEl = document.querySelector('.hero');
const waitlistEl = document.getElementById('waitlist');
const productsEl = document.getElementById('products');

if (mobileCta && heroEl && waitlistEl && 'IntersectionObserver' in window) {
  let heroVisible = true;
  let waitlistVisible = false;
  let productsVisible = false;

  const syncBar = () => {
    mobileCta.classList.toggle('is-shown', !heroVisible && !waitlistVisible && !productsVisible);
  };

  new IntersectionObserver(
    ([entry]) => {
      heroVisible = entry.isIntersecting;
      syncBar();
    },
    { threshold: 0 }
  ).observe(heroEl);

  new IntersectionObserver(
    ([entry]) => {
      waitlistVisible = entry.isIntersecting;
      syncBar();
    },
    { threshold: 0.15 }
  ).observe(waitlistEl);

  if (productsEl) {
    new IntersectionObserver(
      ([entry]) => {
        productsVisible = entry.isIntersecting;
        syncBar();
      },
      { threshold: 0.15 }
    ).observe(productsEl);
  }
}


// ---------- hero carousel: dots + true infinite loop ----------
// Only runs on mobile, where the carousel is the visible hero. Clones slide 1
// to the end and the last slide to the start, so swiping past either edge
// keeps showing real content; once the browser settles scroll on a clone
// (native 'scrollend'), we instantly (no visible transition) reset scrollLeft
// to the matching real slide - imperceptible since the clone is identical.

const heroCarousel = document.getElementById('hero-carousel');
const heroDotsWrap = document.getElementById('hero-carousel-dots');
const heroVisualEl = document.getElementById('hero-visual');
const isMobileHero = heroVisualEl && heroVisualEl.classList.contains('is-mobile-hero');

if (heroCarousel && heroDotsWrap && isMobileHero) {
  const dots = Array.from(heroDotsWrap.querySelectorAll('.dot'));
  const slides = Array.from(heroCarousel.querySelectorAll('.hero-slide'));
  const realCount = slides.length;

  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => {
      slides[i].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    });
  });

  let cloneOffset = 0; // shifts scroll-position -> dot-index math once clones exist

  if (realCount > 1) {
    const firstClone = slides[0].cloneNode(true);
    const lastClone = slides[realCount - 1].cloneNode(true);
    firstClone.setAttribute('aria-hidden', 'true');
    lastClone.setAttribute('aria-hidden', 'true');
    // The brand overlay (eyebrow/h1/CTA) only belongs on the real slide 1.
    const staleOverlay = firstClone.querySelector('.hero-brand-overlay');
    if (staleOverlay) staleOverlay.remove();
    heroCarousel.appendChild(firstClone);
    heroCarousel.insertBefore(lastClone, slides[0]);
    cloneOffset = 1;
    heroCarousel.scrollLeft = heroCarousel.clientWidth * cloneOffset;

    if ('onscrollend' in window) {
      heroCarousel.addEventListener('scrollend', () => {
        const w = heroCarousel.clientWidth || 1;
        const idx = Math.round(heroCarousel.scrollLeft / w);
        if (idx === 0) {
          heroCarousel.scrollLeft = w * realCount; // clone-of-last -> real last
        } else if (idx === realCount + 1) {
          heroCarousel.scrollLeft = w * cloneOffset; // clone-of-first -> real first
        }
      });
    }
  }

  heroCarousel.addEventListener(
    'scroll',
    () => {
      const w = heroCarousel.clientWidth || 1;
      let idx = Math.round(heroCarousel.scrollLeft / w) - cloneOffset;
      if (idx < 0) idx = realCount - 1;
      if (idx > realCount - 1) idx = 0;
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === idx));
    },
    { passive: true }
  );

  // ---------- autoplay ----------
  // Advances one slide at a time; the scrollend handler above makes the loop
  // invisible. Stops for good at the first manual touch/drag or dot click -
  // once someone is actually engaging with it, autoplay should get out of
  // the way rather than fight them. Off entirely for reduced-motion users.
  if (realCount > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const AUTOPLAY_MS = 4000;
    let autoplayTimer = null;
    let autoplayStopped = false;

    function stopAutoplay() {
      if (autoplayTimer) {
        clearInterval(autoplayTimer);
        autoplayTimer = null;
      }
    }

    function startAutoplay() {
      if (autoplayStopped || document.hidden) return;
      stopAutoplay();
      autoplayTimer = setInterval(() => {
        const w = heroCarousel.clientWidth || 1;
        heroCarousel.scrollTo({ left: heroCarousel.scrollLeft + w, behavior: 'smooth' });
      }, AUTOPLAY_MS);
    }

    function haltAutoplayForGood() {
      autoplayStopped = true;
      stopAutoplay();
    }

    heroCarousel.addEventListener('pointerdown', haltAutoplayForGood, { passive: true });
    dots.forEach((dot) => dot.addEventListener('click', haltAutoplayForGood));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopAutoplay();
      else startAutoplay();
    });

    startAutoplay();
  }
}

// ---------- product variant selection ----------

document.querySelectorAll('.product-card').forEach((card) => {
  card.querySelectorAll('.variant-row').forEach((row) => {
    const buttons = row.querySelectorAll('.variant-btn');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        updateCardPrice(card);
        updateCardArtwork(card);
      });
    });
  });
  updateCardArtwork(card);
});

function updateCardPrice(card) {
  const sizeBtn = card.querySelector('.variant-row[data-group="size"] .variant-btn.is-active');
  const priceEl = card.querySelector('[data-price-display]');
  if (sizeBtn && priceEl) {
    priceEl.textContent = '\u20B9' + sizeBtn.dataset.price;
  }
}

// Picks the right pack photo for a card from whichever combination of
// flavour and size is currently selected. Every size has its own real
// photo (a 100g pack looks visibly smaller and is labelled 100 G, not a
// 500g pack relabelled), so there's nothing to reconcile after this picks
// the matching image.
function updateCardArtwork(card) {
  const sizeBtn = card.querySelector('.variant-row[data-group="size"] .variant-btn.is-active');
  const size = sizeBtn && sizeBtn.textContent.trim() === '500g' ? '500' : '100';

  // Whole Husk: one image per size, no flavour.
  const singleImg = card.querySelector('.product-card-img[data-size100-src]');
  if (singleImg) {
    const src = size === '500' ? singleImg.dataset.size500Src : singleImg.dataset.size100Src;
    if (src) singleImg.src = src;
    return;
  }

  // Powder: one image per flavour x size combination.
  const comboImg = card.querySelector('.product-card-img[data-plain100-src]');
  if (comboImg) {
    const flavourBtn = card.querySelector('.variant-row[data-group="flavour"] .variant-btn.is-active');
    const flavour = flavourBtn && flavourBtn.dataset.flavour === 'orange' ? 'orange' : 'plain';
    const key = flavour + '-' + size; // e.g. "plain-100", "orange-500"
    const srcMap = {
      'plain-100': comboImg.dataset.plain100Src,
      'plain-500': comboImg.dataset.plain500Src,
      'orange-100': comboImg.dataset.orange100Src,
      'orange-500': comboImg.dataset.orange500Src,
    };
    const src = srcMap[key];
    if (src) comboImg.src = src;
  }
}

function readCardSelection(card) {
  const productId = card.dataset.productId;
  const productName = card.dataset.productName;
  const sizeBtn = card.querySelector('.variant-row[data-group="size"] .variant-btn.is-active');
  const flavourBtn = card.querySelector('.variant-row[data-group="flavour"] .variant-btn.is-active');
  const price = sizeBtn ? parseFloat(sizeBtn.dataset.price) : 0;
  const sizeLabel = sizeBtn ? sizeBtn.textContent.trim() : '';
  const flavourLabel = flavourBtn ? flavourBtn.textContent.trim() : '';
  const variantLabel = flavourLabel ? `${flavourLabel} \u00b7 ${sizeLabel}` : sizeLabel;
  const variantKey = flavourLabel ? `${flavourLabel}-${sizeLabel}` : sizeLabel;
  return { productId, productName, variantKey, variantLabel, price };
}

// ---------- cart (localStorage-backed; no backend) ----------

const CART_KEY = 'hunch_cart';

function getCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

function saveCart(cart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch (err) {}
}

function addToCart(selection) {
  const cart = getCart();
  const existing = cart.find(
    (item) => item.productId === selection.productId && item.variantKey === selection.variantKey
  );
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ ...selection, qty: 1 });
  }
  saveCart(cart);
  renderCart();
}

function changeQty(index, delta) {
  const cart = getCart();
  if (!cart[index]) return;
  cart[index].qty += delta;
  if (cart[index].qty <= 0) {
    cart.splice(index, 1);
  }
  saveCart(cart);
  renderCart();
}

function removeFromCart(index) {
  const cart = getCart();
  cart.splice(index, 1);
  saveCart(cart);
  renderCart();
}

function cartTotal(cart) {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

const cartItemsEl = document.getElementById('cart-items');
const cartEmptyEl = document.getElementById('cart-empty');
const cartFooterEl = document.getElementById('cart-footer');
const cartSubtotalEl = document.getElementById('cart-subtotal');
const cartCountEl = document.getElementById('cart-count');

function renderCart() {
  const cart = getCart();

  if (cartCountEl) {
    const count = cart.reduce((sum, item) => sum + item.qty, 0);
    cartCountEl.textContent = String(count);
    cartCountEl.hidden = count === 0;
  }

  if (!cartItemsEl) return;

  if (cart.length === 0) {
    cartItemsEl.innerHTML = '';
    if (cartEmptyEl) cartEmptyEl.hidden = false;
    if (cartFooterEl) cartFooterEl.hidden = true;
    return;
  }

  if (cartEmptyEl) cartEmptyEl.hidden = true;
  if (cartFooterEl) cartFooterEl.hidden = false;

  cartItemsEl.innerHTML = cart
    .map((item, i) => `
      <div class="cart-item">
        <div class="cart-item-info">
          <span class="cart-item-name">${item.productName}</span>
          <span class="cart-item-variant">${item.variantLabel}</span>
          <div class="cart-item-qty">
            <button type="button" class="qty-btn" data-qty-minus="${i}" aria-label="Decrease quantity">&minus;</button>
            <span>${item.qty}</span>
            <button type="button" class="qty-btn" data-qty-plus="${i}" aria-label="Increase quantity">+</button>
          </div>
        </div>
        <div class="cart-item-right">
          <span class="cart-item-price">\u20B9${item.price * item.qty}</span>
          <button type="button" class="cart-item-remove" data-remove="${i}">remove</button>
        </div>
      </div>
    `)
    .join('');

  if (cartSubtotalEl) cartSubtotalEl.textContent = '\u20B9' + cartTotal(cart);

  cartItemsEl.querySelectorAll('[data-qty-plus]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(parseInt(btn.dataset.qtyPlus, 10), 1));
  });
  cartItemsEl.querySelectorAll('[data-qty-minus]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(parseInt(btn.dataset.qtyMinus, 10), -1));
  });
  cartItemsEl.querySelectorAll('[data-remove]').forEach((btn) => {
    btn.addEventListener('click', () => removeFromCart(parseInt(btn.dataset.remove, 10)));
  });
}

document.querySelectorAll('.btn-add-cart').forEach((btn) => {
  btn.addEventListener('click', () => {
    const card = btn.closest('.product-card');
    if (!card) return;
    addToCart(readCardSelection(card));
    openCart();
  });
});

// ---------- cart drawer open/close ----------

const cartOverlay = document.getElementById('cart-overlay');
const cartDrawer = document.getElementById('cart-drawer');
const cartToggleBtn = document.getElementById('cart-toggle');
const cartCloseBtn = document.getElementById('cart-close');

function openCart() {
  renderCart();
  if (cartOverlay) cartOverlay.hidden = false;
  if (cartDrawer) cartDrawer.hidden = false;
}

function closeCart() {
  if (cartOverlay) cartOverlay.hidden = true;
  if (cartDrawer) cartDrawer.hidden = true;
}

if (cartToggleBtn) cartToggleBtn.addEventListener('click', openCart);
if (cartCloseBtn) cartCloseBtn.addEventListener('click', closeCart);
if (cartOverlay) cartOverlay.addEventListener('click', closeCart);

// ---------- checkout modal ----------

const checkoutOverlay = document.getElementById('checkout-overlay');
const checkoutModal = document.getElementById('checkout-modal');
const checkoutCloseBtn = document.getElementById('checkout-close');
const checkoutSummaryEl = document.getElementById('checkout-summary');
const checkoutForm = document.getElementById('checkout-form');
const checkoutStatus = document.getElementById('checkout-status');
const checkoutSignupBlock = document.getElementById('checkout-signup');
const checkoutThanksBlock = document.getElementById('checkout-thanks');
const orderItemsField = document.getElementById('order-items-field');
const orderTotalField = document.getElementById('order-total-field');
const cartCheckoutBtn = document.getElementById('cart-checkout-btn');

function openCheckout() {
  const cart = getCart();
  if (cart.length === 0) return;

  if (checkoutSummaryEl) {
    checkoutSummaryEl.innerHTML =
      cart
        .map(
          (item) => `
        <div class="checkout-line">
          <span>${item.productName} \u2014 ${item.variantLabel} &times; ${item.qty}</span>
          <span>\u20B9${item.price * item.qty}</span>
        </div>
      `
        )
        .join('') +
      `<div class="checkout-line checkout-total-line"><span>total</span><span>\u20B9${cartTotal(cart)}</span></div>`;
  }

  if (orderItemsField) {
    orderItemsField.value = cart
      .map((item) => `${item.productName} - ${item.variantLabel} x${item.qty} (\u20B9${item.price * item.qty})`)
      .join('; ');
  }
  if (orderTotalField) orderTotalField.value = '\u20B9' + cartTotal(cart);

  closeCart();
  if (checkoutOverlay) checkoutOverlay.hidden = false;
  if (checkoutModal) checkoutModal.hidden = false;
  if (checkoutSignupBlock) checkoutSignupBlock.hidden = false;
  if (checkoutThanksBlock) checkoutThanksBlock.hidden = true;
}

function closeCheckout() {
  if (checkoutOverlay) checkoutOverlay.hidden = true;
  if (checkoutModal) checkoutModal.hidden = true;
}

if (cartCheckoutBtn) cartCheckoutBtn.addEventListener('click', openCheckout);
if (checkoutCloseBtn) checkoutCloseBtn.addEventListener('click', closeCheckout);
if (checkoutOverlay) checkoutOverlay.addEventListener('click', closeCheckout);

if (checkoutForm) {
  checkoutForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    const endpoint = checkoutForm.getAttribute('action') || '';
    if (endpoint.includes('YOUR_ORDER_FORM_ID')) {
      if (checkoutStatus) {
        checkoutStatus.classList.add('is-error');
        checkoutStatus.textContent = "checkout isn't wired up yet — add your Formspree endpoint in index.html.";
      }
      return;
    }

    const submitBtn = checkoutForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    if (checkoutStatus) {
      checkoutStatus.classList.remove('is-error');
      checkoutStatus.textContent = 'placing order\u2026';
    }

    // Captured before the cart is cleared below, so the event still has a value.
    const orderValue = cartTotal(getCart());

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(checkoutForm),
      });

      if (res.ok) {
        try {
          if (typeof window.fbq === 'function') window.fbq('track', 'Purchase');
          // Named order_submitted, not purchase: payment here is confirmed manually
          // (UPI/bank transfer) after this form is sent, not completed at submit time.
          if (typeof window.gtag === 'function') {
            window.gtag('event', 'order_submitted', { currency: 'INR', value: orderValue });
          }
        } catch (trackErr) {}
        checkoutForm.reset();
        if (checkoutStatus) checkoutStatus.textContent = '';
        if (checkoutSignupBlock) checkoutSignupBlock.hidden = true;
        if (checkoutThanksBlock) {
          checkoutThanksBlock.hidden = false;
          checkoutThanksBlock.focus();
        }
        saveCart([]);
        renderCart();
      } else if (checkoutStatus) {
        checkoutStatus.classList.add('is-error');
        checkoutStatus.textContent = 'something went wrong \u2014 try again in a bit.';
      }
    } catch (err) {
      if (checkoutStatus) {
        checkoutStatus.classList.add('is-error');
        checkoutStatus.textContent = 'something went wrong \u2014 check your connection and try again.';
      }
    } finally {
      submitBtn.disabled = false;
    }
  });
}

renderCart();

// ---------- mobile product carousel: dots sync with swipe ----------
// Desktop uses the plain 2-column grid (untouched); this only runs where the
// CSS has switched .product-grid into a horizontal scroll-snap row.

const productGrid = document.getElementById('product-grid');
const productDotsWrap = document.getElementById('product-carousel-dots');

if (productGrid && productDotsWrap) {
  const productCards = Array.from(productGrid.querySelectorAll('.product-card'));
  const productDots = Array.from(productDotsWrap.querySelectorAll('.dot'));

  const setActiveDot = (index) => {
    productDots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
  };

  productDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      const i = Number(dot.dataset.index);
      const card = productCards[i];
      if (card) {
        const gridRect = productGrid.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        const delta = (cardRect.left + cardRect.width / 2) - (gridRect.left + gridRect.width / 2);
        productGrid.scrollTo({ left: productGrid.scrollLeft + delta, behavior: 'smooth' });
      }
    });
  });

  let scrollTimeout;
  productGrid.addEventListener('scroll', () => {
    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      const gridRect = productGrid.getBoundingClientRect();
      const gridCenter = gridRect.left + gridRect.width / 2;
      let closestIndex = 0;
      let closestDistance = Infinity;
      productCards.forEach((card, i) => {
        const cardRect = card.getBoundingClientRect();
        const cardCenter = cardRect.left + cardRect.width / 2;
        const distance = Math.abs(cardCenter - gridCenter);
        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = i;
        }
      });
      setActiveDot(closestIndex);
    }, 80);
  });
}

// ---------- GA4: view-products CTA clicks ----------
// Lightweight funnel signal — how many visitors move from hero/nav toward the
// products section, regardless of whether they go on to add to cart.
document.querySelectorAll('a[href="#products"]').forEach(function (el) {
  el.addEventListener('click', function () {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', 'view_products_cta');
    } catch (err) {}
  });
});
