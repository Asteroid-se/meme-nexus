-- ═════════════════════════════════════════════════════════════
--  ERAL MUN 2026 tohum verisi
--  Kaynak: docs/assets/eral-mun-2026-roller.txt (rol ve isimler aynen)
--  0001'den sonra uygulanır; normalize_name / title_case_tr için
--  0003_game_rpcs.sql'in de uygulanmış olması gerekir.
--  logo_url: ERAL logosu event-assets kovasına yüklenince güncellenmeli:
--    update events set logo_url = '<public url>' where slug = 'eral';
-- ═════════════════════════════════════════════════════════════
do $$
declare
  ev uuid;
  rid uuid;
  important text[][] := array[
    ['President', 'Hüseyin Efe KOZACIOĞLU'],
    ['Head of Organization', 'Umut AÇIKEL'],
    ['Conference Advisor', 'İlkim KARASAN|Eylül NAZLIGÜL|Onur TÜMER'],
    ['Academic Advisor', 'Bilge Yılmaz|Orkun ŞEN'],
    ['Organization Advisor', 'Berk ALTAN|Beril ALTAN'],
    ['Operational Supporter', 'Mustafa POLAT|Elif İlke SULAN|Hüseyin Utku TAHAN|Ada SELÇUK'],
    ['Head of Crisis', 'Elis Duru YALÇIN|Toygar Ege IŞIKCILAR'],
    ['Head Of Public Relations', 'Elif İlke SULAN|Rim ŞİREYKİ'],
    ['Co-Head of Public Relations', 'Tahir Yılmaz'],
    ['Head of Staff', 'Naz ULUDEMİRCİ|Kaan ACARTÜRK|Rüzgar TEPE'],
    ['Head of Press', 'Melike NERGİZ|Kaan ŞAHİN'],
    ['Head of Entertainment', 'İrem BOZDOĞAN|Eylül BİÇER|Fatma Şevval ÇOLAK|Deniz TEK'],
    ['Head of Security', 'Meryem ULUSOY|Orhan AKTAŞ'],
    ['Head of Social Media', 'Ceren ÖZTÜRK'],
    ['Head of I.T.', 'Arda KART'],
    ['Head of Logistics', 'Yusuf ÖZGEN']
  ];
  normal text[] := array['Delege', 'Entertainment', 'Staff', 'Security', 'Press', 'PR', 'Chair', 'Under Secretary General'];
  i int;
  j int;
  names text[];
begin
  insert into events (slug, name, logo_url, primary_color, host_name_possessive, sponsor_name,
                      reward_text, play_limit, cert_bands, is_active)
  values ('eral', 'ERAL MUN 2026', null, '#C8102E', 'Çağrı''nın', 'Deniz Tek', null, 3,
          '[{"min":10,"max":10,"title":"Meme Kültür Bakanı","image":"/img/gigachad.png"},
            {"min":7,"max":9,"title":"Kıdemli Memeci","image":"/img/gigachad.png"},
            {"min":4,"max":6,"title":"Stajyer Memeci","image":"/brand/nova-edge-asteroid.svg"},
            {"min":1,"max":3,"title":"Meme Çırağı","image":"/brand/nova-edge-asteroid.svg"},
            {"min":0,"max":0,"title":"WASTED","image":"/img/doktor-bocek.png"}]'::jsonb,
          true)
  returning id into ev;

  for i in 1..array_length(important, 1) loop
    insert into event_roles (event_id, name, is_important, sort_order)
    values (ev, important[i][1], true, i)
    returning id into rid;

    names := string_to_array(important[i][2], '|');
    for j in 1..array_length(names, 1) loop
      insert into event_role_people (event_id, role_id, full_name, normalized_name, is_sponsor, sort_order)
      values (ev, rid, public.title_case_tr(names[j]), public.normalize_name(names[j]),
              important[i][1] = 'Head of Entertainment' and public.normalize_name(names[j]) = 'deniz tek',
              j);
    end loop;
  end loop;

  for i in 1..array_length(normal, 1) loop
    insert into event_roles (event_id, name, is_important, sort_order)
    values (ev, normal[i], false, 100 + i);
  end loop;

  insert into event_cert_counters (event_id, last_no) values (ev, 0);
end $$;
