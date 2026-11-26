import { Router } from "express";
import { z } from "zod";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import { ID_RE } from "../constants.js";
import { HttpError, asyncHandler } from "../middleware/error.js";
import { protect, requireRole } from "../middleware/auth.js";

const router = Router();
router.use(protect);

const objectId = z.string().regex(ID_RE, "Invalid id");

const createSchema = z.object({
  workerId: objectId,
  title: z.string().trim().min(3, "Add a short job title").max(100),
  description: z.string().trim().max(1000).optional().default(""),
  address: z
    .string()
    .trim()
    .min(5, "Enter the address where the work is needed")
    .max(250),
  scheduledAt: z.coerce
    .date({ invalid_type_error: "Pick a date and time" })
    .refine((d) => d.getTime() > Date.now(), "Pick a time in the future"),
  hours: z.coerce
    .number()
    .min(1, "Book at least 1 hour")
    .max(24, "Book at most 24 hours"),
});

// Who may move a booking to which status. Customer pays through /api/payments, not here.
const TRANSITIONS = {
  accept: {
    by: "worker",
    from: ["pending"],
    to: "accepted",
    text: "accepted your request. You can pay now.",
  },
  reject: {
    by: "worker",
    from: ["pending"],
    to: "rejected",
    text: "declined your request.",
  },
  complete: {
    by: "worker",
    from: ["paid"],
    to: "completed",
    text: "marked the job as done. Leave a review!",
  },
  cancel: {
    by: "customer",
    from: ["pending", "accepted"],
    to: "cancelled",
    text: "cancelled the job request.",
  },
};

export const notify = (req, userId, payload) =>
  req.app.get("io")?.to(`user:${userId}`).emit("booking:update", payload);

router.post(
  "/",
  requireRole("customer"),
  asyncHandler(async (req, res) => {
    const d = createSchema.parse(req.body);
    const worker = await User.findOne({ _id: d.workerId, role: "worker" });
    if (!worker) throw new HttpError(404, "Worker not found");
    if (!worker.available)
      throw new HttpError(
        409,
        `${worker.name} is not taking new jobs right now`,
      );

    const booking = await Booking.create({
      customer: req.user._id,
      worker: worker._id,
      title: d.title,
      description: d.description,
      address: d.address,
      scheduledAt: d.scheduledAt,
      hours: d.hours,
      rate: worker.hourlyRate,
      amount: Math.round(worker.hourlyRate * d.hours), // price is always computed here
    });
    notify(req, worker._id, {
      bookingId: String(booking._id),
      status: "pending",
      message: `${req.user.name} sent you a new job request: ${booking.title}`,
    });
    res.status(201).json({ booking });
  }),
);

router.get(
  "/mine",
  asyncHandler(async (req, res) => {
    const as = req.user.role === "worker" ? "worker" : "customer";
    const bookings = await Booking.find({ [as]: req.user._id })
      .sort("-createdAt")
      .limit(100)
      .populate("customer", "name city")
      .populate("worker", "name city profession ratingAvg")
      .lean();
    res.json({ bookings });
  }),
);

router.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const { action } = z
      .object({ action: z.enum(["accept", "reject", "complete", "cancel"]) })
      .parse(req.body);
    if (!ID_RE.test(req.params.id)) throw new HttpError(404, "Job not found");

    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new HttpError(404, "Job not found");

    const isWorker = booking.worker.equals(req.user._id);
    const isCustomer = booking.customer.equals(req.user._id);
    if (!isWorker && !isCustomer)
      throw new HttpError(403, "This job does not belong to you");

    const rule = TRANSITIONS[action];
    if (
      (rule.by === "worker" && !isWorker) ||
      (rule.by === "customer" && !isCustomer)
    ) {
      throw new HttpError(403, "You cannot do this on this job");
    }

    // Atomic: only moves if it is still in an allowed state (no double clicks / races)
    const set = { status: rule.to };
    if (action === "complete") set.completedAt = new Date();
    const updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: { $in: rule.from } },
      { $set: set },
      { new: true },
    );
    if (!updated)
      throw new HttpError(409, `This job is already ${booking.status}`);

    if (action === "complete")
      await User.updateOne({ _id: booking.worker }, { $inc: { jobsDone: 1 } });

    const other = isWorker ? booking.customer : booking.worker;
    notify(req, other, {
      bookingId: String(booking._id),
      status: rule.to,
      message: `${req.user.name} ${rule.text}`,
    });
    res.json({ booking: updated });
  }),
);

export default router;
