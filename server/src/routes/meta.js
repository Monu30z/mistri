import { Router } from 'express';
import User from '../models/User.js';
import Review from '../models/Review.js';
import Booking from '../models/Booking.js';
import { PROFESSIONS } from '../constants.js';
import { asyncHandler } from '../middleware/error.js';

const router = Router();

// Public: category list + live site numbers for the home page
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const [workers, reviews, jobs, cities] = await Promise.all([
      User.countDocuments({ role: 'worker' }),
      Review.countDocuments(),
      Booking.countDocuments({ status: 'completed' }),
      User.distinct('city', { role: 'worker' }),
    ]);
    res.json({ professions: PROFESSIONS, stats: { workers, reviews, jobs, cities: cities.length } });
  })
);

export default router;
