-- Initial UA scholarships and grants. Run with: npm run db:seed
-- NOTE: benefits / eligibility / process text below are PLACEHOLDERS.
-- Replace them with the official details from the UA Scholarship Office
-- (easiest via Admin > Scholarships in the app).

insert into public.scholarships (slug, name, category, summary, benefits, eligibility, application_process, required_documents)
values
('academic-scholarship', 'Academic Scholarship', 'Academic',
 'For students with outstanding academic performance.',
 array['Tuition fee discount based on academic standing'],
 array['Currently enrolled at the University of the Assumption', 'Meets the required general weighted average (GWA)', 'No failing or incomplete grades', 'Good moral standing'],
 array['Complete your student profile', 'Check the eligibility requirements', 'Submit the online application with documents', 'Wait for the review of the Scholarship Office'],
 array['Copy of latest grades', 'Certificate of good moral character']),

('ua-archdiocesan-grant', 'UA and Archdiocesan Grant', 'Grant',
 'Financial assistance supported by the University and the Archdiocese.',
 array['Partial tuition fee assistance'],
 array['Currently enrolled at the University of the Assumption', 'Recommendation from the parish (if required)', 'Good moral standing'],
 array['Complete your student profile', 'Submit the online application with documents', 'Attend the interview if scheduled'],
 array['Parish recommendation letter', 'Proof of family income']),

('cinense-grant', 'Cinense Grant', 'Grant',
 'Grant for qualified students under the Cinense program.',
 array['Tuition fee assistance'],
 array['Currently enrolled at the University of the Assumption', 'Meets the program requirements'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Proof of residency', 'Copy of latest grades']),

('guerrero-grant', 'Guerrero Grant', 'Grant',
 'Grant for qualified students under the Guerrero program.',
 array['Tuition fee assistance'],
 array['Currently enrolled at the University of the Assumption', 'Meets the program requirements'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Proof of family income', 'Copy of latest grades']),

('ua-yslep', 'UA YSLEP', 'Grant',
 'Grant for qualified members of the UA YSLEP program.',
 array['Tuition fee assistance'],
 array['Currently enrolled at the University of the Assumption', 'Active member of the program'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Certificate of membership']),

('ua-chorale', 'UA Chorale', 'Talent',
 'For active members of the University Chorale.',
 array['Tuition fee discount for active members'],
 array['Currently enrolled at the University of the Assumption', 'Passed the Chorale audition', 'Active participation in performances'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Certification from the Chorale moderator']),

('ua-dance-troupe', 'UA Dance Troupe', 'Talent',
 'For active members of the University Dance Troupe.',
 array['Tuition fee discount for active members'],
 array['Currently enrolled at the University of the Assumption', 'Passed the Dance Troupe audition', 'Active participation in performances'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Certification from the Dance Troupe moderator']),

('ua-athletes', 'UA Athletes', 'Athletic',
 'For varsity athletes representing the University.',
 array['Tuition fee discount for varsity players'],
 array['Currently enrolled at the University of the Assumption', 'Official member of a UA varsity team', 'Meets academic eligibility for athletes'],
 array['Complete your student profile', 'Submit the online application with documents'],
 array['Certification from the coach / sports director'])
on conflict (slug) do nothing;

-- Eligibility requirements and supporting documents live in scholarship_requirements
-- (managed in the app under Admin > Scholarships > Manage requirements).
-- Copies the lists above only for scholarships that have no requirements yet, so re-running is safe.
insert into public.scholarship_requirements (scholarship_id, kind, title, is_required, sort_order)
select s.id, 'eligibility', btrim(e.item), true, e.ord
  from public.scholarships s, unnest(s.eligibility) with ordinality as e(item, ord)
 where btrim(e.item) <> ''
   and not exists (select 1 from public.scholarship_requirements r where r.scholarship_id = s.id);

insert into public.scholarship_requirements (scholarship_id, kind, title, is_required, sort_order)
select s.id, 'document', btrim(d.item), true, d.ord
  from public.scholarships s, unnest(s.required_documents) with ordinality as d(item, ord)
 where btrim(d.item) <> ''
   and not exists (select 1 from public.scholarship_requirements r where r.scholarship_id = s.id and r.kind = 'document');

-- Default application questions (each scholarship's form is customizable under Admin > Scholarships >
-- Application form). Only added to scholarships that have no questions yet, so re-running is safe.
insert into public.application_questions (scholarship_id, type, label, is_required, min_value, max_value, sort_order)
select s.id, q.type::public.question_type, q.label, q.is_required, q.min_value, q.max_value, q.sort_order
  from public.scholarships s
 cross join (values
   ('long_text', 'Why are you applying for this scholarship?', true,  null::double precision, null::double precision, 1),
   ('number',    'Monthly family income (₱)',                  true,  0,        10000000, 2),
   ('number',    'Number of siblings',                         false, 0,        30,       3),
   ('long_text', 'Achievements, awards or memberships',        false, null,     null,     4)
 ) as q(type, label, is_required, min_value, max_value, sort_order)
 where not exists (select 1 from public.application_questions x where x.scholarship_id = s.id);
