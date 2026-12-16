-- +goose Up
-- +goose StatementBegin

ALTER TABLE drawings ADD COLUMN finished_at TIMESTAMPTZ;

-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin

ALTER TABLE drawings DROP COLUMN finished_at;

-- +goose StatementEnd