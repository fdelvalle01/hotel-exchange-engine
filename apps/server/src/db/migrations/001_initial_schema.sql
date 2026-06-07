CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  username VARCHAR(80) UNIQUE NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY,
  code VARCHAR(80) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  model_code VARCHAR(80) NOT NULL,
  floor_map TEXT NOT NULL,
  spawn_x INTEGER NOT NULL,
  spawn_y INTEGER NOT NULL,
  spawn_direction INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS furniture_catalog (
  id UUID PRIMARY KEY,
  code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(160) NOT NULL,
  width INTEGER NOT NULL CHECK (width > 0),
  height INTEGER NOT NULL CHECK (height > 0),
  blocks_movement BOOLEAN NOT NULL DEFAULT true,
  can_sit BOOLEAN NOT NULL DEFAULT false,
  can_walk BOOLEAN NOT NULL DEFAULT false,
  can_stack BOOLEAN NOT NULL DEFAULT false,
  default_direction INTEGER NOT NULL DEFAULT 0,
  sprite_key VARCHAR(160),
  sprite_path TEXT,
  render_offset_x INTEGER NOT NULL DEFAULT 0,
  render_offset_y INTEGER NOT NULL DEFAULT 0,
  depth_offset INTEGER NOT NULL DEFAULT 0,
  scale NUMERIC(8,3),
  anchor_x NUMERIC(8,3),
  anchor_y NUMERIC(8,3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_furniture (
  id UUID PRIMARY KEY,
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  catalog_code VARCHAR(100) NOT NULL REFERENCES furniture_catalog(code),
  owner_user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  rotation INTEGER NOT NULL DEFAULT 0,
  state JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_inventory (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  catalog_code VARCHAR(100) NOT NULL REFERENCES furniture_catalog(code),
  quantity INTEGER NOT NULL CHECK (quantity >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, catalog_code)
);

CREATE INDEX IF NOT EXISTS idx_room_furniture_room_id
  ON room_furniture(room_id);

CREATE INDEX IF NOT EXISTS idx_room_furniture_owner_user_id
  ON room_furniture(owner_user_id);

CREATE INDEX IF NOT EXISTS idx_user_inventory_user_id
  ON user_inventory(user_id);

CREATE INDEX IF NOT EXISTS idx_user_inventory_catalog_code
  ON user_inventory(catalog_code);
