import 'dotenv/config';
import http from 'http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { initSocket } from './socket.js';

const missing = ['MONGO_URI', 'JWT_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing ${missing.join(', ')}. Copy server/.env.example to server/.env and fill it in.`);
  process.exit(1);
}

await connectDB(process.env.MONGO_URI);

const app = createApp();
const server = http.createServer(app);
app.set('io', initSocket(server));

const port = process.env.PORT || 5000;
server.listen(port, () => {
  const mode = process.env.RAZORPAY_KEY_ID ? 'Razorpay LIVE keys' : 'DEMO payments (no Razorpay keys set)';
  console.log(`API + WebSocket on http://localhost:${port}  |  ${mode}`);
});

process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
