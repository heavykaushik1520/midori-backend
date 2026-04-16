// Script to fix the foreign key constraint issue in cart_items table
// Run this once: node fix_cart_items_fk.js

const { sequelize } = require('./src/config/db');

async function fixCartItemsForeignKey() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Connected successfully.');

    // Get the actual constraint name
    const [results] = await sequelize.query(`
      SELECT CONSTRAINT_NAME 
      FROM information_schema.KEY_COLUMN_USAGE 
      WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cart_items'
      AND COLUMN_NAME = 'productId'
      AND REFERENCED_TABLE_NAME = 'products'
    `);

    if (results.length > 0) {
      const constraintName = results[0].CONSTRAINT_NAME;
      console.log(`Found foreign key constraint: ${constraintName}`);
      
      // Drop the foreign key constraint
      await sequelize.query(`
        ALTER TABLE \`cart_items\` 
        DROP FOREIGN KEY \`${constraintName}\`
      `);
      
      console.log(`Successfully dropped foreign key constraint: ${constraintName}`);
    } else {
      console.log('No foreign key constraint found on productId. Table may already be fixed.');
    }

    console.log('Database fix completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error fixing database:', error.message);
    
    // If the constraint doesn't exist or table doesn't exist, that's okay
    if (error.message.includes('doesn\'t exist') || error.message.includes('Unknown')) {
      console.log('Table or constraint may not exist. This is okay if you\'re starting fresh.');
      process.exit(0);
    }
    
    process.exit(1);
  }
}

fixCartItemsForeignKey();
