-- Fix database foreign key constraint issue
-- Run these SQL commands in your MySQL database

-- Drop the foreign key constraint on cart_items.productId if it exists
ALTER TABLE `cart_items` 
DROP FOREIGN KEY IF EXISTS `cart_items_ibfk_2`;

-- Alternative: If the above doesn't work, find the constraint name first:
-- SHOW CREATE TABLE `cart_items`;

-- Then drop it using the actual constraint name:
-- ALTER TABLE `cart_items` DROP FOREIGN KEY `<constraint_name>`;

-- Note: If you're in development and can drop the table, you can also:
-- DROP TABLE IF EXISTS `cart_items`;
-- (The table will be recreated automatically when you restart the server)
