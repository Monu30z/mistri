import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, select: false },
    phone: { type: String, trim: true },
    role: { type: String, enum: ['customer', 'worker'], default: 'customer' },
    city: { type: String, trim: true, maxlength: 60 },

    // Worker-only fields
    profession: { type: String, trim: true },
    skills: [{ type: String, trim: true }],
    bio: { type: String, trim: true, maxlength: 600 },
    hourlyRate: { type: Number, min: 0 },
    experienceYears: { type: Number, min: 0, default: 0 },
    available: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    jobsDone: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, profession: 1, city: 1 });
userSchema.index({ role: 1, ratingAvg: -1 });

userSchema.pre('save', async function () {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.matchesPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

export default mongoose.models.User || mongoose.model('User', userSchema);
