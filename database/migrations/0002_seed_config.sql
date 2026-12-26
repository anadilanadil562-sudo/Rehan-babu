-- Migration 0002: Seed default app configuration

INSERT OR IGNORE INTO app_config (key, value) VALUES
  ('default_model', 'gemini-3.8-flash'),
  ('allowed_models', '["gemini-3.8-flash","gemini-3.5-flash-lite"]'),
  ('image_model', ''),
  ('maintenance_mode', 'false'),
  ('maintenance_message', 'REHAN AI is currently undergoing scheduled maintenance. Please check back shortly.'),
  ('app_version', '1.0.0'),
  ('registration_enabled', 'true'),
  ('search_grounding_enabled', 'true');
