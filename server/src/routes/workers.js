import { Router } from "express";
import { z } from "zod";
import User from "../models/User.js";
import Review from "../models/Review.js";
import { asyncHandler, HttpError } from "../middleware/error.js";
import { ID_RE } from "../constants.js";

const router = Router();

// Never expose email / phone publicly. People talk through the in-app chat.
const PUBLIC_FIELDS = "-password -email -phone -__v";
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const listQuery = z.object({
  q: z.string().trim().max(60).optional(),
  profession: z.string().trim().max(40).optional(),
  city: z.string().trim().max(60).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z
    .enum(["rating", "price_asc", "price_desc", "experience"])
    .default("rating"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(12),
});

const SORTS = {
  rating: { ratingAvg: -1, ratingCount: -1, _id: 1 },
  price_asc: { hourlyRate: 1, _id: 1 },
  price_desc: { hourlyRate: -1, _id: 1 },
  experience: { experienceYears: -1, _id: 1 },
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const filter = { role: "worker" };
    if (q.profession) filter.profession = q.profession;
    if (q.city) filter.city = new RegExp(escapeRegex(q.city), "i");
    if (q.minRating) filter.ratingAvg = { $gte: q.minRating };
    if (q.q) {
      const rx = new RegExp(escapeRegex(q.q), "i");
      filter.$or = [
        { name: rx },
        { profession: rx },
        { skills: rx },
        { bio: rx },
      ];
    }
    const [items, total] = await Promise.all([
      User.find(filter)
        .select(PUBLIC_FIELDS)
        .sort(SORTS[q.sort])
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      User.countDocuments(filter),
    ]);
    res.json({ items, total, page: q.page, pages: Math.ceil(total / q.limit) });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (!ID_RE.test(req.params.id))
      throw new HttpError(404, "Worker not found");
    const worker = await User.findOne({ _id: req.params.id, role: "worker" })
      .select(PUBLIC_FIELDS)
      .lean();
    if (!worker) throw new HttpError(404, "Worker not found");
    const reviews = await Review.find({ worker: worker._id })
      .sort("-createdAt")
      .limit(30)
      .populate("customer", "name city")
      .lean();
    res.json({ worker, reviews });
  }),
);

export default router;
