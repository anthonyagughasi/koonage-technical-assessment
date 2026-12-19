import type Database from 'better-sqlite3';
import { env } from '../config/env';
import { hashPassword } from '../utils/password';
import { generateId } from '../utils/token';

function daysAgo(days: number, hourOffset = 10): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hourOffset, (days * 7) % 55, 0, 0);
  return d.toISOString();
}

export function seedDatabase(db: Database.Database, options: { force?: boolean } = {}): void {
  const existingUsers = db
    .prepare('SELECT COUNT(*) as count FROM profiles')
    .get() as { count: number };

  if (existingUsers.count > 0 && !options.force) {
    return;
  }

  const transaction = db.transaction(() => {
    const now = new Date().toISOString();

    const insertProfile = db.prepare(`
      INSERT OR IGNORE INTO profiles (
        id, full_name, email, password_hash, role, company, phone, avatar_url, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    // Provisioned administrators (never publicly registerable)
    const adminElenaId = '11111111-1111-4111-8111-111111111101';
    const adminDavidId = '11111111-1111-4111-8111-111111111102';

    const adminHash = hashPassword(env.demoAdminPassword);
    const customerHash = hashPassword(env.demoCustomerPassword);

    insertProfile.run(
      adminElenaId,
      'Elena Vance',
      env.demoAdminEmail,
      adminHash,
      'ADMINISTRATOR',
      'Koonage Operations',
      '+44 20 7946 0101',
      '/src/assets/images/avatar_admin_koonage_1797676434903.jpg',
      daysAgo(60, 9),
      now
    );

    insertProfile.run(
      adminDavidId,
      'David Okafor',
      'david.okafor@koonage.com',
      adminHash,
      'ADMINISTRATOR',
      'Koonage Engineering',
      '+44 20 7946 0104',
      null,
      daysAgo(55, 9),
      now
    );

    // Demo customer accounts
    const custMarcusId = '22222222-2222-4222-8222-222222222201';
    const custHannahId = '22222222-2222-4222-8222-222222222202';
    const custPriyaId = '22222222-2222-4222-8222-222222222203';
    const custSamuelId = '22222222-2222-4222-8222-222222222204';

    insertProfile.run(
      custMarcusId,
      'Marcus Cole',
      env.demoCustomerEmail,
      customerHash,
      'CUSTOMER',
      'Acme Logistics Ltd',
      '+44 20 7946 0218',
      '/src/assets/images/avatar_customer_koonage_1797676436806.jpg',
      daysAgo(42, 11),
      now
    );

    insertProfile.run(
      custHannahId,
      'Hannah Lindstrom',
      'hannah.lindstrom@nordicfreight.io',
      customerHash,
      'CUSTOMER',
      'Nordic Freight AB',
      '+46 8 501 224 10',
      null,
      daysAgo(38, 10),
      now
    );

    insertProfile.run(
      custPriyaId,
      'Priya Nair',
      'priya.nair@vervehealth.org',
      customerHash,
      'CUSTOMER',
      'Verve Health Systems',
      '+44 161 496 0842',
      null,
      daysAgo(34, 14),
      now
    );

    insertProfile.run(
      custSamuelId,
      'Samuel Boateng',
      'samuel.boateng@meridianpay.com',
      customerHash,
      'CUSTOMER',
      'Meridian Pay',
      '+233 30 274 0190',
      null,
      daysAgo(28, 13),
      now
    );

    // Categories
    const categories = [
      {
        id: '33333333-3333-4333-8333-333333333301',
        name: 'Technical Support',
        description: 'Platform outages, API errors, integration faults, and performance issues.',
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        name: 'Billing and Payments',
        description: 'Invoices, payment reconciliation, subscription adjustments, and VAT documents.',
      },
      {
        id: '33333333-3333-4333-8333-333333333303',
        name: 'Account Management',
        description: 'SSO setup, user provisioning, role updates, and workspace configuration.',
      },
      {
        id: '33333333-3333-4333-8333-333333333304',
        name: 'General Enquiries',
        description: 'Product guidance, roadmap questions, and general operational enquiries.',
      },
      {
        id: '33333333-3333-4333-8333-333333333305',
        name: 'Maintenance',
        description: 'Scheduled upgrades, maintenance windows, certificate rotations, and backups.',
      },
      {
        id: '33333333-3333-4333-8333-333333333306',
        name: 'Other',
        description: 'Requests that fall outside standard service desk categories.',
      },
    ];

    const insertCategory = db.prepare(`
      INSERT OR IGNORE INTO categories (id, name, description, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, ?)
    `);

    for (const cat of categories) {
      insertCategory.run(cat.id, cat.name, cat.description, daysAgo(60, 8), now);
    }

    const catByName = Object.fromEntries(categories.map((c) => [c.name, c.id]));

    const year = new Date().getUTCFullYear();

    interface SeedTicket {
      num: number;
      title: string;
      description: string;
      category: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
      status: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'ON_HOLD' | 'RESOLVED' | 'CLOSED';
      customerId: string;
      assignedAdminId: string | null;
      createdDaysAgo: number;
      resolvedDaysAgo?: number;
      trail: Array<{ status: string; by: string; comment: string; daysAgo: number; hour: number }>;
      comments: Array<{ by: string; visibility: 'PUBLIC' | 'INTERNAL'; content: string; daysAgo: number; hour: number }>;
    }

    const tickets: SeedTicket[] = [
      {
        num: 1,
        title: 'Webhook delivery timeouts on shipment dispatch events',
        description: 'Production webhook endpoint at hooks.acmelogistics.com/koonage is receiving HTTP 504 timeouts on roughly 18% of dispatch confirmation events since yesterday afternoon.',
        category: 'Technical Support',
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        customerId: custMarcusId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 1,
        trail: [
          { status: 'OPEN', by: custMarcusId, comment: 'Request submitted via customer portal.', daysAgo: 1, hour: 8 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to David Okafor for immediate webhook queue inspection.', daysAgo: 1, hour: 9 },
          { status: 'IN_PROGRESS', by: adminDavidId, comment: 'Investigating outbound retry worker latency on EU-West node.', daysAgo: 1, hour: 11 },
        ],
        comments: [
          { by: adminDavidId, visibility: 'PUBLIC', content: 'We confirmed elevated TLS handshake latency on our EU-West delivery pool. Shifting your webhook traffic to the secondary pool now.', daysAgo: 1, hour: 12 },
          { by: adminDavidId, visibility: 'INTERNAL', content: 'Root cause looks like connection pool saturation after batch #4821. Escalated pool scaling PR for review.', daysAgo: 1, hour: 13 },
          { by: custMarcusId, visibility: 'PUBLIC', content: 'Thanks David — retry queue is draining faster over the last 20 minutes. Please keep us updated.', daysAgo: 0, hour: 9 },
        ],
      },
      {
        num: 2,
        title: 'Invoice INV-2026-1142 displays incorrect VAT registration number',
        description: 'Our accounts payable team noticed the November invoice lists our previous subsidiary VAT ID. Please reissue the PDF invoice with GB 482 9104 55 so we can settle before the due date.',
        category: 'Billing and Payments',
        priority: 'HIGH',
        status: 'ASSIGNED',
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 2,
        trail: [
          { status: 'OPEN', by: custMarcusId, comment: 'Request submitted via customer portal.', daysAgo: 2, hour: 14 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Picked up by Elena Vance for billing profile verification and invoice reissue.', daysAgo: 2, hour: 16 },
        ],
        comments: [
          { by: adminElenaId, visibility: 'INTERNAL', content: 'Finance confirmed updated VAT certificate on file. Waiting for PDF regeneration run.', daysAgo: 1, hour: 10 },
        ],
      },
      {
        num: 3,
        title: 'Enable SAML 2.0 SSO for 45 regional warehouse supervisors',
        description: 'We are migrating regional warehouse teams onto Okta SSO and need SAML metadata exchanged for the Acme Logistics workspace.',
        category: 'Account Management',
        priority: 'MEDIUM',
        status: 'ON_HOLD',
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 5,
        trail: [
          { status: 'OPEN', by: custMarcusId, comment: 'Request submitted via customer portal.', daysAgo: 5, hour: 9 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 5, hour: 11 },
          { status: 'IN_PROGRESS', by: adminElenaId, comment: 'Sent Koonage SP Entity ID and ACS URL.', daysAgo: 4, hour: 15 },
          { status: 'ON_HOLD', by: adminElenaId, comment: 'Awaiting signed Okta IdP metadata XML from customer IT team.', daysAgo: 3, hour: 10 },
        ],
        comments: [
          { by: adminElenaId, visibility: 'PUBLIC', content: 'We have shared the Service Provider metadata in your onboarding sheet. Placing this ticket on hold until your IdP XML is uploaded.', daysAgo: 3, hour: 10 },
        ],
      },
      {
        num: 4,
        title: 'Export monthly SLA summary report in CSV format',
        description: 'Could you clarify whether scheduled automated CSV exports are supported for executive SLA reviews, or if we should call the reporting endpoint directly?',
        category: 'General Enquiries',
        priority: 'LOW',
        status: 'RESOLVED',
        customerId: custMarcusId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 9,
        resolvedDaysAgo: 7,
        trail: [
          { status: 'OPEN', by: custMarcusId, comment: 'Request submitted via customer portal.', daysAgo: 9, hour: 10 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 9, hour: 12 },
          { status: 'IN_PROGRESS', by: adminElenaId, comment: 'Drafting response with API reporting examples.', daysAgo: 8, hour: 11 },
          { status: 'RESOLVED', by: adminElenaId, comment: 'Provided scheduled export steps and direct reporting endpoint documentation.', daysAgo: 7, hour: 15 },
        ],
        comments: [
          { by: adminElenaId, visibility: 'PUBLIC', content: 'Automated weekly CSV exports are available in the Reporting schedule view, and we also included the REST query parameters for custom BI imports.', daysAgo: 7, hour: 15 },
          { by: custMarcusId, visibility: 'PUBLIC', content: 'Got everything we needed, appreciate the quick walkthrough.', daysAgo: 7, hour: 17 },
        ],
      },
      {
        num: 5,
        title: 'Scheduled certificate rotation for EU telemetry gateway',
        description: 'Confirming our planned maintenance window on Sunday between 02:00 and 03:00 UTC for mutual TLS client certificate rotation.',
        category: 'Maintenance',
        priority: 'MEDIUM',
        status: 'CLOSED',
        customerId: custMarcusId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 18,
        resolvedDaysAgo: 15,
        trail: [
          { status: 'OPEN', by: custMarcusId, comment: 'Request submitted via customer portal.', daysAgo: 18, hour: 9 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to David Okafor.', daysAgo: 18, hour: 10 },
          { status: 'IN_PROGRESS', by: adminDavidId, comment: 'Staged new intermediate CA chain in gateway truststore.', daysAgo: 16, hour: 14 },
          { status: 'RESOLVED', by: adminDavidId, comment: 'Rotation completed cleanly with zero dropped packets.', daysAgo: 15, hour: 8 },
          { status: 'CLOSED', by: adminElenaId, comment: 'Confirmed post-change verification passed; closing ticket.', daysAgo: 14, hour: 16 },
        ],
        comments: [
          { by: adminDavidId, visibility: 'PUBLIC', content: 'TLS rotation completed inside the maintenance window. All telemetry clients reconnected normally.', daysAgo: 15, hour: 8 },
        ],
      },
      {
        num: 6,
        title: 'SSO callback returns 403 after domain alias migration',
        description: 'After updating our corporate domain alias from nordicfreight.se to nordicfreight.io, three finance users are blocked at the SSO callback step.',
        category: 'Technical Support',
        priority: 'URGENT',
        status: 'OPEN',
        customerId: custHannahId,
        assignedAdminId: null,
        createdDaysAgo: 0,
        trail: [
          { status: 'OPEN', by: custHannahId, comment: 'Request submitted via customer portal.', daysAgo: 0, hour: 8 },
        ],
        comments: [],
      },
      {
        num: 7,
        title: 'Bulk archive obsolete tracking endpoints in sandbox workspace',
        description: 'We have 19 deprecated test endpoints left over from our Q1 staging migration. Please advise on bulk cleanup or archive them on our behalf.',
        category: 'Maintenance',
        priority: 'LOW',
        status: 'OPEN',
        customerId: custHannahId,
        assignedAdminId: null,
        createdDaysAgo: 1,
        trail: [
          { status: 'OPEN', by: custHannahId, comment: 'Request submitted via customer portal.', daysAgo: 1, hour: 15 },
        ],
        comments: [],
      },
      {
        num: 8,
        title: 'Direct debit mandate update for Q1 renewal',
        description: 'Nordic Freight has moved treasury banking to SEB. Please send the updated SEPA direct debit authorization form before the renewal cycle begins.',
        category: 'Billing and Payments',
        priority: 'MEDIUM',
        status: 'IN_PROGRESS',
        customerId: custHannahId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 4,
        trail: [
          { status: 'OPEN', by: custHannahId, comment: 'Request submitted via customer portal.', daysAgo: 4, hour: 10 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 4, hour: 11 },
          { status: 'IN_PROGRESS', by: adminElenaId, comment: 'Preparing SEPA mandate dossier for treasury countersignature.', daysAgo: 3, hour: 14 },
        ],
        comments: [
          { by: adminElenaId, visibility: 'PUBLIC', content: 'Our finance controller is validating the updated IBAN details and will upload the mandate packet today.', daysAgo: 2, hour: 9 },
        ],
      },
      {
        num: 9,
        title: 'Role permissions matrix for external compliance auditors',
        description: 'We need read-only audit access for two external ISO 27001 assessors without allowing modifications to open service tickets.',
        category: 'Account Management',
        priority: 'HIGH',
        status: 'RESOLVED',
        customerId: custHannahId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 11,
        resolvedDaysAgo: 8,
        trail: [
          { status: 'OPEN', by: custHannahId, comment: 'Request submitted via customer portal.', daysAgo: 11, hour: 9 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 11, hour: 12 },
          { status: 'IN_PROGRESS', by: adminElenaId, comment: 'Configured scoped read-only export bundle for assessors.', daysAgo: 10, hour: 14 },
          { status: 'RESOLVED', by: adminElenaId, comment: 'Delivered verified read-only package and access expiration schedule.', daysAgo: 8, hour: 16 },
        ],
        comments: [],
      },
      {
        num: 10,
        title: 'Patient scheduling connector missing timezone offset on DST switch',
        description: 'Two clinic feeds in Manchester shifted appointment reminder timestamps by one hour following the weekend clock adjustment.',
        category: 'Technical Support',
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        customerId: custPriyaId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 2,
        trail: [
          { status: 'OPEN', by: custPriyaId, comment: 'Request submitted via customer portal.', daysAgo: 2, hour: 7 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Escalated immediately to David Okafor.', daysAgo: 2, hour: 8 },
          { status: 'IN_PROGRESS', by: adminDavidId, comment: 'Reproducing IANA Europe/London parsing edge case in ingestion service.', daysAgo: 1, hour: 10 },
        ],
        comments: [
          { by: adminDavidId, visibility: 'INTERNAL', content: 'Legacy CSV feed omitted explicit UTC offset. Applying strict IANA normalization patch in staging.', daysAgo: 1, hour: 14 },
          { by: adminDavidId, visibility: 'PUBLIC', content: 'We isolated the parsing issue to two feeds omitting explicit UTC offsets. A hotfix is undergoing final validation now.', daysAgo: 1, hour: 15 },
        ],
      },
      {
        num: 11,
        title: 'Request annual data retention attestation letter',
        description: 'Our clinical governance board requires an annual signed statement confirming encrypted backups and 90-day audit retention.',
        category: 'General Enquiries',
        priority: 'MEDIUM',
        status: 'OPEN',
        customerId: custPriyaId,
        assignedAdminId: null,
        createdDaysAgo: 3,
        trail: [
          { status: 'OPEN', by: custPriyaId, comment: 'Request submitted via customer portal.', daysAgo: 3, hour: 13 },
        ],
        comments: [],
      },
      {
        num: 12,
        title: 'Duplicate charge reconciliation for October seat expansion',
        description: 'Card statement reflects two identical charges of £420.00 on 14 October for five additional clinician licenses.',
        category: 'Billing and Payments',
        priority: 'HIGH',
        status: 'RESOLVED',
        customerId: custPriyaId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 13,
        resolvedDaysAgo: 11,
        trail: [
          { status: 'OPEN', by: custPriyaId, comment: 'Request submitted via customer portal.', daysAgo: 13, hour: 9 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 13, hour: 10 },
          { status: 'IN_PROGRESS', by: adminElenaId, comment: 'Verified duplicate authorization with payment processor.', daysAgo: 12, hour: 11 },
          { status: 'RESOLVED', by: adminElenaId, comment: 'Full refund issued for duplicate settlement; credit memo attached.', daysAgo: 11, hour: 14 },
        ],
        comments: [
          { by: adminElenaId, visibility: 'PUBLIC', content: 'The duplicate charge of £420.00 has been refunded to your corporate card. Please allow 3–5 business days for the bank ledger to update.', daysAgo: 11, hour: 14 },
        ],
      },
      {
        num: 13,
        title: 'Add secondary disaster recovery contact to escalation roster',
        description: 'Please add Dr. Amina Patel as our backup escalation contact for severity-1 incident notifications.',
        category: 'Account Management',
        priority: 'LOW',
        status: 'CLOSED',
        customerId: custPriyaId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 21,
        resolvedDaysAgo: 20,
        trail: [
          { status: 'OPEN', by: custPriyaId, comment: 'Request submitted via customer portal.', daysAgo: 21, hour: 11 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 21, hour: 13 },
          { status: 'RESOLVED', by: adminElenaId, comment: 'Escalation roster updated and test notification verified.', daysAgo: 20, hour: 10 },
          { status: 'CLOSED', by: adminElenaId, comment: 'Confirmed receipt by customer; closed.', daysAgo: 19, hour: 9 },
        ],
        comments: [],
      },
      {
        num: 14,
        title: 'Settlement reconciliation API returning intermittent 429 limits',
        description: 'Our nightly treasury batch started hitting HTTP 429 rate-limit responses around 01:15 UTC despite staying below the documented 600 req/min quota.',
        category: 'Technical Support',
        priority: 'HIGH',
        status: 'ASSIGNED',
        customerId: custSamuelId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 3,
        trail: [
          { status: 'OPEN', by: custSamuelId, comment: 'Request submitted via customer portal.', daysAgo: 3, hour: 8 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to David Okafor for rate-limit bucket analysis.', daysAgo: 3, hour: 9 },
        ],
        comments: [
          { by: adminDavidId, visibility: 'INTERNAL', content: 'Checking burst token refill window — likely micro-bursting from parallel batch workers.', daysAgo: 2, hour: 11 },
        ],
      },
      {
        num: 15,
        title: 'Request custom onboarding briefing for Lagos engineering pod',
        description: 'Six new backend engineers are joining our integration team next Monday and would benefit from a 45-minute technical walkthrough.',
        category: 'Other',
        priority: 'LOW',
        status: 'OPEN',
        customerId: custSamuelId,
        assignedAdminId: null,
        createdDaysAgo: 4,
        trail: [
          { status: 'OPEN', by: custSamuelId, comment: 'Request submitted via customer portal.', daysAgo: 4, hour: 14 },
        ],
        comments: [],
      },
      {
        num: 16,
        title: 'Database index maintenance confirmation for peak payroll weekend',
        description: 'Can we confirm no disruptive schema migrations are scheduled between the 25th and 28th during our high-volume payroll disbursement window?',
        category: 'Maintenance',
        priority: 'MEDIUM',
        status: 'RESOLVED',
        customerId: custSamuelId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 15,
        resolvedDaysAgo: 14,
        trail: [
          { status: 'OPEN', by: custSamuelId, comment: 'Request submitted via customer portal.', daysAgo: 15, hour: 10 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to David Okafor.', daysAgo: 15, hour: 11 },
          { status: 'RESOLVED', by: adminDavidId, comment: 'Confirmed change-freeze window is registered on the operations calendar.', daysAgo: 14, hour: 15 },
        ],
        comments: [],
      },
      {
        num: 17,
        title: 'Update billing contact email address for quarterly statements',
        description: 'All quarterly billing statements should now go to ap-team@meridianpay.com instead of the legacy finance alias.',
        category: 'Billing and Payments',
        priority: 'LOW',
        status: 'CLOSED',
        customerId: custSamuelId,
        assignedAdminId: adminElenaId,
        createdDaysAgo: 25,
        resolvedDaysAgo: 24,
        trail: [
          { status: 'OPEN', by: custSamuelId, comment: 'Request submitted via customer portal.', daysAgo: 25, hour: 12 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to Elena Vance.', daysAgo: 25, hour: 14 },
          { status: 'RESOLVED', by: adminElenaId, comment: 'Updated billing distribution address.', daysAgo: 24, hour: 9 },
          { status: 'CLOSED', by: adminElenaId, comment: 'Completed and archived.', daysAgo: 23, hour: 10 },
        ],
        comments: [],
      },
      {
        num: 18,
        title: 'Clarify IP allowlist CIDR ranges for egress proxy migration',
        description: 'We are moving our corporate egress proxies next month and need the complete list of Koonage static ingress IPs to pre-configure firewall rules.',
        category: 'Technical Support',
        priority: 'MEDIUM',
        status: 'ON_HOLD',
        customerId: custHannahId,
        assignedAdminId: adminDavidId,
        createdDaysAgo: 6,
        trail: [
          { status: 'OPEN', by: custHannahId, comment: 'Request submitted via customer portal.', daysAgo: 6, hour: 10 },
          { status: 'ASSIGNED', by: adminElenaId, comment: 'Assigned to David Okafor.', daysAgo: 6, hour: 11 },
          { status: 'IN_PROGRESS', by: adminDavidId, comment: 'Shared current CIDR blocks for EU and UK gateways.', daysAgo: 5, hour: 14 },
          { status: 'ON_HOLD', by: adminDavidId, comment: 'Waiting on customer network team to confirm cutover date.', daysAgo: 4, hour: 16 },
        ],
        comments: [],
      },
    ];

    const insertRequest = db.prepare(`
      INSERT INTO service_requests (
        id, request_number, title, description, category_id, priority, status,
        customer_id, assigned_admin_id, created_at, updated_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertHistory = db.prepare(`
      INSERT INTO request_status_history (
        id, request_id, previous_status, new_status, changed_by, comment, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertComment = db.prepare(`
      INSERT INTO request_comments (
        id, request_id, author_id, content, visibility, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const insertNotification = db.prepare(`
      INSERT INTO notifications (
        id, user_id, request_id, title, message, is_read, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const t of tickets) {
      const requestId = `44444444-4444-4444-8444-${String(t.num).padStart(12, '0')}`;
      const requestNumber = `KNG-${year}-${String(t.num).padStart(4, '0')}`;
      const createdAt = daysAgo(t.createdDaysAgo, 8);
      const lastTrail = t.trail[t.trail.length - 1];
      const updatedAt = daysAgo(lastTrail.daysAgo, lastTrail.hour);
      const resolvedAt =
        t.resolvedDaysAgo !== undefined ? daysAgo(t.resolvedDaysAgo, 15) : null;

      insertRequest.run(
        requestId,
        requestNumber,
        t.title,
        t.description,
        catByName[t.category],
        t.priority,
        t.status,
        t.customerId,
        t.assignedAdminId,
        createdAt,
        updatedAt,
        resolvedAt
      );

      let prevStatus: string | null = null;
      for (const step of t.trail) {
        insertHistory.run(
          generateId(),
          requestId,
          prevStatus,
          step.status,
          step.by,
          step.comment,
          daysAgo(step.daysAgo, step.hour)
        );
        prevStatus = step.status;
      }

      for (const c of t.comments) {
        const ts = daysAgo(c.daysAgo, c.hour);
        insertComment.run(
          generateId(),
          requestId,
          c.by,
          c.content,
          c.visibility,
          ts,
          ts
        );
      }

      // Generate sample notifications for recent active tickets
      if (t.num === 1) {
        insertNotification.run(
          generateId(),
          custMarcusId,
          requestId,
          'Update on KNG-' + year + '-0001',
          'David Okafor responded to your urgent webhook timeout request.',
          0,
          daysAgo(1, 12)
        );
        insertNotification.run(
          generateId(),
          adminDavidId,
          requestId,
          'Customer replied on KNG-' + year + '-0001',
          'Marcus Cole added a comment on webhook delivery timeouts.',
          0,
          daysAgo(0, 9)
        );
      }
      if (t.num === 2) {
        insertNotification.run(
          generateId(),
          custMarcusId,
          requestId,
          'Request assigned',
          'Elena Vance was assigned to KNG-' + year + '-0002 (VAT correction).',
          0,
          daysAgo(2, 16)
        );
      }
      if (t.num === 6) {
        insertNotification.run(
          generateId(),
          adminElenaId,
          requestId,
          'New urgent request',
          'Hannah Lindstrom submitted an urgent SSO callback issue (KNG-' + year + '-0006).',
          0,
          daysAgo(0, 8)
        );
      }
      if (t.num === 10) {
        insertNotification.run(
          generateId(),
          adminElenaId,
          requestId,
          'Urgent healthcare feed escalation',
          'David Okafor updated status to In Progress on KNG-' + year + '-0010.',
          1,
          daysAgo(1, 10)
        );
      }
    }

    db.prepare(`
      INSERT OR REPLACE INTO request_sequences (year, last_value) VALUES (?, ?)
    `).run(year, tickets.length);
  });

  transaction();
}
