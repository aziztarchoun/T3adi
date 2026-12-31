-- Nobody can review photos or free text (docs/adr/0002), so none is kept.
ALTER TABLE reports DROP COLUMN description, DROP COLUMN photo_url;
