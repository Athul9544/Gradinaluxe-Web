const lib = require('./_lib');

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'POST') return lib.send(res, 405, { error: 'Method not allowed' });

  try {
    const cfg = lib.getConfig();
    const body = await lib.readBody(req);
    const customer = lib.validateCustomer(body.customer);
    const items = lib.validateItems(body.items, lib.getCatalog());
    const totals = lib.calculateTotals(items, cfg, body.coupon);
    const paymentMethod = body.paymentMethod === 'cod' ? 'cod' : 'online';
    const orderId = lib.makeOrderId();

    if (paymentMethod === 'cod' && !cfg.codEnabled) {
      return lib.send(res, 400, { error: 'Cash on Delivery is currently unavailable.' });
    }

    const advanceAmount = paymentMethod === 'cod' ? Math.min(cfg.codAdvance, totals.total) : 0;
    const balanceDue = paymentMethod === 'cod' ? Math.max(0, totals.total - advanceAmount) : 0;
    const orderRef = lib.signOrderRef({
      orderId, customer, items, totals, paymentMethod, advanceAmount, balanceDue, iat: Date.now()
    }, cfg.signingSecret);

    if (paymentMethod === 'online' || (advanceAmount > 0 && cfg.razorpayKeyId && cfg.razorpayKeySecret)) {
      const payAmount = paymentMethod === 'cod' ? advanceAmount : totals.total;
      const rzpOrder = await lib.createRazorpayOrder(Math.round(payAmount * 100), orderId, cfg);
      return lib.send(res, 200, {
        mode: paymentMethod === 'cod' ? 'cod_advance' : 'online',
        orderRef,
        orderId,
        razorpayOrderId: rzpOrder.id,
        razorpayKeyId: cfg.razorpayKeyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency || 'INR',
        totals,
        advanceAmount,
        balanceDue,
        upiId: cfg.upiId
      });
    }

    // COD with ₹50 advance: shipment and sheet entry happen only after the advance is confirmed.
    return lib.send(res, 200, {
      mode: 'cod',
      orderRef,
      orderId,
      totals,
      advanceAmount,
      balanceDue,
      advanceRequired: advanceAmount > 0,
      upiId: cfg.upiId
    });
  } catch (e) {
    return lib.send(res, 400, { error: e.message || 'Checkout failed.' });
  }
};
