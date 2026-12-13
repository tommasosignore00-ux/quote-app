-- The profile page saves the SDI code and the PEC, but the columns were never created:
-- every save from the computer failed.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS sdi_code TEXT,
  ADD COLUMN IF NOT EXISTS pec_email TEXT;

NOTIFY pgrst, 'reload schema';
