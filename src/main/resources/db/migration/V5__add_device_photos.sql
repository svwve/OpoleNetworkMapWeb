CREATE TABLE IF NOT EXISTS camera_photos (
    camera_id BIGINT NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    photo_order INTEGER NOT NULL,
    photo_base64 TEXT NOT NULL,
    PRIMARY KEY (camera_id, photo_order)
);

INSERT INTO camera_photos (camera_id, photo_order, photo_base64)
SELECT camera.id,
       COALESCE((
           SELECT MAX(camera_photo.photo_order) + 1
           FROM camera_photos camera_photo
           WHERE camera_photo.camera_id = camera.id
       ), 0),
       camera.photo_base64
FROM cameras camera
WHERE camera.photo_base64 IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM camera_photos camera_photo
      WHERE camera_photo.camera_id = camera.id
        AND camera_photo.photo_base64 = camera.photo_base64
  );

CREATE TABLE IF NOT EXISTS radio_photos (
    radio_id BIGINT NOT NULL REFERENCES radios(id) ON DELETE CASCADE,
    photo_order INTEGER NOT NULL,
    photo_base64 TEXT NOT NULL,
    PRIMARY KEY (radio_id, photo_order)
);

INSERT INTO radio_photos (radio_id, photo_order, photo_base64)
SELECT radio.id,
       COALESCE((
           SELECT MAX(radio_photo.photo_order) + 1
           FROM radio_photos radio_photo
           WHERE radio_photo.radio_id = radio.id
       ), 0),
       radio.photo_base64
FROM radios radio
WHERE radio.photo_base64 IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM radio_photos radio_photo
      WHERE radio_photo.radio_id = radio.id
        AND radio_photo.photo_base64 = radio.photo_base64
  );
