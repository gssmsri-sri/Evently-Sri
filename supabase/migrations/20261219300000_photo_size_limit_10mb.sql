-- Photos are re-encoded in the browser and capped at 10 MB. Older rows are not checked (not valid).
alter table public.media drop constraint media_check1;
alter table public.media add constraint media_photo_size_check check (kind <> 'photo'::public.media_kind or size_bytes <= 10485760) not valid;
