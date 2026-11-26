import crypto from 'crypto';
import { Router } from 'express';
import Razorpay from 'razorpay';
import { z } from 'zod';
import Booking from '../models/Booking.js';
import { ID_RE } from '../constants.js';
import { HttpError, asyncHandler } from '../middleware/error.js';
import { protect, requireRole } from '../middleware/auth.js';
import { notify } from './bookings.js';

/**
 * Payment flow (Razorpay Standard Checkout)
 *   1. Worker accepts the job            -> booking.status = accepted
 *   2. POST /order   (server)            -> creates a Razorpay order for booking.amount
 *   3. Browser opens Razorpay checkout   -> customer pays
 *   4. POST /verify  (server)            -> HMAC signature check, then status = paid
 *   5. POST /webhook (Razorpay -> server) -> safety net if the customer closes the tab after paying
 *
 * With no keys in .env (and NODE_ENV != production) the API runs in DEMO mode:
 * the same endpoints work but no real money moves, so you can build the UI end to end.
 */
const live = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
const demoAllowed = () => !live() && process.env.NODE_ENV !== 'production';

let client;
const razorpay = () =>
  (client ||= new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET }));

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

const router = Router();
router.use(protect, requireRole('customer'));

const orderSchema = z.object({ bookingId: z.string().regex(ID_RE, 'Invalid job') });
const verifySchema = orderSchema.extend({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().optional(),
});

router.post(
  '/order',
  asyncHandler(async (req, res) => {
    const { bookingId } = orderSchema.parse(req.body);
    const booking = await Booking.findOne({ _id: bookingId, customer: req.user._id });
    if (!booking) throw new HttpError(404, 'Job not found');
    if (booking.status !== 'accepted') throw new HttpError(409, 'You can pay once the worker has accepted this job');

    if (live()) {
      const order = await razorpay().orders.create({
        amount: Math.round(booking.amount * 100), // paise
        currency: 'INR',
        receipt: `bk_${booking.id}`,
        notes: { bookingId: booking.id },
      });
      booking.set('payment.orderId', order.id);
      await booking.save();
      return res.json({
        mock: false,
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        prefill: { name: req.user.name, email: req.user.email, contact: req.user.phone || '' },
      });
    }

    if (!demoAllowed()) throw new HttpError(503, 'Payments are not set up yet. Please try again later.');
    booking.set('payment.orderId', `mock_${booking.id}`);
    await booking.save();
    res.json({ mock: true, orderId: booking.payment.orderId, amount: Math.round(booking.amount * 100), currency: 'INR' });
  })
);

router.post(
  '/verify',
  asyncHandler(async (req, res) => {
    const d = verifySchema.parse(req.body);
    const booking = await Booking.findOne({ _id: d.bookingId, customer: req.user._id });
    if (!booking) throw new HttpError(404, 'Job not found');
    if (booking.status === 'paid') return res.json({ booking }); // idempotent
    if (booking.status !== 'accepted') throw new HttpError(409, 'This job is not waiting for payment');
    if (!booking.payment?.orderId || booking.payment.orderId !== d.razorpay_order_id) {
      throw new HttpError(400, 'Payment does not match this job');
    }

    if (live()) {
      const expected = hmac(process.env.RAZORPAY_KEY_SECRET, `${d.razorpay_order_id}|${d.razorpay_payment_id}`);
      if (!d.razorpay_signature || !safeEqual(expected, d.razorpay_signature)) {
        throw new HttpError(400, 'Payment verification failed. If money was deducted it will be refunded.');
      }
    } else if (!demoAllowed()) {
      throw new HttpError(503, 'Payments are not set up yet.');
    }

    const updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'accepted' },
      { $set: { status: 'paid', 'payment.paymentId': d.razorpay_payment_id, 'payment.paidAt': new Date(), 'payment.mock': !live() } },
      { new: true }
    );
    if (updated) {
      notify(req, booking.worker, {
        bookingId: String(booking._id),
        status: 'paid',
        message: `${req.user.name} paid for "${booking.title}". You can start the job.`,
      });
    }
    res.json({ booking: updated || booking });
  })
);

export default router;

/** Razorpay webhook. Mounted in app.js BEFORE express.json() because the signature needs the raw body. */
export async function webhookHandler(req, res) {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return res.status(503).end();
    const signature = req.headers['x-razorpay-signature'];
    if (!signature || !safeEqual(hmac(secret, req.body), signature)) return res.status(400).end();

    const event = JSON.parse(req.body.toString('utf8'));
    if (['payment.captured', 'order.paid'].includes(event.event)) {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        const booking = await Booking.findOneAndUpdate(
          { 'payment.orderId': payment.order_id, status: 'accepted' },
          { $set: { status: 'paid', 'payment.paymentId': payment.id, 'payment.paidAt': new Date(), 'payment.mock': false } },
          { new: true }
        );
        if (booking) {
          req.app.get('io')?.to(`user:${booking.worker}`).emit('booking:update', {
            bookingId: String(booking._id),
            status: 'paid',
            message: `A customer paid for "${booking.title}". You can start the job.`,
          });
        }
      }
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Webhook error', err);
    res.status(500).end();
  }
}
