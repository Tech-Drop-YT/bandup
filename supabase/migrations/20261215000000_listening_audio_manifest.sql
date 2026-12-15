-- BandUp 8: the listening-audio bucket also stores bundled/manifest.json (written by the
-- listening-audio Edge Function), so it must accept JSON. Safe to run more than once.
update storage.buckets
set allowed_mime_types = array['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'application/json']
where id = 'listening-audio';
