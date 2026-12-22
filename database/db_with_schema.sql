-- ============================================================================
-- SUPABASE POSTGRESQL SCHEMA - WHATSAPP BAILEYS SERVICE (SCHEMA: whatsapp)
-- Convenciones obligatorias:
--   - Esquema dedicado: whatsapp
--   - Nomenclatura estricta en snake_case
--   - id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY
--   - Campos de auditoría en TODAS las tablas: created_at, updated_at, state
-- ============================================================================

-- 1. Crear el esquema dedicado
CREATE SCHEMA IF NOT EXISTS whatsapp;

-- 2. Otorgar permisos a los roles internos de Supabase API (PostgREST)
GRANT USAGE ON SCHEMA whatsapp TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA whatsapp TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA whatsapp TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA whatsapp TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA whatsapp
    GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA whatsapp
    GRANT ALL ON ROUTINES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA whatsapp
    GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

-- 3. Función reutilizable para actualizar automáticamente updated_at
CREATE OR REPLACE FUNCTION whatsapp.fn_update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 1. TABLA: whatsapp.whatsapp_sessions
-- Almacena el estado de cada instancia/sesión de WhatsApp
-- ============================================================================
CREATE TABLE IF NOT EXISTS whatsapp.whatsapp_sessions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_key VARCHAR(120) NOT NULL UNIQUE,
    phone_number VARCHAR(30) NULL,
    push_name VARCHAR(150) NULL,
    connection_status VARCHAR(32) NOT NULL DEFAULT 'DISCONNECTED',
    qr_code TEXT NULL,
    qr_expires_at TIMESTAMPTZ NULL,
    last_connected_at TIMESTAMPTZ NULL,
    disconnect_reason VARCHAR(255) NULL,
    webhook_url TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state SMALLINT NOT NULL DEFAULT 1 CHECK (state IN (0, 1))
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_sessions_status_state
    ON whatsapp.whatsapp_sessions (connection_status, state);

CREATE TRIGGER trg_whatsapp_sessions_updated_at
    BEFORE UPDATE ON whatsapp.whatsapp_sessions
    FOR EACH ROW
    EXECUTE FUNCTION whatsapp.fn_update_updated_at_column();

-- ============================================================================
-- 2. TABLA: whatsapp.baileys_auth_credentials
-- Reemplaza el archivo creds.json de Baileys usando JSONB + BufferJSON
-- ============================================================================
CREATE TABLE IF NOT EXISTS whatsapp.baileys_auth_credentials (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_key VARCHAR(120) NOT NULL UNIQUE,
    creds_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state SMALLINT NOT NULL DEFAULT 1 CHECK (state IN (0, 1)),
    CONSTRAINT fk_baileys_creds_session
        FOREIGN KEY (session_key)
        REFERENCES whatsapp.whatsapp_sessions (session_key)
        ON DELETE CASCADE
);

CREATE TRIGGER trg_baileys_auth_credentials_updated_at
    BEFORE UPDATE ON whatsapp.baileys_auth_credentials
    FOR EACH ROW
    EXECUTE FUNCTION whatsapp.fn_update_updated_at_column();

-- ============================================================================
-- 3. TABLA: whatsapp.baileys_auth_keys
-- Reemplaza los archivos app-state-sync-key, session, pre-key, sender-key
-- ============================================================================
CREATE TABLE IF NOT EXISTS whatsapp.baileys_auth_keys (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_key VARCHAR(120) NOT NULL,
    key_type VARCHAR(80) NOT NULL,
    key_id VARCHAR(180) NOT NULL,
    key_data JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state SMALLINT NOT NULL DEFAULT 1 CHECK (state IN (0, 1)),
    CONSTRAINT uq_baileys_auth_keys_composite UNIQUE (session_key, key_type, key_id),
    CONSTRAINT fk_baileys_keys_session
        FOREIGN KEY (session_key)
        REFERENCES whatsapp.whatsapp_sessions (session_key)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_baileys_auth_keys_lookup
    ON whatsapp.baileys_auth_keys (session_key, key_type, state);

CREATE TRIGGER trg_baileys_auth_keys_updated_at
    BEFORE UPDATE ON whatsapp.baileys_auth_keys
    FOR EACH ROW
    EXECUTE FUNCTION whatsapp.fn_update_updated_at_column();

-- ============================================================================
-- 4. TABLA: whatsapp.whatsapp_messages
-- Auditoría y trazabilidad de mensajes entrantes y salientes
-- ============================================================================
CREATE TABLE IF NOT EXISTS whatsapp.whatsapp_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    message_uid VARCHAR(120) NOT NULL UNIQUE,
    session_key VARCHAR(120) NOT NULL,
    remote_jid VARCHAR(120) NOT NULL,
    direction VARCHAR(16) NOT NULL CHECK (direction IN ('INBOUND', 'OUTBOUND')),
    message_type VARCHAR(32) NOT NULL DEFAULT 'TEXT',
    content TEXT NOT NULL,
    media_url TEXT NULL,
    delivery_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    raw_payload JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    state SMALLINT NOT NULL DEFAULT 1 CHECK (state IN (0, 1)),
    CONSTRAINT fk_whatsapp_messages_session
        FOREIGN KEY (session_key)
        REFERENCES whatsapp.whatsapp_sessions (session_key)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_session_jid
    ON whatsapp.whatsapp_messages (session_key, remote_jid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_status
    ON whatsapp.whatsapp_messages (delivery_status, state);

CREATE TRIGGER trg_whatsapp_messages_updated_at
    BEFORE UPDATE ON whatsapp.whatsapp_messages
    FOR EACH ROW
    EXECUTE FUNCTION whatsapp.fn_update_updated_at_column();