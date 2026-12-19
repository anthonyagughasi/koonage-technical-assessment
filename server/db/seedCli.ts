import { getDb, closeDb } from './database';
import { seedDatabase } from './seed';

const db = getDb();
seedDatabase(db, { force: true });
closeDb();
console.log('Database seeded successfully.');
