const lib = require('./_lib');

/* Finalise a Cash on Delivery order after the customer confirms the ₹50 advance payment. */
module.exports = async function handler(req, res) {
  if (lib.handleOptions(req, res)) return;
  if (req.method !== 'POST') return lib.send(res, 405, { error: 'Method not allowed' });

  try {
    const cfg = lib.getConfig();
    const body = await lib.readBody(req);
    const order = lib.verifyOrderRef(body.orderRef, cfg.signingSecret);
    if (order.paymentMethod !== 'cod') throw new Error('Invalid payment mode for this order.');
    const advanceAmount = Number(order.advanceAmount) || 0;
    const balanceDue = Number(order.balanceDue) || 0;

    const shipment = await lib.createShiprocketShipment(order, cfg);
    await lib.appendOrderToSheet({
      orderId: order.orderId,
      customer: order.customer,
      items: order.items,
      totals: order.totals,
      paymentMethod: 'cod',
      paymentStatus: advanceAmount > 0 ? 'Advance Paid (COD)' : 'COD',
      advanceAmount,
      advancePaid: true,
      advanceReference: String(body.advanceReference || '').slice(0, 120),
      balanceDue,
      shipment
    }, cfg);

    return lib.send(res, 200, {
      orderId: order.orderId,
      totals: order.totals,
      advanceAmount,
      balanceDue,
      advancePaid: true,
      shipment
    });
  } catch (e) {
    return lib.send(res, 400, { error: e.message || 'Could not confirm advance payment.' });
  }
};
