import './env.js'; // must stay first so process.env is set before other files run
import express from 'express';
import { unlockRoutes, requireUnlock } from './middleware/siteLock.js';
import availabilityRoutes from './routes/availability.js';
import bookingRoutes from './routes/bookings.js';
import eventBookingRoutes from './routes/eventBookings.js';
import contactRoutes from './routes/contact.js';
import engineerRoutes from './routes/engineers.js';
import archiveRoutes from './routes/archive.js';
import visitRoutes from './routes/visits.js';
import { adminAuthRoutes } from './middleware/adminAuth.js';
import adminRoutes from './routes/admin.js';
import { formLimit } from './middleware/rateLimit.js';

const app = express();
app.set('trust proxy', 1); // behind Nginx: req.ip is the visitor, not 127.0.0.1
app.use(express.json());

//to unlock the site
app.use('/api/unlock', unlockRoutes);
app.use('/api', requireUnlock);

app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api/availability', availabilityRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/eventbookings', formLimit, eventBookingRoutes); // these two email the visitor's address
app.use('/api/contact', formLimit, contactRoutes);
app.use('/api/engineers', engineerRoutes);
app.use('/api/archive', archiveRoutes);
app.use('/api/visits', visitRoutes);

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '127.0.0.1'; // only reachable through Nginx

app.listen(PORT, HOST, () => console.log(`API on ${HOST}:${PORT}`));