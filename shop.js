(function(){
  const WA_NUMBER = (function(){
    try {
      const s = JSON.parse(localStorage.getItem('ft_admin_settings') || 'null');
      const phone = s && s.phone ? String(s.phone).replace(/[^0-9]/g,'') : '';
      return phone || '918089718733';
    } catch(e){ return '918089718733'; }
  })();
  const DEFAULT_PRODUCTS = [
    {id:'softra-facial-tissue', name:'Gradina Facial Tissue Box', price:120, unit:'box', category:'Gradina Tissue', img:'images/product-facial-tissue-3-sq.webp', note:'Gentle facial tissues for home, office and hospitality.', stock:120, status:'active', sku:'GRD-FT-01', hsn:'4818', tax:0, weight:0.35, length:20, breadth:12, height:8},
    {id:'softra-toilet-roll', name:'Gradina Facial Tissue Box', price:120, unit:'pack', category:'Gradina Tissue', img:'images/product-toilet-roll-2-sq.webp', note:'Soft, strong 2-ply toilet tissue for everyday use.', stock:200, status:'active', sku:'GRD-TR-01', hsn:'4818', tax:0, weight:0.45, length:20, breadth:12, height:12}
  ];

  function loadProducts(){
    try {
      const raw = localStorage.getItem('ft_admin_products');
      if(raw){
        const parsed = JSON.parse(raw);
        if(Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch(e){}
    return DEFAULT_PRODUCTS.slice();
  }
  function saveProducts(list){ localStorage.setItem('ft_admin_products', JSON.stringify(list)); }
  let PRODUCTS = loadProducts().filter(p=>p && p.status !== 'hidden');

  async function syncProductsFromServer(){
    // On the live website, use the server catalog so every visitor sees the same products/prices.
    // On local file:// previews this is skipped safely.
    if(location.protocol === 'file:') return;
    try {
      const res = await fetch('/api/products', { cache: 'no-store' });
      if(!res.ok) return;
      const data = await res.json().catch(()=>null);
      const list = data && Array.isArray(data.products) ? data.products : null;
      if(!list || !list.length) return;
      // Merge server pricing/catalog with any local display fields (image/note) we know about.
      const local = loadProducts();
      const byId = {};
      local.forEach(function(p){ if(p && p.id) byId[p.id] = p; });
      PRODUCTS = list.filter(p=>p && p.status !== 'hidden').map(function(p){
        const l = byId[p.id] || {};
        return Object.assign({}, l, p, {
          img: p.img || l.img || '',
          note: p.note || l.note || '',
          category: p.category || l.category || 'Gradina Tissue',
          unit: p.unit || l.unit || 'box'
        });
      });
      // Keep a local copy for offline/admin preview, but server is the source of truth on web.
      try { localStorage.setItem('ft_admin_products', JSON.stringify(PRODUCTS)); } catch(e){}
      renderShopGrid();
      // Refresh product detail page if present
      if(typeof window.ftRefreshProductPage === 'function') window.ftRefreshProductPage();
    } catch(e) { /* ignore - offline/local preview */ }
  }

  function loadCart(){ try { return JSON.parse(localStorage.getItem('ft_cart')||'[]'); } catch(e){ return []; } }
  function saveCart(cart){ localStorage.setItem('ft_cart', JSON.stringify(cart)); renderCart(); updateCount(); }
  function cartCount(){ return loadCart().reduce((s,i)=>s+i.qty,0); }
  function cartTotal(){ return loadCart().reduce((s,i)=>{ const p=PRODUCTS.find(x=>x.id===i.id); const price=p?(Number(p.price)||0):(Number(i.price)||0); return s + (Number(i.qty)||0)*price; },0); }
  function fmt(n){ return '₹' + Number(n).toLocaleString('en-IN'); }

  function addToCart(id, qty){
    qty = qty || 1;
    const cart = loadCart();
    const item = cart.find(x=>x.id===id);
    if(item) {
      item.qty += qty;
      saveCart(cart);
      openCart();
      return;
    }
    const p = PRODUCTS.find(x=>x.id===id);
    if(!p) return;
    cart.push({id:p.id, name:p.name, price:p.price, unit:p.unit, img:p.img, qty:qty});
    saveCart(cart);
    openCart();
  }
  function setQty(id, delta){
    let cart = loadCart();
    const item = cart.find(x=>x.id===id); if(!item) return;
    item.qty += delta;
    if(item.qty <= 0) cart = cart.filter(x=>x.id!==id);
    saveCart(cart);
  }
  function removeItem(id){ saveCart(loadCart().filter(x=>x.id!==id)); }
  function clearCart(){ saveCart([]); }

  function ensureCartUI(){
    if(document.getElementById('ftCartDrawer')) return;
    const wrap = document.createElement('div');
    const states = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi','Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'];
    const inp = 'width:100%;padding:12px 14px;border:1px solid #DCE2E9;border-radius:6px;font:inherit;color:#2E3946;background:#FFFFFF;box-sizing:border-box';
    const lbl = 'display:grid;gap:6px;font-size:13px;font-weight:600;color:#4A5867';
    wrap.innerHTML = `
      <div id="ftCartOverlay" style="position:fixed;inset:0;background:rgba(46,57,70,.45);z-index:90;opacity:0;pointer-events:none;transition:opacity .25s"></div>
      <aside id="ftCartDrawer" aria-label="Shopping cart" style="position:fixed;top:0;right:0;bottom:0;width:min(420px,calc(100vw - 24px));background:#F7F8FA;z-index:100;transform:translateX(110%);transition:transform .28s cubic-bezier(.16,1,.3,1);box-shadow:-10px 0 40px rgba(46,57,70,.12);display:flex;flex-direction:column;font-family:'Archivo',system-ui,sans-serif">
        <div style="padding:22px 20px 18px;border-bottom:1px solid #DCE2E9;background:linear-gradient(180deg,#FFFFFF 0%,#F7F8FA 100%)">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px">
            <div style="display:flex;align-items:flex-start;gap:14px">
              <div style="width:42px;height:42px;border-radius:12px;background:#2E3946;color:#F7F8FA;display:flex;align-items:center;justify-content:center;flex:0 0 42px;box-shadow:0 6px 16px rgba(46,57,70,.18)">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8V6a6 6 0 1 1 12 0v2"/><path d="M3 8h18l-1 13H4L3 8Z"/></svg>
              </div>
              <div>
                <div style="font-family:'Archivo',sans-serif;font-size:22px;line-height:1.1;font-weight:800;color:#2E3946;letter-spacing:-.01em">Your Cart</div>
                <div id="ftCartSub" style="font-size:13px;color:#5F6D7B;margin-top:6px">0 items</div>
              </div>
            </div>
            <button type="button" id="ftCartClose" aria-label="Close cart" style="width:40px;height:40px;border-radius:12px;border:1px solid #DCE2E9;background:#fff;color:#2E3946;font-size:20px;cursor:pointer;display:flex;align-items:center;justify-content:center;line-height:1">&times;</button>
          </div>
        </div>
        <div id="ftCartItems" style="flex:1;overflow:auto;padding:16px 20px"></div>
        <div style="border-top:1px solid #DCE2E9;padding:16px 20px;background:#F7F8FA">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span style="font-size:14px;color:#4A5867">Items total</span>
            <span id="ftCartTotal" style="font-size:16px;font-weight:700;color:#2E3946">₹0</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span style="font-size:14px;color:#4A5867">Shipping</span>
            <span id="ftCartShipping" style="font-size:16px;font-weight:700;color:#2E3946">₹40</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;padding-top:8px;border-top:1px solid #E8EDF3">
            <span style="font-size:15px;color:#2E3946;font-weight:700">Total</span>
            <span id="ftCartPayable" style="font-size:22px;font-weight:700;color:#2E3946">₹40</span>
          </div>
          <button type="button" id="ftCheckoutBtn" style="width:100%;padding:14px 16px;border:0;border-radius:6px;background:#2E3946;color:#F7F8FA;font-family:'Archivo';font-weight:700;font-size:15px;cursor:pointer">Proceed to checkout</button>
          <button type="button" id="ftClearCart" style="width:100%;padding:10px 16px;border:0;background:transparent;color:#5F6D7B;font-family:'Archivo';font-size:13px;cursor:pointer;margin-top:6px">Clear cart</button>
          <div style="font-size:12px;color:#5F6D7B;margin-top:8px;line-height:1.5">Each product ₹120 &bull; Shipping ₹40 &bull; Cash on Delivery available with ₹50 advance.</div>
        </div>
      </aside>
      <div id="ftCheckoutModal" style="position:fixed;inset:0;z-index:120;display:none;align-items:center;justify-content:center;padding:20px">
        <div id="ftCheckoutBackdrop" style="position:absolute;inset:0;background:rgba(46,57,70,.5)"></div>
        <div class="ftSheetPanel" style="position:relative;background:#F7F8FA;width:min(620px,100%);max-height:calc(100vh - 40px);overflow:auto;border-radius:10px;padding:24px;box-shadow:0 20px 60px rgba(46,57,70,.2);font-family:'Archivo',system-ui,sans-serif">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:18px">
            <div>
              <div style="font-family:'Space Mono',monospace;font-size:11px;letter-spacing:.14em;color:#576675">CHECKOUT</div>
              <h3 style="margin:8px 0 0;font-size:24px;color:#2E3946">Delivery &amp; payment</h3>
              <p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:#5F6D7B">Details marked * are required to create your shipment with Shiprocket.</p>
            </div>
            <button id="ftCheckoutClose" aria-label="Close" style="width:38px;height:38px;border-radius:999px;border:1px solid #DCE2E9;background:#F7F8FA;cursor:pointer;font-size:20px;color:#2E3946">×</button>
          </div>
          <div id="ftCheckoutForm" style="display:grid;gap:12px">
            <label style="${lbl}">Full name *<input id="ftCoName" style="${inp}" placeholder="Your full name" autocomplete="name"></label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <label style="${lbl}">Phone number *<input id="ftCoPhone" style="${inp}" placeholder="10-digit mobile" type="tel" inputmode="numeric" maxlength="15" autocomplete="tel"></label>
              <label style="${lbl}">Email address *<input id="ftCoEmail" style="${inp}" placeholder="you@example.com" type="email" autocomplete="email"></label>
            </div>
            <label style="${lbl}">Address line 1 *<input id="ftCoAddr1" style="${inp}" placeholder="House / Flat no., street, area" autocomplete="address-line1"></label>
            <label style="${lbl}">Address line 2 / Landmark<input id="ftCoAddr2" style="${inp}" placeholder="Landmark, nearby area (optional)" autocomplete="address-line2"></label>
            <div style="display:grid;grid-template-columns:1.3fr 1fr .8fr;gap:12px">
              <label style="${lbl}">City *<input id="ftCoCity" style="${inp}" placeholder="City" autocomplete="address-level2"></label>
              <label style="${lbl}">State *<select id="ftCoState" style="${inp}" autocomplete="address-level1"><option value="">Select state</option>${states.map(s=>'<option value="'+s+'">'+s+'</option>').join('')}</select></label>
              <label style="${lbl}">Pincode *<input id="ftCoPin" style="${inp}" placeholder="6 digits" inputmode="numeric" maxlength="6" autocomplete="postal-code"></label>
            </div>
            <div style="display:grid;gap:8px">
              <div style="font-size:13px;font-weight:600;color:#4A5867">Payment method</div>
              <input type="hidden" id="ftCoPay" value="cod">
              <div id="ftPayMethods" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
                <label class="ftPayOpt" data-pay="cod" style="position:relative;display:flex;gap:12px;align-items:flex-start;padding:14px;border:1.5px solid #2E3946;border-radius:10px;background:#F3F7FB;cursor:pointer">
                  <input type="radio" name="ftPayMethod" value="cod" checked style="position:absolute;opacity:0;pointer-events:none">
                  <span style="width:38px;height:38px;border-radius:10px;background:#2E3946;color:#fff;display:flex;align-items:center;justify-content:center;flex:0 0 38px">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>
                  </span>
                  <span style="min-width:0">
                    <span style="display:block;font-size:14px;font-weight:700;color:#2E3946">Cash on Delivery</span>
                    <span id="ftCodCardNote" style="display:block;font-size:12px;color:#5F6D7B;margin-top:3px;line-height:1.45">Pay ₹50 advance now, balance on delivery</span>
                  </span>
                </label>
                <label class="ftPayOpt" data-pay="online" style="position:relative;display:flex;gap:12px;align-items:flex-start;padding:14px;border:1.5px solid #DCE2E9;border-radius:10px;background:#FFFFFF;cursor:pointer">
                  <input type="radio" name="ftPayMethod" value="online" style="position:absolute;opacity:0;pointer-events:none">
                  <span style="width:38px;height:38px;border-radius:10px;background:#EEF3F7;color:#2E3946;display:flex;align-items:center;justify-content:center;flex:0 0 38px">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>
                  </span>
                  <span style="min-width:0">
                    <span style="display:block;font-size:14px;font-weight:700;color:#2E3946">Pay Online</span>
                    <span style="display:block;font-size:12px;color:#5F6D7B;margin-top:3px;line-height:1.45">UPI, cards &amp; net banking</span>
                  </span>
                </label>
              </div>
              <div id="ftCodAdvanceNote" style="display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:8px;background:#F7F8FA;border:1px solid #DCE2E9;color:#4A5867;font-size:13px;line-height:1.6">
                <span style="width:28px;height:28px;border-radius:999px;background:#2E3946;color:#fff;display:inline-flex;align-items:center;justify-content:center;flex:0 0 28px;font-size:13px;font-weight:700">₹</span>
                <span><strong style="color:#2E3946" id="ftCodAdvanceNoteAmt">₹50 advance</strong> is payable now to confirm Cash on Delivery. The remaining amount is paid at delivery.</span>
              </div>
            </div>
            <label style="${lbl}">Delivery note (optional)<input id="ftCoNote" style="${inp}" placeholder="Any delivery instructions"></label>
          </div>
          <div id="ftCoSummary" style="margin-top:16px;padding:14px;background:#FFFFFF;border:1px solid #DCE2E9;border-radius:8px;font-size:14px;color:#4A5867"></div>
          <div id="ftCoErr" style="display:none;margin-top:10px;color:#B42318;font-size:13px"></div>
          <button id="ftPlaceOrder" style="margin-top:16px;width:100%;padding:14px 16px;border:0;border-radius:6px;background:#2E3946;color:#F7F8FA;font-family:'Archivo';font-weight:700;font-size:15px;cursor:pointer">Continue &mdash; pay ₹50 advance</button>
          <div id="ftAdvanceStep" style="display:none;margin-top:16px;padding:18px;border:1px solid #2E3946;border-radius:10px;background:#FFFFFF">
            <div style="font-family:'Space Mono',monospace;font-size:11px;letter-spacing:.14em;color:#576675">₹50 ADVANCE REQUIRED</div>
            <div id="ftAdvanceTitle" style="margin-top:8px;font-size:18px;font-weight:700;color:#2E3946">Confirm your Cash on Delivery order</div>
            <div id="ftAdvanceBody" style="margin-top:10px;font-size:14px;line-height:1.7;color:#5F6D7B"></div>
            <label style="${lbl};margin-top:12px">UPI / Advance reference (optional)<input id="ftAdvanceRef" style="${inp}" placeholder="UPI transaction ID or reference"></label>
            <button id="ftAdvanceWhatsApp" style="margin-top:12px;width:100%;padding:12px 16px;border:1px solid #576675;border-radius:6px;background:#F7F8FA;color:#2E3946;font-family:'Archivo';font-weight:700;font-size:14px;cursor:pointer">Send ₹50 advance details on WhatsApp</button>
            <button id="ftAdvanceConfirm" style="margin-top:10px;width:100%;padding:12px 16px;border:0;border-radius:6px;background:#2E3946;color:#F7F8FA;font-family:'Archivo';font-weight:700;font-size:14px;cursor:pointer">I have paid ₹50 advance &mdash; confirm order</button>
          </div>
          <div id="ftPayStep" style="display:none;margin-top:16px;padding:18px;border:1px solid #DCE2E9;border-radius:10px;background:#FFFFFF">
            <div style="font-family:'Space Mono',monospace;font-size:11px;letter-spacing:.14em;color:#576675">PROCESSING</div>
            <div id="ftPayTitle" style="margin-top:8px;font-size:18px;font-weight:700;color:#2E3946"></div>
            <div id="ftPayBody" style="margin-top:10px;font-size:14px;line-height:1.7;color:#5F6D7B"></div>
          </div>
          <div id="ftPaySuccess" style="display:none;margin-top:16px;padding:22px;border:1px solid #576675;border-radius:10px;background:#FFFFFF;text-align:center">
            <div style="width:52px;height:52px;border-radius:999px;background:#DCE2E9;color:#2E3946;display:flex;align-items:center;justify-content:center;margin:0 auto;font-size:24px">&#10003;</div>
            <div style="margin-top:12px;font-size:22px;font-weight:800;color:#2E3946">Order placed!</div>
            <div id="ftPaySuccessMsg" style="margin-top:8px;font-size:14px;line-height:1.7;color:#5F6D7B"></div>
            <button id="ftPayDone" style="margin-top:16px;padding:12px 20px;border:0;border-radius:6px;background:#2E3946;color:#F7F8FA;font-family:'Archivo';font-weight:700;font-size:14px;cursor:pointer">Continue shopping</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(wrap);

    document.getElementById('ftCartOverlay').addEventListener('click', closeCart);
    const drawer = document.getElementById('ftCartDrawer');
    if(drawer && !drawer.__bound){
      drawer.__bound = true;
      drawer.addEventListener('click', function(e){
        const t = e.target;
        if(!t || !t.closest) return;
        if(t.closest('#ftCartClose')){ e.preventDefault(); closeCart(); return; }
        if(t.closest('#ftClearCart')){ e.preventDefault(); clearCart(); return; }
        if(t.closest('#ftCheckoutBtn')){ e.preventDefault(); openCheckout(); return; }
        const inc = t.closest('[data-inc]');
        if(inc){ e.preventDefault(); e.stopPropagation(); addToCart(inc.getAttribute('data-inc'), 1); return; }
        const dec = t.closest('[data-dec]');
        if(dec){ e.preventDefault(); e.stopPropagation(); setQty(dec.getAttribute('data-dec'), -1); return; }
        const rem = t.closest('[data-remove]');
        if(rem){ e.preventDefault(); e.stopPropagation(); removeItem(rem.getAttribute('data-remove')); return; }
      });
    }
    document.getElementById('ftCheckoutClose').addEventListener('click', closeCheckout);
    document.getElementById('ftCheckoutBackdrop').addEventListener('click', closeCheckout);
    document.getElementById('ftPlaceOrder').addEventListener('click', placeOrder);
    function syncPayMethodUI(){
      const val = (document.getElementById('ftCoPay')||{}).value || 'cod';
      document.querySelectorAll('.ftPayOpt').forEach(function(opt){
        const active = opt.getAttribute('data-pay') === val;
        opt.style.borderColor = active ? '#2E3946' : '#DCE2E9';
        opt.style.background = active ? '#F3F7FB' : '#FFFFFF';
        opt.style.boxShadow = active ? '0 0 0 2px rgba(46,57,70,.06)' : 'none';
        const icon = opt.querySelector('span');
        if(icon){ icon.style.background = active ? '#2E3946' : '#EEF3F7'; icon.style.color = active ? '#fff' : '#2E3946'; }
        const radio = opt.querySelector('input[type="radio"]');
        if(radio) radio.checked = active;
      });
      const note = document.getElementById('ftCodAdvanceNote');
      if(note) note.style.display = val === 'cod' ? 'flex' : 'none';
      const noteAmt = document.getElementById('ftCodAdvanceNoteAmt');
      if(noteAmt) noteAmt.textContent = fmt(codAdvance()) + ' advance';
      const cardNote = document.getElementById('ftCodCardNote');
      if(cardNote) cardNote.textContent = 'Pay ' + fmt(codAdvance()) + ' advance now, balance on delivery';
      const b = document.getElementById('ftPlaceOrder');
      if(b && !b.disabled) b.textContent = val === 'cod' ? codButtonLabel() : 'Continue to payment';
      renderCheckoutSummary();
    }
    document.querySelectorAll('.ftPayOpt').forEach(function(opt){
      opt.addEventListener('click', function(e){
        e.preventDefault();
        const input = document.getElementById('ftCoPay');
        if(input) input.value = opt.getAttribute('data-pay') || 'cod';
        syncPayMethodUI();
      });
    });
    window.ftSyncPayMethodUI = syncPayMethodUI;
    syncPayMethodUI();
    document.getElementById('ftAdvanceWhatsApp').addEventListener('click', function(){
      sendWhatsAppAdvance();
    });
    document.getElementById('ftAdvanceConfirm').addEventListener('click', confirmCodAdvance);
  }
  function codAdvance(){
    return Number(CONFIG.codAdvance != null ? CONFIG.codAdvance : 50) || 50;
  }
  function codButtonLabel(){
    return 'Continue — pay ' + fmt(codAdvance()) + ' advance';
  }

  function openCart(){
    ensureCartUI(); renderCart(); updateCount();
    var o=document.getElementById('ftCartOverlay');
    var d=document.getElementById('ftCartDrawer');
    if(!o||!d) return;
    o.style.opacity='1';
    o.style.pointerEvents='auto';
    d.style.transform='translateX(0)';
  }
  function closeCart(){
    const o=document.getElementById('ftCartOverlay'), d=document.getElementById('ftCartDrawer');
    if(!o||!d) return;
    o.style.opacity='0'; o.style.pointerEvents='none'; d.style.transform='translateX(110%)';
  }
  function priceFor(id, fallback){
    const p = PRODUCTS.find(x=>x.id===id);
    return p ? Number(p.price) || 0 : (Number(fallback) || 0);
  }
  function normalizeCart(cart){
    return (cart || []).map(function(item){
      const p = PRODUCTS.find(x=>x.id===item.id);
      return {
        id: item.id,
        name: (p && p.name) || item.name || 'Product',
        price: p ? Number(p.price) || 0 : (Number(item.price) || 0),
        unit: (p && p.unit) || item.unit || 'box',
        img: (p && p.img) || item.img || '',
        qty: Math.max(1, Number(item.qty) || 1)
      };
    }).filter(function(item){ return item.id; });
  }
  function renderCart(){
    ensureCartUI();
    const cart = normalizeCart(loadCart());
    saveCartSilently(cart);
    const el = document.getElementById('ftCartItems');
    const sub = document.getElementById('ftCartSub');
    const total = document.getElementById('ftCartTotal');
    const shipEl = document.getElementById('ftCartShipping');
    const payableEl = document.getElementById('ftCartPayable');
    if(!el) return;
    const count = cart.reduce((s,i)=>s+i.qty,0);
    const subtotal = cart.reduce((s,i)=>s+(Number(i.price)||0)*i.qty,0);
    const shipping = cart.length ? shippingFor(subtotal) : 0;
    const payable = subtotal + shipping;
    sub.textContent = count + (count===1?' item':' items');
    if (total) total.textContent = fmt(subtotal);
    if (shipEl) shipEl.textContent = shipping === 0 ? 'Free' : fmt(shipping);
    if (payableEl) payableEl.textContent = fmt(payable);
    if(cart.length===0){
      el.innerHTML = '<div style="padding:44px 10px;text-align:center;color:#5F6D7B"><div style="font-size:34px;margin-bottom:10px">&#128722;</div><div style="font-weight:700;color:#2E3946;margin-bottom:6px;font-size:16px">Your cart is empty</div><div style="font-size:14px;line-height:1.6">Add products to place your order.</div><a href="products.html#shop" style="display:inline-block;margin-top:16px;padding:12px 20px;background:#2E3946;color:#fff;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">Browse products</a></div>';
      return;
    }
    el.innerHTML = cart.map(item=>`
      <div style="display:flex;gap:14px;padding:16px 0;border-bottom:1px solid #E8EDF3;align-items:flex-start">
        <img src="${item.img}" alt="${item.name}" style="width:78px;height:78px;object-fit:contain;border-radius:10px;background:#fff;border:1px solid #EDF1F5;flex:0 0 78px">
        <div style="flex:1;min-width:0">
          <div style="font-weight:700;color:#2E3946;font-size:14px;line-height:1.35">${item.name}</div>
          <div style="font-size:12px;color:#6B7A8A;margin-top:4px">${fmt(item.price)} / ${item.unit}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:12px;gap:10px;flex-wrap:wrap">
            <div style="display:inline-flex;align-items:center;border:1px solid #D7DFE8;border-radius:8px;overflow:hidden;background:#fff">
              <button type="button" data-dec="${item.id}" aria-label="Decrease quantity" style="width:32px;height:32px;border:0;background:#F7F8FA;cursor:pointer;font-size:16px;color:#2E3946">-</button>
              <span style="width:34px;text-align:center;font-size:13px;font-weight:700;color:#2E3946">${item.qty}</span>
              <button type="button" data-inc="${item.id}" aria-label="Increase quantity" style="width:32px;height:32px;border:0;background:#F7F8FA;cursor:pointer;font-size:16px;color:#2E3946">+</button>
            </div>
            <div style="display:flex;align-items:center;gap:12px">
              <span style="font-size:15px;font-weight:700;color:#2E3946">${fmt(item.price * item.qty)}</span>
              <button type="button" data-remove="${item.id}" aria-label="Remove item" style="border:0;background:none;color:#8A96A5;cursor:pointer;font-size:12px;padding:4px;text-decoration:underline">Remove</button>
            </div>
          </div>
        </div>
      </div>`).join('');
    // Cart item actions are handled by delegated click handlers on the drawer.
  }
  function saveCartSilently(cart){
    try { localStorage.setItem('ft_cart', JSON.stringify(cart)); } catch(e){}
  }

  function updateCount(){
    const count = cartCount();
    document.querySelectorAll('[data-cart-count]').forEach(el=>{
      el.textContent = count;
      el.style.display = count>0 ? 'inline-flex' : 'none';
    });
  }

  const API_BASE = '/api';
  let CONFIG = { onlineEnabled:false, codEnabled:true, codAdvance:50, upiId:'', configured:false, shippingFee:40, freeShippingAbove:0, razorpayKeyId:'' };

  async function loadConfig(){
    try {
      const r = await fetch(API_BASE + '/config');
      if(r.ok) CONFIG = await r.json();
    } catch(e){}
    const modal = document.getElementById('ftCheckoutModal');
    if(modal && modal.style.display === 'flex'){
      refreshPaymentOptions();
      renderCheckoutSummary();
    }
  }
  function refreshPaymentOptions(){
    const noteAmt = document.getElementById('ftCodAdvanceNoteAmt');
    if(noteAmt) noteAmt.textContent = fmt(codAdvance()) + ' advance';
    const cardNote = document.getElementById('ftCodCardNote');
    if(cardNote) cardNote.textContent = 'Pay ' + fmt(codAdvance()) + ' advance now, balance on delivery';
    const onlineOpt = document.querySelector('.ftPayOpt[data-pay="online"]');
    if (onlineOpt) onlineOpt.style.display = CONFIG.onlineEnabled ? 'flex' : 'none';
    const payInput = document.getElementById('ftCoPay');
    if (payInput && !CONFIG.onlineEnabled && payInput.value === 'online') payInput.value = 'cod';
    const methods = document.getElementById('ftPayMethods');
    if (methods) methods.style.gridTemplateColumns = CONFIG.onlineEnabled ? 'repeat(auto-fit,minmax(210px,1fr))' : '1fr';
    if (typeof window.ftSyncPayMethodUI === 'function') window.ftSyncPayMethodUI();
    else {
      const b = document.getElementById('ftPlaceOrder');
      const sel = document.getElementById('ftCoPay');
      if(b && !b.disabled && sel && sel.value === 'cod') b.textContent = codButtonLabel();
    }
  }

    function shippingFor(subtotal){
    return (CONFIG.freeShippingAbove > 0 && subtotal >= CONFIG.freeShippingAbove) ? 0 : (Number(CONFIG.shippingFee) || 0);
  }

  function renderCheckoutSummary(){
    const cart = normalizeCart(loadCart());
    const subtotal = cart.reduce((s,i)=>s+i.price*i.qty,0);
    const shipping = cart.length ? shippingFor(subtotal) : 0;
    const total = subtotal + shipping;
    const pay = (document.getElementById('ftCoPay')||{}).value || 'cod';
    const isCod = pay === 'cod';
    const advance = isCod ? Math.min(codAdvance(), total) : 0;
    const balance = Math.max(0, total - advance);
    const el = document.getElementById('ftCoSummary');
    if(!el) return;
    el.innerHTML = cart.map(i=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:4px 0"><span>${escapeHtml(i.name)} × ${i.qty} (${fmt(i.price)} each)</span><strong>${fmt(i.price*i.qty)}</strong></div>`).join('')
      + `<div style="display:flex;justify-content:space-between;gap:12px;padding-top:8px;margin-top:6px;border-top:1px solid #E8EDF3;color:#5F6D7B"><span>Shipping</span><span>${shipping===0?'FREE':fmt(shipping)}</span></div>`
      + `<div style="display:flex;justify-content:space-between;gap:12px;padding-top:10px;margin-top:8px;border-top:1px solid #DCE2E9;font-weight:700;color:#2E3946"><span>Order total</span><span>${fmt(total)}</span></div>`
      + (isCod ? `<div style="margin-top:10px;padding:10px 12px;background:#F3F7FB;border:1px solid #DCE2E9;border-radius:6px">
          <div style="display:flex;justify-content:space-between;font-weight:700;color:#2E3946"><span>Advance to pay now</span><span>${fmt(advance)}</span></div>
          <div style="display:flex;justify-content:space-between;color:#5F6D7B;margin-top:4px"><span>Balance on delivery</span><span>${fmt(balance)}</span></div>
          <div style="font-size:12px;color:#5F6D7B;margin-top:6px">Cash on Delivery is confirmed after the ${fmt(advance)} advance is paid.</div>
        </div>` : '')
      + (CONFIG.freeShippingAbove > 0 && subtotal < CONFIG.freeShippingAbove ? `<div style="font-size:12px;color:#5F6D7B;margin-top:6px">Add ${fmt(CONFIG.freeShippingAbove - subtotal)} more for free shipping.</div>` : '');
  }

  function openCheckout(){
    const cart = loadCart();
    if(cart.length===0){ openCart(); return; }
    ensureCartUI();
    resetCheckout();
    renderCheckoutSummary();
    document.getElementById('ftCoErr').style.display='none';
    document.getElementById('ftCheckoutModal').style.display='flex';
    loadConfig();
  }
  function closeCheckout(){ const m=document.getElementById('ftCheckoutModal'); if(m) m.style.display='none'; }

  function showError(msg){ const e=document.getElementById('ftCoErr'); e.textContent=msg; e.style.display='block'; }
  function showProcessing(title, body){
    const step = document.getElementById('ftPayStep');
    document.getElementById('ftPayTitle').textContent = title;
    document.getElementById('ftPayBody').textContent = body;
    step.style.display='block';
    step.scrollIntoView({behavior:'auto', block:'nearest'});
  }
  function setBusy(busy, label){
    const btn = document.getElementById('ftPlaceOrder');
    btn.disabled = busy;
    btn.textContent = label;
    btn.style.opacity = busy ? '0.65' : '1';
  }

  function readCheckoutForm(){
    const val = id => (document.getElementById(id).value||'').trim();
    return {
      name: val('ftCoName'),
      phone: val('ftCoPhone'),
      email: val('ftCoEmail'),
      address1: val('ftCoAddr1'),
      address2: val('ftCoAddr2'),
      city: val('ftCoCity'),
      state: val('ftCoState'),
      pincode: val('ftCoPin'),
      note: val('ftCoNote'),
      pay: val('ftCoPay') || 'online'
    };
  }

  function validateForm(f, cart){
    if(cart.length===0) return 'Your cart is empty.';
    if(f.name.length < 2) return 'Please enter your full name.';
    if(!/^[6-9]\d{9}$/.test(f.phone.replace(/\D/g,'').slice(-10))) return 'Please enter a valid 10-digit Indian mobile number.';
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email)) return 'Please enter a valid email address (required for shipping).';
    if(f.address1.length < 5) return 'Please enter your complete delivery address.';
    if(!f.city) return 'Please enter your city.';
    if(!f.state) return 'Please select your state.';
    if(!/^[1-9]\d{5}$/.test(f.pincode)) return 'Please enter a valid 6-digit pincode.';
    return null;
  }

  function loadRazorpayScript(){
    if(window.Razorpay) return Promise.resolve();
    return new Promise((resolve, reject)=>{
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = resolve;
      s.onerror = ()=>reject(new Error('Could not load the secure payment window. Please try again.'));
      document.body.appendChild(s);
    });
  }

  function activeCheckoutContext(){
    try { return JSON.parse(sessionStorage.getItem('ft_cod_context') || 'null'); } catch(e){ return null; }
  }
  function saveCheckoutContext(ctx){
    try { sessionStorage.setItem('ft_cod_context', JSON.stringify(ctx)); } catch(e){}
  }
  function clearCheckoutContext(){
    try { sessionStorage.removeItem('ft_cod_context'); } catch(e){}
  }
  function codButtonLabelLocal(){ return codButtonLabel(); }

  async function placeOrder(){
    const cart = normalizeCart(loadCart());
    const f = readCheckoutForm();
    const errMsg = validateForm(f, cart);
    if(errMsg){ showError(errMsg); return; }
    const err = document.getElementById('ftCoErr');
    err.style.display='none';
    document.getElementById('ftPayStep').style.display='none';
    document.getElementById('ftAdvanceStep').style.display='none';
    clearCheckoutContext();
    setBusy(true, 'Creating your order…');

    const customer = {
      name:f.name, phone:f.phone, email:f.email, address1:f.address1, address2:f.address2,
      city:f.city, state:f.state, pincode:f.pincode, note:f.note
    };
    const subtotal = cart.reduce((sum,i)=>sum+i.price*i.qty,0);
    const shipping = cart.length ? shippingFor(subtotal) : 0;
    const total = subtotal + shipping;
    const advance = f.pay === 'cod' ? Math.min(codAdvance(), total) : 0;
    const fallbackOrder = { name:f.name, phone:f.phone, addr:[f.address1,f.address2,f.city,f.state,f.pincode].filter(Boolean).join(', '), note:f.note, pay:f.pay, cart, total, advance, balanceDue: Math.max(0,total-advance) };

    try {
      const res = await fetch(API_BASE + '/checkout', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ customer, items: cart.map(i=>({id:i.id, qty:i.qty})), paymentMethod: f.pay })
      });
      const data = await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.error || 'Checkout could not be started.');
      setBusy(false, f.pay === 'cod' ? codButtonLabelLocal() : 'Continue to payment');
      const context = { orderRef: data.orderRef, orderId: data.orderId, totals: data.totals, advanceAmount: data.advanceAmount || 0, balanceDue: data.balanceDue || 0, upiId: data.upiId || CONFIG.upiId || '', customer, cart, paymentMethod: f.pay };
      saveCheckoutContext(context);

      if(data.mode === 'cod_advance'){
        await loadRazorpayScript();
        showProcessing('Pay ' + fmt(data.advanceAmount) + ' advance', 'Complete the ' + fmt(data.advanceAmount) + ' advance payment securely. The remaining ' + fmt(data.balanceDue) + ' is payable on delivery.');
        const options = {
          key: data.razorpayKeyId || CONFIG.razorpayKeyId,
          amount: data.amount,
          currency: data.currency || 'INR',
          name: 'Gradina',
          description: fmt(data.advanceAmount) + ' COD advance — ' + data.orderId,
          order_id: data.razorpayOrderId,
          prefill: { name: f.name, email: f.email, contact: '+91' + f.phone.replace(/\D/g,'').slice(-10) },
          theme: { color: '#2E3946' },
          handler: function(response){
            verifyOnlinePayment(data.orderRef, response, customer, cart, data);
          },
          modal: {
            ondismiss: function(){
              document.getElementById('ftPayStep').style.display='none';
              showError('Advance payment was cancelled. You can try again.');
            }
          }
        };
        new window.Razorpay(options).open();
      } else if(f.pay === 'cod'){
        showCodAdvanceStep(context);
      } else {
        await loadRazorpayScript();
        showProcessing('Secure payment', 'Complete your payment securely. Do not close this page.');
        const options = {
          key: data.razorpayKeyId || CONFIG.razorpayKeyId,
          amount: data.amount,
          currency: data.currency || 'INR',
          name: 'Gradina',
          description: 'Order ' + data.orderId,
          order_id: data.razorpayOrderId,
          prefill: { name: f.name, email: f.email, contact: '+91' + f.phone.replace(/\D/g,'').slice(-10) },
          theme: { color: '#2E3946' },
          handler: function(response){
            verifyOnlinePayment(data.orderRef, response, customer, cart, data);
          },
          modal: {
            ondismiss: function(){
              document.getElementById('ftPayStep').style.display='none';
              showError('Payment was cancelled. You can try again.');
            }
          }
        };
        new window.Razorpay(options).open();
      }
    } catch(e){
      setBusy(false, f.pay === 'cod' ? codButtonLabelLocal() : 'Continue to payment');
      document.getElementById('ftPayStep').style.display='none';
      document.getElementById('ftAdvanceStep').style.display='none';
      showError(e.message);
      showWhatsAppFallback(fallbackOrder);
    }
  }

  function showCodAdvanceStep(ctx){
    const step = document.getElementById('ftAdvanceStep');
    const title = document.getElementById('ftAdvanceTitle');
    const body = document.getElementById('ftAdvanceBody');
    const adv = Number(ctx.advanceAmount) || codAdvance();
    const bal = Number(ctx.balanceDue) || 0;
    if(title) title.textContent = 'Pay ' + fmt(adv) + ' advance to confirm your order';
    if(body) body.innerHTML = 'Cash on Delivery orders require a <strong>' + fmt(adv) + ' advance</strong> before dispatch. Remaining <strong>' + fmt(bal) + '</strong> is payable when your order arrives.'
      + (ctx.upiId ? '<br>Pay via UPI to <strong>' + escapeHtml(ctx.upiId) + '</strong> and enter the reference below.' : '<br>Pay the advance by UPI and share the reference on WhatsApp, then confirm below.')
      + '<br><span style="font-size:12px;color:#5F6D7B">Order ID: ' + escapeHtml(ctx.orderId) + '</span>';
    if(step) step.style.display='block';
    step.scrollIntoView({behavior:'auto', block:'nearest'});
  }

  async function confirmCodAdvance(){
    const ctx = activeCheckoutContext();
    if(!ctx || !ctx.orderRef){ showError('Your checkout session expired. Please start again.'); return; }
    const btn = document.getElementById('ftAdvanceConfirm');
    btn.disabled = true;
    btn.textContent = 'Confirming your order…';
    try {
      const ref = (document.getElementById('ftAdvanceRef').value || '').trim();
      const res = await fetch(API_BASE + '/confirm-cod-advance', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ orderRef: ctx.orderRef, advanceReference: ref })
      });
      const data = await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.error || 'Could not confirm advance.');
      document.getElementById('ftAdvanceStep').style.display='none';
      clearCheckoutContext();
      finishOrder({
        orderId: data.orderId || ctx.orderId,
        paymentLabel: 'Cash on Delivery (' + fmt(data.advanceAmount || ctx.advanceAmount) + ' advance paid)',
        totals: data.totals || ctx.totals,
        shipment: data.shipment,
        customer: ctx.customer,
        cart: ctx.cart,
        advance: data.advanceAmount || ctx.advanceAmount,
        balanceDue: data.balanceDue != null ? data.balanceDue : ctx.balanceDue,
        advancePaid: true
      });
    } catch(e){
      showError(e.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'I have paid ₹' + codAdvance() + ' advance — confirm order';
    }
  }

  function sendWhatsAppAdvance(){
    const ctx = activeCheckoutContext();
    if(!ctx) return;
    const adv = Number(ctx.advanceAmount) || codAdvance();
    const bal = Number(ctx.balanceDue) || 0;
    const c = ctx.customer;
    let msg = 'Hello Gradina, I am paying the ' + fmt(adv) + ' advance for Cash on Delivery order ' + encodeURIComponent(ctx.orderId) + '.%0A%0A';
    ctx.cart.forEach((i,n)=>{ msg += (n+1) + '. ' + encodeURIComponent(i.name) + ' x ' + i.qty + ' - ' + fmt(i.price*i.qty) + '%0A'; });
    msg += '%0AOrder total: ' + fmt(ctx.totals.total) + '%0AAdvance paid: ' + fmt(adv) + '%0ABalance on delivery: ' + fmt(bal);
    if(ctx.upiId) msg += '%0AUPI ID: ' + encodeURIComponent(ctx.upiId);
    msg += '%0A%0AName: ' + encodeURIComponent(c.name) + '%0APhone: ' + encodeURIComponent(c.phone) + '%0AAddress: ' + encodeURIComponent([c.address1,c.address2,c.city,c.state,c.pincode].filter(Boolean).join(', '));
    window.open('https://wa.me/' + WA_NUMBER + '?text=' + msg, '_blank');
  }

  async function verifyOnlinePayment(orderRef, response, customer, cart, checkoutData){
    showProcessing('Verifying payment', 'Confirming payment and creating your shipment…');
    try {
      const res = await fetch(API_BASE + '/verify-payment', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          orderRef,
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature
        })
      });
      const data = await res.json().catch(()=>({}));
      if(!res.ok) throw new Error(data.error || 'Payment verification failed.');
      document.getElementById('ftPayStep').style.display='none';
      clearCheckoutContext();
      const isCodAdvance = checkoutData && checkoutData.mode === 'cod_advance';
      finishOrder({
        orderId: data.orderId,
        paymentLabel: isCodAdvance ? 'Cash on Delivery (' + fmt(data.advanceAmount) + ' advance paid)' : 'Online payment',
        paymentId: data.paymentId,
        totals: data.totals,
        shipment: data.shipment,
        customer, cart,
        advance: data.advanceAmount || 0,
        balanceDue: data.balanceDue || 0,
        advancePaid: isCodAdvance
      });
    } catch(e){
      document.getElementById('ftPayStep').style.display='none';
      showError('Payment was received but we could not complete your shipment: ' + e.message + ' Please contact us with your payment ID ' + response.razorpay_payment_id + '.');
    }
  }

  function saveOrderRecord(info){
    try {
      const orders = JSON.parse(localStorage.getItem('ft_orders')||'[]');
      const sh = info.shipment || {};
      const record = {
        id: info.orderId || ('ORD-' + Date.now().toString().slice(-8)),
        date: new Date().toISOString(),
        customer: {
          name: info.customer.name, phone: info.customer.phone, email: info.customer.email,
          address: [info.customer.address1, info.customer.address2, info.customer.city, info.customer.state, info.customer.pincode].filter(Boolean).join(', ')
        },
        items: info.cart.map(i=>({id:i.id, name:i.name, price:i.price, qty:i.qty, unit:i.unit})),
        total: info.totals ? info.totals.total : cartTotal(),
        subtotal: info.totals ? info.totals.subtotal : cartTotal(),
        shipping: info.totals ? info.totals.shipping : 0,
        payment: info.paymentLabel,
        paymentId: info.paymentId || '',
        advance: Number(info.advance) || 0,
        balanceDue: Number(info.balanceDue) || 0,
        advancePaid: !!info.advancePaid,
        note: info.customer.note || '',
        status: String(info.paymentLabel || '').indexOf('Cash on Delivery') >= 0 ? 'pending' : 'paid',
        source: 'website',
        shiprocketOrderId: sh.shiprocketOrderId || '',
        shipmentId: sh.shipmentId || '',
        awbCode: sh.awbCode || '',
        courierName: sh.courierName || ''
      };
      orders.unshift(record);
      localStorage.setItem('ft_orders', JSON.stringify(orders));
      return record;
    } catch(e){ return null; }
  }

  function finishOrder(info){
    const saved = saveOrderRecord(info);
    const sh = info.shipment || {};
    document.getElementById('ftPayStep').style.display='none';
    document.getElementById('ftCheckoutForm').style.display='none';
    document.getElementById('ftPlaceOrder').style.display='none';
    const success = document.getElementById('ftPaySuccess');
    const msg = document.getElementById('ftPaySuccessMsg');
    let html = 'Thank you, <strong>' + escapeHtml(info.customer.name) + '</strong>.<br>Your order for <strong>' + fmt(info.totals ? info.totals.total : cartTotal()) + '</strong> was placed with <strong>' + escapeHtml(info.paymentLabel) + '</strong>.';
    if(info.advance > 0) html += '<div style="margin-top:6px;font-size:13px;color:#5F6D7B"><strong>' + fmt(info.advance) + '</strong> advance received &bull; <strong>' + fmt(info.balanceDue) + '</strong> payable on delivery.</div>';
    if(saved) html += '<div style="margin-top:8px;font-size:13px;color:#5F6D7B">Order ID: <strong style="color:#2E3946">' + escapeHtml(saved.id) + '</strong></div>';
    if(sh.awbCode) html += '<div style="font-size:13px;color:#5F6D7B">Tracking (AWB): <strong style="color:#2E3946">' + escapeHtml(sh.awbCode) + '</strong>' + (sh.courierName ? ' via ' + escapeHtml(sh.courierName) : '') + '</div>';
    if(sh.warning) html += '<div style="margin-top:8px;font-size:12px;color:#8A5A00">' + escapeHtml(sh.warning) + '</div>';
    msg.innerHTML = html;
    success.style.display='block';
    document.getElementById('ftPayDone').onclick = function(){ closeCheckout(); resetCheckout(); };
    saveCart([]);
  }

  function showWhatsAppFallback(order){
    const step = document.getElementById('ftPayStep');
    document.getElementById('ftPayTitle').textContent = 'Order via WhatsApp';
    document.getElementById('ftPayBody').textContent = 'Online checkout is not active yet. You can still send your order details to us on WhatsApp.';
    step.style.display='block';
    let btn = document.getElementById('ftWaFallback');
    if(!btn){
      btn = document.createElement('button');
      btn.id = 'ftWaFallback';
      btn.textContent = 'Send order on WhatsApp';
      btn.style.cssText = 'margin-top:12px;width:100%;padding:12px 16px;border:1px solid #576675;border-radius:6px;background:#FFFFFF;color:#2E3946;font-family:Archivo;font-weight:700;font-size:14px;cursor:pointer';
      document.getElementById('ftPayBody').parentNode.appendChild(btn);
    }
    btn.onclick = function(){ sendWhatsAppOrder(order); };
  }

  function resetCheckout(){
    const form = document.getElementById('ftCheckoutForm');
    if(form) form.style.display='grid';
    const pay = document.getElementById('ftCoPay');
    if(pay) pay.value = 'cod';
    const btn = document.getElementById('ftPlaceOrder');
    if(btn){ btn.disabled=false; btn.style.opacity='1'; btn.textContent = codButtonLabel(); }
    const step = document.getElementById('ftPayStep');
    if(step) step.style.display='none';
    const advStep = document.getElementById('ftAdvanceStep');
    if(advStep) advStep.style.display='none';
    const advRef = document.getElementById('ftAdvanceRef');
    if(advRef) advRef.value='';
    clearCheckoutContext();
    const fb = document.getElementById('ftWaFallback'); if(fb) fb.remove();
    const success = document.getElementById('ftPaySuccess');
    if(success) success.style.display='none';
    ['ftCoName','ftCoPhone','ftCoEmail','ftCoAddr1','ftCoAddr2','ftCoCity','ftCoState','ftCoPin','ftCoNote'].forEach(id=>{ const el=document.getElementById(id); if(el) el.value=''; });
    const err = document.getElementById('ftCoErr'); if(err) err.style.display='none';
    refreshPaymentOptions();
    if (typeof window.ftSyncPayMethodUI === 'function') window.ftSyncPayMethodUI();
    renderCheckoutSummary();
  }

  function escapeHtml(s){ return String(s).replace(/[&<>\"']/g, function(m){ return ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;' })[m]; }); }

  function sendWhatsAppOrder(order){
    let msg = 'Hello Gradina, I would like to place an order:%0A%0A';
    order.cart.forEach((i,n)=>{ msg += (n+1) + '. ' + i.name + ' x ' + i.qty + ' - ' + fmt(i.price*i.qty) + '%0A'; });
    msg += '%0ATotal: ' + fmt(order.total) + '%0APayment method: ' + encodeURIComponent(order.pay);
    if(order.advance > 0) msg += '%0AAdvance: ' + fmt(order.advance) + '%0ABalance on delivery: ' + fmt(order.balanceDue);
    msg += '%0A%0AName: ' + encodeURIComponent(order.name) + '%0APhone: ' + encodeURIComponent(order.phone) + '%0AAddress: ' + encodeURIComponent(order.addr);
    if(order.note) msg += '%0ANote: ' + encodeURIComponent(order.note);
    msg += '%0A%0APlease confirm availability and delivery details.';
    window.open('https://wa.me/' + WA_NUMBER + '?text=' + msg, '_blank');
  }

  function injectCartButton(){
    // bind existing buttons first
    const existing = document.querySelectorAll('[data-cart-btn]');
    if(existing.length > 0){
      existing.forEach(b=>{ if(!b.__ftBound){ b.__ftBound=true; b.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openCart(); }); } });
      updateCount();
      return;
    }
    const header = document.querySelector('header');
    if(!header) return;
    const containers = header.querySelectorAll('div');
    let target = null;
    containers.forEach(d=>{ if(d.querySelector('.ftNavCta') || d.querySelector('.ftBurger')) target = d; });
    if(!target) return;
    const btn = document.createElement('button');
    btn.setAttribute('data-cart-btn','1');
    btn.setAttribute('aria-label','Open cart');
    btn.type = 'button';
    btn.style.cssText = "position:relative;display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(46,57,70,.55);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);cursor:pointer;color:#FFFFFF;box-shadow:0 4px 20px rgba(24,31,39,.25);pointer-events:auto";
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg><span data-cart-count style="display:none;position:absolute;top:-5px;right:-5px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#DCE2E9;color:#2E3946;font-size:11px;font-weight:700;line-height:20px;align-items:center;justify-content:center">0</span>';
    btn.addEventListener('click', function(e){ e.preventDefault(); e.stopPropagation(); openCart(); });
    target.insertBefore(btn, target.firstChild);
    updateCount();
  }

  function renderShopGrid(){
    const grid = document.getElementById('ftShopGrid');
    if(!grid) return;
    if(!PRODUCTS.length){
      grid.innerHTML = '<div style="padding:28px;border:1px solid #DCE2E9;border-radius:10px;background:#fff;color:#5F6D7B;font-family:Archivo,sans-serif">No products are available right now. Please check back soon.</div>';
      return;
    }
    grid.innerHTML = PRODUCTS.map(p=>`
      <article style="background:#FFFFFF;border:1px solid #DCE2E9;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 6px 24px rgba(46,57,70,.04)">
        <a href="product.html?id=${encodeURIComponent(p.id)}" style="display:flex;flex-direction:column;flex:1;text-decoration:none;color:inherit">
          <div style="aspect-ratio:1/1;background:#FFFFFF;display:flex;align-items:center;justify-content:center;padding:12px;overflow:hidden">
            <img src="${p.img}" alt="${p.name}" loading="lazy" style="width:100%;height:100%;object-fit:contain;display:block">
          </div>
          <div style="padding:18px 18px 10px;display:flex;flex-direction:column;gap:10px;flex:1">
            <div style="font-family:'Space Mono',monospace;font-size:10px;letter-spacing:.12em;color:#576675;text-transform:uppercase">${p.category}</div>
            <h3 style="margin:0;font-family:'Archivo';font-size:20px;line-height:1.25;color:#2E3946;font-weight:700">${p.name}</h3>
            <p style="margin:0;font-size:14px;line-height:1.6;color:#5F6D7B;flex:1">${p.note}</p>
            <span style="font-family:'Archivo';font-size:13px;font-weight:700;color:#2E3946;text-decoration:underline;text-underline-offset:3px">View details &rarr;</span>
          </div>
        </a>
        <div style="padding:4px 18px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px">
          <div>
            <div style="font-size:22px;font-weight:800;color:#2E3946">${fmt(p.price)}</div>
            <div style="font-size:12px;color:#5F6D7B">per ${p.unit}</div>
          </div>
          <button data-add="${p.id}" style="padding:12px 18px;border:0;border-radius:6px;background:#DCE2E9;color:#2E3946;font-family:'Archivo';font-weight:700;font-size:14px;cursor:pointer;white-space:nowrap">Add to cart</button>
        </div>
      </article>`).join('');
    grid.querySelectorAll('[data-add]').forEach(b=>b.addEventListener('click',()=>addToCart(b.getAttribute('data-add'),1)));
  }

  window.ftShop = {addToCart, openCart};
  document.addEventListener('click', function(e){
    var btn = e.target && e.target.closest ? e.target.closest('[data-cart-btn]') : null;
    if(btn){ e.preventDefault(); e.stopPropagation(); openCart(); }
  });
  function init(){
    ensureCartUI();
    injectCartButton();
    renderShopGrid();
    updateCount();
    syncProductsFromServer();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', init); else init();
  // also run after a short delay in case framework re-renders header
  setTimeout(init, 800);
  setTimeout(init, 2000);
  window.ftShop = {addToCart, openCart, renderCart, updateCount};
})();
