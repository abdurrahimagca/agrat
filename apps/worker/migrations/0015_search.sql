ALTER TABLE items ADD COLUMN indexed_version_id TEXT;
CREATE TRIGGER invalidate_text AFTER UPDATE OF current_version_id ON items
WHEN NEW.current_version_id IS NOT OLD.current_version_id
BEGIN
  DELETE FROM item_text WHERE item_id=NEW.id AND user_id=NEW.user_id;
  UPDATE items SET indexed_version_id=NULL WHERE id=NEW.id;
END;
