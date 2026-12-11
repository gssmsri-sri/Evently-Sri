-- Existing events keep the guest list hidden (only admins and coordinators see replies and attendees).
-- New events still take the choice made on the create page.
update public.events set show_attendees = false where show_attendees = true;
