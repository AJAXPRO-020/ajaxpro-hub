BEGIN;

-- Deze spelers ontbreken in de volledige selectie-export van 8 december 2026.
INSERT INTO ajax_players (id, name, position, image_url, active, selection_group)
SELECT candidate.id, candidate.name, candidate.position, candidate.image_url, false, 'youth'
FROM (VALUES
    ('abdoulaye-camara', 'Abdoulaye Camara', 'Middenvelder', '/assets/players/motm/abdoulaye-camara_2627.png'),
    ('jeshurun-simeon', 'Jeshurun Simeon', 'Aanvaller', '/assets/players/motm/jeshurun-simeon_2627.png')
) AS candidate(id, name, position, image_url)
WHERE NOT EXISTS (
  SELECT 1 FROM ajax_players existing
  WHERE lower(existing.name) = lower(candidate.name)
)
ON CONFLICT (id) DO NOTHING;

-- Koppel uitsluitend nieuwe portretten waar nu de standaardplaceholder staat.
WITH portraits(player_id, image_url) AS (VALUES
    ('charlie-setford', '/assets/players/motm/charlie-setford_2627.png'),
    ('van-de-pavert', '/assets/players/motm/van-de-pavert_2627.png'),
    ('mark-verkuijl', '/assets/players/motm/mark-verkuijl_2627.png'),
    ('david-kalokoh', '/assets/players/motm/david-kalokoh_2627.png'),
    ('tijn-peters', '/assets/players/motm/tijn-peters_2627.png'),
    ('avery-appiah', '/assets/players/motm/avery-appiah_2627.png'),
    ('aymean-el-hani', '/assets/players/motm/aymean-el-hani_2627.png'),
    ('damian-van-der-vaart', '/assets/players/motm/damian-van-der-vaart_2627.png'),
    ('emre-unuvar', '/assets/players/motm/emre-unuvar_2627.png'),
    ('jinairo-johnson', '/assets/players/motm/jinairo-johnson_2627.png'),
    ('luca-messori', '/assets/players/motm/luca-messori_2627.png'),
    ('marvyn-muzungu', '/assets/players/motm/marvyn-muzungu_2627.png'),
    ('mylo-van-der-lans', '/assets/players/motm/mylo-van-der-lans_2627.png'),
    ('jano-monserrate', '/assets/players/motm/jano-monserrate_2627.png'),
    ('geronimo-spina', '/assets/players/motm/geronimo-spina_2627.png'),
    ('sinclair-de-falco', '/assets/players/motm/sinclair-de-falco_2627.png'),
    ('diego-pugno', '/assets/players/motm/diego-pugno_2627.png'),
    ('mohamed-abdalla', '/assets/players/motm/mohamed-abdalla_2627.png'),
    ('leroy-frankel', '/assets/players/motm/leroy-frankel_2627.png'),
    ('fouad-zahouani', '/assets/players/motm/fouad-zahouani_2627.png'),
    ('abdoulaye-camara', '/assets/players/motm/abdoulaye-camara_2627.png'),
    ('levi-acheampong', '/assets/players/motm/levi-acheampong_2627.png'),
    ('jeshurun-simeon', '/assets/players/motm/jeshurun-simeon_2627.png'),
    ('paulo-da-silva', '/assets/players/motm/paulo-da-silva_2627.png'),
    ('anass-moumane', '/assets/players/motm/anass-moumane_2627.png'),
    ('leo-salazar', '/assets/players/motm/leo-salazar_2627.png'),
    ('jahyendrow-amour', '/assets/players/motm/jahyendrow-amour_2627.png'),
    ('valentijn-van-der-velde', '/assets/players/motm/valentijn-van-der-velde_2627.png'),
    ('luuk-beekman', '/assets/players/motm/luuk-beekman_2627.png'),
    ('elias-mechrouh', '/assets/players/motm/elias-mechrouh_2627.png')
),
updated AS (
  UPDATE ajax_players AS player
  SET image_url = portrait.image_url
  FROM portraits AS portrait
  WHERE player.id = portrait.player_id
    AND player.image_url = '/assets/motm-winner-placeholder.svg'
  RETURNING player.id
),
removed_placeholders AS (
  DELETE FROM ajax_player_photos AS photo
  USING updated AS player
  WHERE photo.player_id = player.id
    AND photo.photo_type = 'official'
    AND photo.image_url = '/assets/motm-winner-placeholder.svg'
)
INSERT INTO ajax_player_photos (player_id, photo_type, image_url, sort_order)
SELECT portrait.player_id, 'official', portrait.image_url, 0
FROM portraits AS portrait
JOIN ajax_players AS player ON player.id = portrait.player_id
WHERE player.image_url = portrait.image_url
   OR portrait.player_id IN (SELECT id FROM updated)
ON CONFLICT (player_id, photo_type, image_url) DO NOTHING;

COMMIT;
