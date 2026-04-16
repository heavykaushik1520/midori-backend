// src/app.js

const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();


const { sequelize, testConnection } = require('./config/db'); 

const models = require('./models'); 

//routes
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes'); 
const adminDashboardRoutes = require('./routes/adminDashboardRoutes');
const checkoutRoutes = require('./routes/checkoutRoutes');
const userAuthRoutes = require('./routes/userAuthRoutes');
const userRoutes = require('./routes/userRoutes');
const cartRoutes = require('./routes/cartRoutes'); 
const orderRoutes = require("./routes/orderRoutes"); 
const paymentRoutes = require("./routes/paymentRoutes");
const adminOrderRoutes = require('./routes/adminOrderRoutes');
const shipRoutes = require("./routes/shipRoutes");//created on 12/06


const paintingRoutes = require('./routes/paintingRoutes');
const jewellaryRoutes = require('./routes/jewellaryRoutes');
const craftRoutes = require('./routes/craftRoutes');
const keyHolderRoutes = require('./routes/keyHolderRoutes');
const bottleArtRoutes = require("./routes/bottleArtRoutes");
const categoryProductRoutes = require("./routes/categoryProductRoutes");

const app = express();
const port = process.env.PORT || 3000;
const path = require('path');

// Middleware 
// app.use(cors());
app.use(helmet());
app.use(morgan('dev'));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));


const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'https://artiststation.co.in'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: ['x-auth-token'],
}));


app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));


testConnection();

async function syncDatabase() {
  try {
    const Painting = require('./models/painting');
    const Jewellary = require('./models/jewellary');
    const Craft = require('./models/craft');
    const KeyHolder = require('./models/keyHolder');
    const BottleArt = require('./models/bottleArt');
    await Promise.all([
      Painting.sync({ alter: true }),
      Jewellary.sync({ alter: true }),
      Craft.sync({ alter: true }),
      KeyHolder.sync({ alter: true }),
      BottleArt.sync({ alter: true }),
    ]);
    console.log('Database synchronized successfully.');
  } catch (error) {
    console.error('Error synchronizing database:', error);
  }
}
syncDatabase(); 

// Use your authentication routes
app.use('/api/auth', authRoutes);

//user auth routes
app.use('/api/auth/user', userAuthRoutes);

//admin route
app.use('/api', adminRoutes); 

//user Routes
app.use('/api', userRoutes);



//admin dashboard routes
app.use('/api', adminDashboardRoutes);

//checkout routes
app.use('/api', checkoutRoutes);

// Use your cart routes
app.use('/api', cartRoutes);

//order route
app.use('/api', orderRoutes );

//payment route
app.use("/api/payment", paymentRoutes);

//admin order routes
app.use('/api/admin', adminOrderRoutes);

//created on 12-06
app.use('/api/webhooks',shipRoutes)


// Painting, Jewellary, Craft, and KeyHolder routes
app.use('/api', paintingRoutes);
app.use('/api', jewellaryRoutes);
app.use('/api', craftRoutes);
app.use('/api', keyHolderRoutes);
app.use("/api", bottleArtRoutes);
app.use("/api", categoryProductRoutes);

// Define your routes here
app.get('/', (req, res) => {
  res.send('Hello from your Node.js Express app in Devrukh!');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).send('Something went wrong!');
});

// Start the server
app.listen(port, () => {
  console.log(`Server is running on http://localhost:${port} in Devrukh.`);
});

module.exports = app;