import mongoose from 'mongoose';

const { Schema } = mongoose;

export const STATUSES = ['pending', 'accepted', 'paid', 'completed', 'rejected', 'cancelled'];

const bookingSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    worker: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    scheduledAt: { type: Date, required: true },
    hours: { type: Number, required: true, min: 1, max: 24 },
    rate: { type: Number, required: true }, // hourly rate frozen at booking time
    amount: { type: Number, required: true }, // INR, computed on the server only
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    payment: {
      orderId: String,
      paymentId: String,
      paidAt: Date,
      mock: Boolean,
    },
    completedAt: Date,
    reviewed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.Booking || mongoose.model('Booking', bookingSchema);
