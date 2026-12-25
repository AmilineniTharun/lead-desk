-- Restore missing note content without overwriting existing content.
UPDATE notes
SET content = body
WHERE content IS NULL;