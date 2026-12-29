const lib = require('./_lib');

module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'POST') return lib.send(res, 405, { error: 'Method not allowed' });

  try {
    const cfg = lib.getConfig();
    const body = await lib.readBody(req);
    const order = lib.verifyOrderRef(body.orderRef, cfg.signingSecret);
    const isCodAdvance = order.paymentMethod === 'cod' && Number(order.advanceAmount) > 0;
    if (order.paymentMethod !== 'online' && !isCodAdvance) throw new Error('Invalid payment mode for this order.');

    const razorpayOrderId = String(body.razorpay_order_id || '');
    const razorpayPaymentId = String(body.razorpay_payment_id || '');
    const razorpaySignature = String(body.razorpay_signature || '');
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new Error('Missing Razorpay payment response.');
    }

    lib.verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, cfg);
    const payment = await lib.ensurePaymentCaptured(razorpayPaymentId, cfg);
    const expectedAmount = isCodAdvance ? Math.round(Number(order.advanceAmount) * 100) : Math.round(order.totals.total * 100);
    if (payment.amount && payment.amount !== expectedAmount) {
      throw new Error('Paid amount does not match the expected amount.');
    }

    const shipment = await lib.createShiprocketShipment(order, cfg);
    await lib.appendOrderToSheet({
      orderId: order.orderId,
      customer: order.customer,
      items: order.items,
      totals: order.totals,
      paymentMethod: order.paymentMethod,
      paymentStatus: isCodAdvance ? 'Advance Paid (COD)' : payment.status,
      paymentId: razorpayPaymentId,
      advanceAmount: isCodAdvance ? Number(order.advanceAmount) : 0,
      advancePaid: isCodAdvance,
      balanceDue: isCodAdvance ? Number(order.balanceDue) : 0,
      shipment
    }, cfg);
    return lib.send(res, 200, {
      orderId: order.orderId,
      paymentId: razorpayPaymentId,
      paymentStatus: payment.status,
      mode: isCodAdvance ? 'cod_advance' : 'online',
      advanceAmount: isCodAdvance ? Number(order.advanceAmount) : 0,
      balanceDue: isCodAdvance ? Number(order.balanceDue) : 0,
      totals: order.totals,
      shipment
    });
  } catch (e) {
    return lib.send(res, 400, { error: e.message || 'Payment verification failed.' });
  }
};
