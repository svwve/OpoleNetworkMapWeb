CREATE TABLE camera_photos (
    camera_id BIGINT NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    photo_order INTEGER NOT NULL,
    photo_base64 TEXT NOT NULL,
    PRIMARY KEY (camera_id, photo_order)
);

INSERT INTO camera_photos (camera_id, photo_order, photo_base64)
SELECT id, 0, photo_base64
FROM cameras
WHERE photo_base64 IS NOT NULL;

CREATE TABLE radio_photos (
    radio_id BIGINT NOT NULL REFERENCES radios(id) ON DELETE CASCADE,
    photo_order INTEGER NOT NULL,
    photo_base64 TEXT NOT NULL,
    PRIMARY KEY (radio_id, photo_order)
);

INSERT INTO radio_photos (radio_id, photo_order, photo_base64)
SELECT id, 0, photo_base64
FROM radios
WHERE photo_base64 IS NOT NULL;
