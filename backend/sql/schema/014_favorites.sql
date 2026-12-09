-- +goose Up
-- +goose StatementBegin

ALTER TABLE favorites
    ALTER COLUMN match_id DROP NOT NULL;

ALTER TABLE favorites
    ADD COLUMN drawing_id UUID REFERENCES drawings(id) ON DELETE CASCADE;

ALTER TABLE drawings
    ADD COLUMN favorites_count INTEGER NOT NULL DEFAULT 0;

-- Unique indexes so ON CONFLICT DO NOTHING actually works, and so a user
-- can't favorite the same match/drawing twice.
CREATE UNIQUE INDEX idx_favorites_user_match
    ON favorites (user_id, match_id) WHERE match_id IS NOT NULL;

CREATE UNIQUE INDEX idx_favorites_user_drawing
    ON favorites (user_id, drawing_id) WHERE drawing_id IS NOT NULL;

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

DROP INDEX IF EXISTS idx_favorites_user_drawing;
DROP INDEX IF EXISTS idx_favorites_user_match;

ALTER TABLE drawings DROP COLUMN favorites_count;

ALTER TABLE favorites DROP COLUMN drawing_id;

ALTER TABLE favorites
    ALTER COLUMN match_id SET NOT NULL;

-- +goose StatementEnd