# NestJS + Baileys + Supabase Multi-Session WhatsApp Service

Servicio REST y basado en eventos de grado producción construido con **NestJS 11+ (Express 5)**, **Arquitectura Hexagonal (Puertos y Adaptadores)**, **DDD**, **CQRS**, **Baileys**, **Supabase**, **Redis** y **RabbitMQ**.

## 1. Configuración Inicial

1. **Base de datos en Supabase:**
   - Abre el **SQL Editor** en tu proyecto de Supabase (`https://uzhyjvqftsyqdpvkoxji.supabase.co`).
   - Ejecuta el contenido completo de `database/schema.sql`.
   - Todas las tablas siguen estrictamente `snake_case`, `id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY`, `created_at`, `updated_at` (con trigger automático) y `state` (`1` = activo, `0` = inactivo/eliminado).

2. **Infraestructura local (Redis & RabbitMQ):**
   ```bash
   docker-compose up -d
   ```

3. **Variables de Entorno:**
   ```bash
   cp .env.example .env
   # Configura SUPABASE_URL y SUPABASE_KEY en .env
   ```

4. **Instalación y Arranque:**
   ```bash
   npm install
   npm run start:dev
   ```

5. **Documentación OpenAPI / Swagger:**
   - Disponible en `http://localhost:3000/docs`

## 2. Endpoints Principales (`/v1/whatsapp`)

- `POST /v1/whatsapp/sessions` — Inicia una instancia de WhatsApp con Lock Distribuido en Redis y genera código QR.
- `GET /v1/whatsapp/sessions/:sessionKey` — Consulta estado de conexión y QR actual en Base64.
- `DELETE /v1/whatsapp/sessions/:sessionKey` — Cierra sesión (`logout`) y limpia credenciales en Supabase.
- `POST /v1/whatsapp/messages` — Envío directo síncrono con persistencia en `whatsapp_messages`.
- `POST /v1/whatsapp/messages/bulk` — Encola envíos masivos en RabbitMQ con *Publisher Confirms*, *DLX* y *Rate Limiting* por sesión.
