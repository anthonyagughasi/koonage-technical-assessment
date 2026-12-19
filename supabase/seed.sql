-- Reference PostgreSQL seed data for service categories
INSERT INTO categories (name, description, is_active) VALUES
  ('Technical Support', 'Platform outages, API errors, integration faults, and performance issues.', TRUE),
  ('Billing and Payments', 'Invoices, payment reconciliation, subscription adjustments, and VAT documents.', TRUE),
  ('Account Management', 'SSO setup, user provisioning, role updates, and workspace configuration.', TRUE),
  ('General Enquiries', 'Product guidance, roadmap questions, and general operational enquiries.', TRUE),
  ('Maintenance', 'Scheduled upgrades, maintenance windows, certificate rotations, and backups.', TRUE),
  ('Other', 'Requests that fall outside standard service desk categories.', TRUE)
ON CONFLICT (name) DO NOTHING;
