import 'dotenv/config';
import mongoose from 'mongoose';
import User from './models/User.js';
import Booking from './models/Booking.js';
import Review from './models/Review.js';
import { connectDB } from './config/db.js';

// Demo data so the site is not empty on first run:  npm run seed
// Every demo account uses the password below. Re-running replaces the demo data only.
const PASSWORD = 'Password@123';
const DOMAIN = '@demo.mistri.dev';

const customers = [
  { name: 'Asha Verma', city: 'Lucknow' },
  { name: 'Rohit Srivastava', city: 'Lucknow' },
  { name: 'Meera Kapoor', city: 'Kanpur' },
];

const workers = [
  ['Ramesh Yadav', 'Plumber', 'Lucknow', 350, 12, ['Leak repair', 'Bathroom fitting', 'Water tank'], 'Fixes leaking taps, pipes and geysers the same day. Own tools and spare fittings.'],
  ['Imran Ansari', 'Electrician', 'Lucknow', 400, 9, ['Wiring', 'Inverter', 'Fan and light fitting'], 'Licensed for house wiring, MCB boards and inverter installation. Neat, safe work.'],
  ['Sunil Vishwakarma', 'Carpenter', 'Lucknow', 450, 15, ['Modular kitchen', 'Door repair', 'Wardrobes'], 'Custom furniture and quick door or window repairs. Free measurement visit.'],
  ['Pooja Devi', 'House Cleaner', 'Lucknow', 250, 6, ['Deep cleaning', 'Kitchen', 'Sofa cleaning'], 'Deep cleaning for flats and houses. Brings her own machines and supplies.'],
  ['Arvind Maurya', 'AC Technician', 'Lucknow', 500, 8, ['AC service', 'Gas refill', 'Installation'], 'Split and window AC service, gas refill and installation for all major brands.'],
  ['Deepak Rawat', 'Painter', 'Kanpur', 380, 11, ['Interior', 'Waterproofing', 'Texture'], 'Interior and exterior painting with clean finishing and no mess left behind.'],
  ['Mohd. Salim', 'Mechanic', 'Lucknow', 420, 14, ['Bike service', 'Car check-up', 'Doorstep repair'], 'Two and four wheeler repairs at your doorstep. Honest estimates before work starts.'],
  ['Kavita Singh', 'Gardener', 'Kanpur', 300, 5, ['Lawn care', 'Terrace garden', 'Pruning'], 'Sets up and maintains terrace and balcony gardens. Plant advice included.'],
  ['Rakesh Tiwari', 'Mason', 'Lucknow', 550, 20, ['Tiling', 'Plaster', 'Boundary wall'], 'Tile laying, plastering and small construction jobs with a trained helper team.'],
  ['Zoya Khan', 'Appliance Repair', 'Delhi', 450, 7, ['Washing machine', 'Fridge', 'Microwave'], 'Repairs washing machines, fridges and microwaves. 30 day warranty on parts.'],
  ['Anil Pandey', 'Electrician', 'Kanpur', 380, 6, ['Switchboards', 'Short circuit', 'CCTV'], 'Fast fault finding for short circuits and tripping MCBs. CCTV wiring too.'],
  ['Santosh Kumar', 'Plumber', 'Delhi', 400, 10, ['Water filter', 'Drainage', 'Kitchen sink'], 'Blocked drains, kitchen sink and RO or water filter installation.'],
];

const REVIEWS = [
  [5, 'Reached on time and fixed it in under an hour. Very polite.'],
  [5, 'Neat work and fair price. Will call again.'],
  [4, 'Good work. Came a little late but let me know in advance.'],
  [5, 'Explained the problem clearly before starting. Highly recommended.'],
  [4, 'Job done well, cleaned up after himself.'],
  [3, 'Work was fine but it took longer than the estimate.'],
];

await connectDB(process.env.MONGO_URI);

const old = await User.find({ email: new RegExp(`${DOMAIN.replace('.', '\\.')}$`) }).select('_id');
const oldIds = old.map((u) => u._id);
await Promise.all([
  Booking.deleteMany({ $or: [{ customer: { $in: oldIds } }, { worker: { $in: oldIds } }] }),
  Review.deleteMany({ $or: [{ customer: { $in: oldIds } }, { worker: { $in: oldIds } }] }),
  User.deleteMany({ _id: { $in: oldIds } }),
]);

const customerDocs = [];
for (const c of customers) {
  customerDocs.push(await User.create({ ...c, email: `${c.name.split(' ')[0].toLowerCase()}${DOMAIN}`, password: PASSWORD, role: 'customer' }));
}

let n = 0;
for (const [name, profession, city, hourlyRate, experienceYears, skills, bio] of workers) {
  const worker = await User.create({
    name, profession, city, hourlyRate, experienceYears, skills, bio,
    email: `${name.split(/[ .]+/)[0].toLowerCase()}${DOMAIN}`,
    password: PASSWORD,
    role: 'worker',
    available: n % 7 !== 6,
  });

  const count = 2 + (n % 3); // 2 to 4 completed jobs each
  const ratings = [];
  for (let i = 0; i < count; i++) {
    const customer = customerDocs[(n + i) % customerDocs.length];
    const [rating, comment] = REVIEWS[(n * 2 + i) % REVIEWS.length];
    const hours = 1 + ((n + i) % 3);
    const booking = await Booking.create({
      customer: customer._id, worker: worker._id,
      title: `${profession} work at home`, address: `${10 + n + i}, Gomti Nagar, ${city}`,
      scheduledAt: new Date(Date.now() - (i + 2) * 86400000), hours, rate: hourlyRate, amount: hourlyRate * hours,
      status: 'completed', completedAt: new Date(Date.now() - (i + 1) * 86400000), reviewed: true,
      payment: { orderId: `seed_${worker.id}_${i}`, paymentId: `seed_pay_${i}`, paidAt: new Date(), mock: true },
    });
    await Review.create({ booking: booking._id, customer: customer._id, worker: worker._id, rating, comment });
    ratings.push(rating);
  }
  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  await User.updateOne({ _id: worker._id }, { ratingAvg: Math.round(avg * 10) / 10, ratingCount: ratings.length, jobsDone: ratings.length });
  n++;
}

console.log(`Seeded ${workers.length} workers and ${customers.length} customers.`);
console.log(`Sign in with  asha${DOMAIN} (customer)  or  ramesh${DOMAIN} (worker)  /  ${PASSWORD}`);
await mongoose.disconnect();
