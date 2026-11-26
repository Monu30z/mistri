import { Router } from 'express';
import { z } from 'zod';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import Review from '../models/Review.js';
import { ID_RE } from '../constants.js';
import { HttpError, asyncHandler } from '../middleware/error.js';
import { protect, requireRole } from '../middleware/auth.js';
import { notify } from './bookings.js';

const router = Router();

const schema = z.object({
  bookingId: z.string().regex(ID_RE, 'Invalid job'),
  rating: z.coerce.number().int().min(1, 'Choose a star rating').max(5),
  comment: z.string().trim().max(600, 'Keep your review under 600 characters').optional().default(''),
});

// Only the customer of a COMPLETED job can review it, once. That keeps ratings honest.
router.post(
  '/',
  protect,
  requireRole('customer'),
  asyncHandler(async (req, res) => {
    const d = schema.parse(req.body);
    const booking = await Booking.findOne({ _id: d.bookingId, customer: req.user._id });
    if (!booking) throw new HttpError(404, 'Job not found');
    if (booking.status !== 'completed') throw new HttpError(409, 'You can review a job once the worker marks it as done');
    if (booking.reviewed) throw new HttpError(409, 'You already reviewed this job');

    const review = await Review.create({
      booking: booking._id,
      customer: req.user._id,
      worker: booking.worker,
      rating: d.rating,
      comment: d.comment,
    });
    booking.reviewed = true;
    await booking.save();

    const [agg] = await Review.aggregate([
      { $match: { worker: booking.worker } },
      { $group: { _id: '$worker', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await User.updateOne(
      { _id: booking.worker },
      { ratingAvg: Math.round(agg.avg * 10) / 10, ratingCount: agg.count }
    );

    notify(req, booking.worker, {
      bookingId: String(booking._id),
      status: 'reviewed',
      message: `${req.user.name} gave you ${d.rating} star${d.rating > 1 ? 's' : ''}.`,
    });
    res.status(201).json({ review });
  })
);

export default router;
