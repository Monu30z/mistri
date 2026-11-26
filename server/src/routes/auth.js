import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import User from "../models/User.js";
import { PROFESSIONS } from "../constants.js";
import { HttpError, asyncHandler } from "../middleware/error.js";
import { protect, signToken } from "../middleware/auth.js";

const router = Router();

// Slow down password guessing / signup spam
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again in a few minutes." },
});

const toSkills = (v) =>
  (Array.isArray(v) ? v : String(v || "").split(","))
    .map((s) => String(s).trim().slice(0, 30))
    .filter(Boolean)
    .slice(0, 12);

const phone = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s]{7,15}$/, "Enter a valid phone number")
  .optional()
  .or(z.literal(""));

const workerFields = {
  profession: z
    .enum(PROFESSIONS, {
      errorMap: () => ({ message: "Choose your profession" }),
    })
    .optional(),
  hourlyRate: z.coerce
    .number({ invalid_type_error: "Enter your hourly rate" })
    .min(50, "Minimum rate is ₹50 per hour")
    .max(10000)
    .optional(),
  experienceYears: z.coerce.number().min(0).max(60).optional(),
  skills: z.union([z.string(), z.array(z.string())]).optional(),
  bio: z
    .string()
    .trim()
    .max(600, "Keep your bio under 600 characters")
    .optional(),
};

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Enter your full name").max(80),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(72),
    phone,
    city: z.string().trim().min(2, "Enter your city").max(60),
    role: z.enum(["customer", "worker"]).default("customer"),
    ...workerFields,
  })
  .superRefine((d, ctx) => {
    if (d.role !== "worker") return;
    if (!d.profession)
      ctx.addIssue({
        code: "custom",
        path: ["profession"],
        message: "Choose your profession",
      });
    if (!d.hourlyRate)
      ctx.addIssue({
        code: "custom",
        path: ["hourlyRate"],
        message: "Enter your hourly rate",
      });
  });

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone,
  city: z.string().trim().min(2).max(60).optional(),
  available: z.boolean().optional(),
  ...workerFields,
});

router.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const d = registerSchema.parse(req.body);
    if (await User.exists({ email: d.email })) {
      throw new HttpError(
        409,
        "An account with this email already exists. Try signing in.",
      );
    }
    const doc = {
      name: d.name,
      email: d.email,
      password: d.password,
      phone: d.phone || undefined,
      city: d.city,
      role: d.role,
    };
    if (d.role === "worker") {
      Object.assign(doc, {
        profession: d.profession,
        hourlyRate: d.hourlyRate,
        experienceYears: d.experienceYears ?? 0,
        skills: toSkills(d.skills),
        bio: d.bio || "",
      });
    }
    const user = await User.create(doc);
    res.status(201).json({ token: signToken(user.id), user });
  }),
);

router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.matchesPassword(password))) {
      throw new HttpError(401, "Incorrect email or password");
    }
    res.json({ token: signToken(user.id), user });
  }),
);

router.get("/me", protect, (req, res) => res.json({ user: req.user }));

router.patch(
  "/me",
  protect,
  asyncHandler(async (req, res) => {
    const d = updateSchema.parse(req.body);
    const user = req.user;
    if (d.name !== undefined) user.name = d.name;
    if (d.phone !== undefined) user.phone = d.phone || undefined;
    if (d.city !== undefined) user.city = d.city;
    if (user.role === "worker") {
      if (d.profession !== undefined) user.profession = d.profession;
      if (d.hourlyRate !== undefined) user.hourlyRate = d.hourlyRate;
      if (d.experienceYears !== undefined)
        user.experienceYears = d.experienceYears;
      if (d.skills !== undefined) user.skills = toSkills(d.skills);
      if (d.bio !== undefined) user.bio = d.bio;
      if (d.available !== undefined) user.available = d.available;
    }
    await user.save();
    res.json({ user });
  }),
);

export default router;
