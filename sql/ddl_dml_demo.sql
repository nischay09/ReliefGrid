-- A safe, reversible DDL/DML viva exercise in a temporary table.
BEGIN;
CREATE TEMP TABLE viva_stock_demo (id integer PRIMARY KEY, name text NOT NULL, quantity integer CHECK(quantity>=0));
ALTER TABLE viva_stock_demo ADD COLUMN unit text DEFAULT 'units' NOT NULL;
INSERT INTO viva_stock_demo(id,name,quantity) VALUES (1,'Water',10),(2,'Rice',20);
UPDATE viva_stock_demo SET quantity=quantity-2 WHERE id=1;
SELECT * FROM viva_stock_demo;
DELETE FROM viva_stock_demo WHERE id=2;
DROP TABLE viva_stock_demo;
ROLLBACK;
