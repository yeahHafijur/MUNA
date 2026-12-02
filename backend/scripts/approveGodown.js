const mongoose = require('mongoose');
require('dotenv').config();

async function approveGodown() {
    if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required');
    if (!process.argv.includes('--confirm')) throw new Error('Pass --confirm to approve pending Godown items');
    await mongoose.connect(process.env.MONGO_URI);
    const MasterProduct = require('../models/MasterProduct');

    // Update all unapproved items
    const result = await MasterProduct.updateMany(
        { status: 'pending' },
        { $set: { status: 'approved' } }
    );

    console.log(`Approved ${result.modifiedCount} items in the Godown.`);
    process.exit(0);
}

approveGodown();
