require('dotenv').config();
const mongoose = require('mongoose');

const uri = process.env.MONGO_URI;

async function run() {
  try {
    await mongoose.connect(uri);
    console.log("Connected to MongoDB.");
    
    // Check global categories
    const db = mongoose.connection.db;
    const categories = await db.collection('categories').find({}).toArray();
    console.log("Found", categories.length, "categories in DB:");
    for (const cat of categories) {
      console.log(`- ${cat.name}: hasImage=${!!cat.image} (type=${typeof cat.image})`);
    }
  } catch (error) {
    console.error(error);
  } finally {
    mongoose.disconnect();
  }
}

run();
