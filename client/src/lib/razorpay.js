import { api } from '../api/client.js';

function loadCheckout() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.body.appendChild(s);
  });
}

/**
 * Pays for an accepted booking.
 * Server creates the order -> Razorpay checkout opens -> server verifies the signature.
 * In DEMO mode (no keys on the server) the checkout step is skipped and no money moves.
 */
export async function payForBooking(booking) {
  const order = await api('/payments/order', { method: 'POST', body: { bookingId: booking._id } });
  const verify = (extra) => api('/payments/verify', { method: 'POST', body: { bookingId: booking._id, ...extra } });

  if (order.mock) {
    return verify({ razorpay_order_id: order.orderId, razorpay_payment_id: `mock_pay_${Date.now()}` });
  }

  await loadCheckout();
  return new Promise((resolve, reject) => {
    const rz = new window.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: 'Mistri',
      description: booking.title,
      prefill: order.prefill,
      theme: { color: '#0F2A33' },
      handler: (response) => verify(response).then(resolve, reject),
      modal: { ondismiss: () => reject(new Error('Payment was cancelled')) },
    });
    rz.on('payment.failed', (r) => reject(new Error(r.error?.description || 'Payment failed. Please try again.')));
    rz.open();
  });
}
