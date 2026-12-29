import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import {
  INITIAL_CHANNEL_ATTRIBUTION,
  INITIAL_GTM_CAMPAIGNS,
  INITIAL_GTM_LEADS,
  INITIAL_GTM_SEGMENTS,
  SAMPLE_KPI_SUMMARY,
  type GtmCampaign,
  type GtmLead,
} from './server/commerceData';
import {
  canAccessAuditLogs,
  canApproveQuote,
  canReadArtwork,
  canReadOrder,
  canReadQuote,
  checkCapability,
} from './server/authzEngine';
import {
  calculateAuthoritativeOrderTotal,
  createRateLimiter,
  getAuditLogs,
  getArtworkRecord,
  getWebhookSecret,
  isDemoMode,
  isProductionMode,
  isUsingTemporaryWebhookSecret,
  issueSandboxSessionToken,
  listArtworkRecords,
  listGiftCards,
  listProcessedWebhookIds,
  recordAudit,
  redeemGiftCardAtomic,
  resolveActor,
  signWebhookPayload,
  storePrivateArtwork,
  updateArtworkReview,
  verifyAuditChain,
  verifySandboxWebhook,
} from './server/security';
import { ALL_ROLES, ROLE_DEFINITIONS, requiresMfa, type UserRole } from './src/security/rbac';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Capture raw body for webhook HMAC verification
app.use(
  express.json({
    limit: '3mb',
    verify: (req: Request & { rawBody?: string }, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);

// Security headers (no X-Frame-Options because AI Studio renders in an iframe)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Same-origin / forwarded-host CORS policy (no wildcard '*' on authenticated APIs)
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Sandbox-Signature, X-Requested-With');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      }
    } catch {
      // Ignore malformed origin header
    }
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

// Rate limiters
const apiLimiter = createRateLimiter(120, 60 * 1000);
const strictLimiter = createRateLimiter(20, 60 * 1000);
app.use('/api', apiLimiter);

// -----------------------------------------------------------------------------
// In-Memory Sandbox Operational State (clearly marked sample demo records)
// -----------------------------------------------------------------------------
const campaigns: GtmCampaign[] = INITIAL_GTM_CAMPAIGNS.map((c) => ({ ...c }));
const leads: GtmLead[] = INITIAL_GTM_LEADS.map((l) => ({ ...l }));

interface SandboxQuote {
  id: string;
  ownerId: string;
  orgId: string;
  organisationName: string;
  productName: string;
  quantity: number;
  finish: string;
  artworkId?: string;
  artworkStatus: 'none' | 'pending_review' | 'approved' | 'changes_requested';
  status: 'new_enquiry' | 'in_review' | 'quotation_sent' | 'approved' | 'rejected';
  unitEstimateEur: number;
  createdAt: string;
}

const quotes: SandboxQuote[] = [
  {
    id: 'CQ-ORG-A-01',
    ownerId: 'corp_buyer_a',
    orgId: 'org-alpha',
    organisationName: 'Alpha Advisory Group (Sample)',
    productName: 'Copperline Gift Set',
    quantity: 120,
    finish: 'forest',
    artworkStatus: 'pending_review',
    status: 'quotation_sent',
    unitEstimateEur: 47,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'CQ-ORG-B-01',
    ownerId: 'corp_buyer_b',
    orgId: 'org-beta',
    organisationName: 'Beta Architects (Sample)',
    productName: 'Copperline Copper',
    quantity: 60,
    finish: 'copper',
    artworkStatus: 'approved',
    status: 'in_review',
    unitEstimateEur: 75,
    createdAt: new Date().toISOString(),
  },
];

interface SandboxOrder {
  id: string;
  ownerId: string;
  orgId?: string;
  customerLabel: string;
  status: 'pending_payment' | 'paid_sandbox' | 'engraving' | 'fulfilment' | 'dispatched';
  engravingStatus: 'none' | 'pending_review' | 'approved' | 'completed';
  subtotalEur: number;
  discountEur: number;
  taxEur: number;
  shippingEur: number;
  totalEur: number;
  currency: string;
  createdAt: string;
}

const orders: SandboxOrder[] = [
  {
    id: 'CL-SBX-1001',
    ownerId: 'cust_a',
    customerLabel: 'Customer A (Sandbox)',
    status: 'engraving',
    engravingStatus: 'pending_review',
    subtotalEur: 49,
    discountEur: 0,
    taxEur: 10.29,
    shippingEur: 6,
    totalEur: 65.29,
    currency: 'EUR',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'CL-SBX-1002',
    ownerId: 'cust_b',
    customerLabel: 'Customer B (Sandbox)',
    status: 'fulfilment',
    engravingStatus: 'none',
    subtotalEur: 90,
    discountEur: 0,
    taxEur: 18.9,
    shippingEur: 0,
    totalEur: 108.9,
    currency: 'EUR',
    createdAt: new Date().toISOString(),
  },
];

recordAudit({ uid: 'system', role: 'security_administrator' }, 'SYSTEM_BOOT', 'server', 'Copperline sandbox server initialized with default-deny RBAC and HMAC webhook guard.');

// -----------------------------------------------------------------------------
// API Routes
// -----------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: isProductionMode() ? 'production' : 'demo-sandbox',
    demoMode: isDemoMode(),
    paymentsEnabled: false,
    paymentIntegrationOptional: isDemoMode() && !isProductionMode(),
    webhookSecretConfigured: Boolean(getWebhookSecret()),
    usingTemporaryDemoWebhookSecret: isUsingTemporaryWebhookSecret(),
    auditChainValid: verifyAuditChain().valid,
  });
});

// Sandbox RBAC Session Token Issuer (ONLY in non-production preview for testing 12 roles / isolation)
const sandboxSessionSchema = z.object({
  persona: z.enum([
    'visitor',
    'cust_a',
    'cust_b',
    'corp_buyer_a',
    'corp_manager_a',
    'corp_buyer_b',
    'uni_buyer',
    'fulfilment',
    'engraving',
    'support',
    'finance',
    'marketing',
    'admin',
    'sec_admin',
  ]),
});

const SANDBOX_PERSONAS: Record<
  z.infer<typeof sandboxSessionSchema>['persona'],
  { uid: string; role: UserRole; email: string; orgId?: string; mfaVerified: boolean }
> = {
  visitor: { uid: 'visitor', role: 'visitor', email: '', mfaVerified: false },
  cust_a: { uid: 'cust_a', role: 'customer', email: 'customer-a@sandbox.local', mfaVerified: false },
  cust_b: { uid: 'cust_b', role: 'customer', email: 'customer-b@sandbox.local', mfaVerified: false },
  corp_buyer_a: { uid: 'corp_buyer_a', role: 'corporate_buyer', email: 'buyer-a@org-alpha.local', orgId: 'org-alpha', mfaVerified: false },
  corp_manager_a: { uid: 'corp_manager_a', role: 'corporate_manager', email: 'manager-a@org-alpha.local', orgId: 'org-alpha', mfaVerified: true },
  corp_buyer_b: { uid: 'corp_buyer_b', role: 'corporate_buyer', email: 'buyer-b@org-beta.local', orgId: 'org-beta', mfaVerified: false },
  uni_buyer: { uid: 'uni_buyer', role: 'university_buyer', email: 'buyer@campus.local', orgId: 'uni-sample', mfaVerified: false },
  fulfilment: { uid: 'staff_fulfil', role: 'fulfilment_staff', email: 'fulfilment@copperline.local', mfaVerified: true },
  engraving: { uid: 'staff_engrave', role: 'engraving_staff', email: 'engraving@copperline.local', mfaVerified: true },
  support: { uid: 'staff_support', role: 'support', email: 'support@copperline.local', mfaVerified: true },
  finance: { uid: 'staff_finance', role: 'finance', email: 'finance@copperline.local', mfaVerified: true },
  marketing: { uid: 'staff_mktg', role: 'marketing', email: 'marketing@copperline.local', mfaVerified: true },
  admin: { uid: 'staff_admin', role: 'administrator', email: 'admin@copperline.local', mfaVerified: true },
  sec_admin: { uid: 'staff_secadmin', role: 'security_administrator', email: 'secadmin@copperline.local', mfaVerified: true },
};

app.post('/api/auth/sandbox-session', strictLimiter, (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Sandbox session issuer is disabled in production.' });
  }
  const parsed = sandboxSessionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid persona selection.' });
  const p = SANDBOX_PERSONAS[parsed.data.persona];
  const token = issueSandboxSessionToken({
    uid: p.uid,
    role: p.role,
    email: p.email,
    emailVerified: p.role !== 'visitor',
    mfaVerified: p.mfaVerified,
    orgId: p.orgId,
  });
  recordAudit(
    { uid: p.uid, role: p.role },
    'SANDBOX_SESSION_ISSUED',
    `role:${p.role}`,
    `Issued signed in-memory sandbox token (${parsed.data.persona})`
  );
  res.json({
    token,
    actor: {
      uid: p.uid,
      role: p.role,
      email: p.email,
      orgId: p.orgId,
      mfaVerified: p.mfaVerified,
      mfaRequired: requiresMfa(p.role),
    },
  });
});

// Role matrix metadata (read-only)
app.get('/api/security/roles', async (req, res) => {
  const actor = await resolveActor(req);
  res.json({
    currentRole: actor.role,
    roles: ALL_ROLES.map((r) => ROLE_DEFINITIONS[r]),
  });
});

// Authoritative server-side price calculation (detects & blocks client tampering)
const pricingSchema = z.object({
  currency: z.enum(['EUR', 'GBP', 'INR', 'AED', 'USD', 'SGD']).default('EUR'),
  giftCardCode: z.string().max(40).optional(),
  lines: z
    .array(
      z.object({
        productId: z.string().min(2).max(48),
        capacity: z.string().max(24).optional(),
        qty: z.number().int().min(1).max(500),
        hasEngraving: z.boolean().optional(),
        hasGiftBox: z.boolean().optional(),
        hasMatchingCup: z.boolean().optional(),
        hasCarrySleeve: z.boolean().optional(),
        clientClaimedUnitEur: z.number().optional(),
      })
    )
    .min(1)
    .max(30),
});

app.post('/api/pricing/calculate', async (req, res) => {
  const parsed = pricingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid cart payload.' });
  const actor = await resolveActor(req);
  try {
    const giftCards = listGiftCards();
    let gcAmount = 0;
    if (parsed.data.giftCardCode) {
      const code = parsed.data.giftCardCode.trim().toUpperCase();
      const match = giftCards.find((g) => g.code === code && g.status === 'active');
      if (match) gcAmount = match.amountEur;
    }
    const result = calculateAuthoritativeOrderTotal(parsed.data.lines, parsed.data.currency, gcAmount);
    if (result.priceTamperDetected) {
      recordAudit(
        actor,
        'PRICE_TAMPER_BLOCKED',
        '/api/pricing/calculate',
        `Client-submitted unit price differed from server catalog; authoritative total €${result.totalEur} enforced.`
      );
    }
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to compute price.' });
  }
});

// Sandbox Gift Card Redemption (Atomic single-use)
const redeemSchema = z.object({
  code: z.string().min(4).max(40),
  orderId: z.string().min(4).max(64).regex(/^[a-zA-Z0-9_\-]+$/),
});

app.post('/api/gift-cards/redeem', strictLimiter, async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'giftcard:redeem');
  if (!authz.allowed && actor.role !== 'administrator') {
    return res.status(403).json({ error: authz.reason });
  }
  const parsed = redeemSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid gift card redemption payload.' });
  const outcome = await redeemGiftCardAtomic(parsed.data.code, actor.uid, parsed.data.orderId);
  if (!outcome.ok) {
    recordAudit(actor, 'GIFT_CARD_REDEEM_REJECTED', parsed.data.code, outcome.error || 'Rejected');
    return res.status(409).json({ error: outcome.error });
  }
  recordAudit(actor, 'GIFT_CARD_REDEEMED', parsed.data.code, `Redeemed €${outcome.amountEur} on ${parsed.data.orderId}`);
  res.json(outcome);
});

app.get('/api/gift-cards', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'giftcard:manage');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  res.json({ cards: listGiftCards() });
});

// Private Artwork Upload & Review
const uploadArtworkSchema = z.object({
  fileName: z.string().min(1).max(80),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/svg+xml']),
  base64Data: z.string().min(4).max(3_000_000),
});

app.post('/api/artwork/upload', strictLimiter, async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'artwork:upload');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const parsed = uploadArtworkSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid upload payload.' });
  const buffer = Buffer.from(parsed.data.base64Data, 'base64');
  const stored = storePrivateArtwork(actor.uid, actor.orgId, parsed.data.fileName, parsed.data.mimeType, buffer);
  if (!stored.ok || !stored.record) {
    recordAudit(actor, 'ARTWORK_UPLOAD_REJECTED', parsed.data.fileName, stored.error || 'Validation failed');
    return res.status(400).json({ error: stored.error });
  }
  recordAudit(actor, 'ARTWORK_UPLOADED', stored.record.artworkId, `Validated ${stored.record.mimeType} (${stored.record.sizeBytes} bytes)`);
  res.status(201).json({ record: stored.record });
});

app.get('/api/artwork', async (req, res) => {
  const actor = await resolveActor(req);
  if (actor.role === 'visitor') return res.status(401).json({ error: 'Authentication required.' });
  const visible = listArtworkRecords().filter((r) => canReadArtwork(actor, r).allowed);
  res.json({ records: visible });
});

app.get('/api/artwork/:artworkId', async (req, res) => {
  const actor = await resolveActor(req);
  const rec = getArtworkRecord(req.params.artworkId);
  if (!rec) return res.status(404).json({ error: 'Artwork not found.' });
  const authz = canReadArtwork(actor, rec);
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  res.json({ record: rec });
});

app.patch('/api/artwork/:artworkId/review', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'artwork:review');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const schema = z.object({ status: z.enum(['pending_review', 'approved', 'changes_requested']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid review status.' });
  const updated = updateArtworkReview(req.params.artworkId, parsed.data.status);
  if (!updated) return res.status(404).json({ error: 'Artwork not found.' });
  recordAudit(actor, 'ARTWORK_REVIEWED', updated.artworkId, `Set review status to ${parsed.data.status}`);
  res.json({ record: updated });
});

// Orders (strict customer & role isolation)
app.get('/api/orders', async (req, res) => {
  const actor = await resolveActor(req);
  if (actor.role === 'visitor') return res.status(401).json({ error: 'Authentication required.' });
  const visible = orders.filter((o) => canReadOrder(actor, o).allowed);
  res.json({ orders: visible });
});

// Corporate Quotes (strict org isolation + approval flow)
app.get('/api/quotes', async (req, res) => {
  const actor = await resolveActor(req);
  if (actor.role === 'visitor') return res.status(401).json({ error: 'Authentication required.' });
  const visible = quotes.filter((q) => canReadQuote(actor, q).allowed);
  res.json({ quotes: visible });
});

app.patch('/api/quotes/:quoteId/status', async (req, res) => {
  const actor = await resolveActor(req);
  const q = quotes.find((item) => item.id === req.params.quoteId);
  if (!q) return res.status(404).json({ error: 'Quote not found.' });
  const schema = z.object({ status: z.enum(['new_enquiry', 'in_review', 'quotation_sent', 'approved', 'rejected']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid status.' });

  if (parsed.data.status === 'approved' || parsed.data.status === 'rejected') {
    const authz = canApproveQuote(actor, q);
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  } else {
    const authz = checkCapability(actor, 'quote:manage_all');
    if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  }

  q.status = parsed.data.status;
  recordAudit(actor, 'QUOTE_STATUS_UPDATED', q.id, `${q.organisationName} -> ${q.status}`);
  res.json({ quote: q });
});

// GTM Dashboard APIs (protected: marketing, finance, administrator, security_administrator)
app.get('/api/gtm/overview', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'gtm:read');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  res.json({
    isSampleDemo: true,
    kpis: SAMPLE_KPI_SUMMARY,
    campaigns,
    segments: INITIAL_GTM_SEGMENTS,
    attribution: INITIAL_CHANNEL_ATTRIBUTION,
    leads,
  });
});

app.patch('/api/gtm/campaigns/:id', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'gtm:write');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const cmp = campaigns.find((c) => c.id === req.params.id);
  if (!cmp) return res.status(404).json({ error: 'Campaign not found.' });
  const schema = z.object({ status: z.enum(['Active', 'Planned', 'Draft', 'Paused']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid campaign status.' });
  cmp.status = parsed.data.status;
  recordAudit(actor, 'CAMPAIGN_STATUS_UPDATED', cmp.id, `${cmp.name} -> ${cmp.status}`);
  res.json({ campaign: cmp });
});

app.patch('/api/gtm/leads/:id', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'gtm:write');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const lead = leads.find((l) => l.id === req.params.id);
  if (!lead) return res.status(404).json({ error: 'Lead not found.' });
  const schema = z.object({
    status: z.enum(['New', 'Qualified', 'Proposal', 'Won', 'Lost']).optional(),
    nextAction: z.string().min(2).max(160).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid lead update.' });
  if (parsed.data.status) lead.status = parsed.data.status;
  if (parsed.data.nextAction) lead.nextAction = parsed.data.nextAction;
  recordAudit(actor, 'LEAD_UPDATED', lead.id, `${lead.accountName} -> ${lead.status}`);
  res.json({ lead });
});

// Audit Logs (read restricted strictly to administrator & security_administrator)
app.get('/api/audit-logs', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = canAccessAuditLogs(actor);
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  res.json({
    chain: verifyAuditChain(),
    processedWebhooks: listProcessedWebhookIds().length,
    logs: getAuditLogs(),
  });
});

// Verified Sandbox Payment Webhook (HMAC-SHA256 + timing-safe + idempotency)
app.post('/api/webhooks/sandbox-payment', strictLimiter, (req: Request & { rawBody?: string }, res: Response) => {
  const sig = req.headers['x-sandbox-signature'] as string | undefined;
  const rawBody = req.rawBody ?? JSON.stringify(req.body ?? {});
  const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId : '';
  const check = verifySandboxWebhook(rawBody, sig, eventId);
  if (!check.ok) {
    recordAudit(
      { uid: 'webhook', role: 'visitor' },
      check.misconfigured ? 'WEBHOOK_SECRET_MISSING' : 'WEBHOOK_SIGNATURE_REJECTED',
      eventId || 'unknown',
      check.error || 'Rejected'
    );
    return res.status(check.misconfigured ? 503 : 401).json({ error: check.error });
  }
  if (check.duplicate) {
    return res.status(200).json({ received: true, duplicate: true });
  }
  const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : 'unknown';
  const order = orders.find((o) => o.id === orderId);
  if (order) {
    order.status = 'paid_sandbox';
  }
  recordAudit({ uid: 'webhook', role: 'finance' }, 'WEBHOOK_SANDBOX_VERIFIED', eventId, `Verified sandbox payment event for order ${orderId}`);
  res.status(200).json({ received: true, duplicate: false, orderId });
});

// Non-production helper to run a live signed sandbox webhook ping using a temporary per-test secret
app.post('/api/webhooks/sandbox-simulate', strictLimiter, async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Disabled in production.' });
  }
  const actor = await resolveActor(req);
  const authz = checkCapability(actor, 'audit:read');
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const tempTestSecret = crypto.randomBytes(32).toString('hex');
  const eventId = `evt_sbx_${crypto.randomBytes(4).toString('hex')}`;
  const payload = JSON.stringify({ eventId, orderId: 'CL-SBX-1001', amountEur: 65.29, mode: 'sandbox' });
  const validSig = signWebhookPayload(payload, tempTestSecret);
  const goodRes = verifySandboxWebhook(payload, validSig, eventId, tempTestSecret);
  const dupRes = verifySandboxWebhook(payload, validSig, eventId, tempTestSecret);
  const badRes = verifySandboxWebhook(payload, '0'.repeat(64), `evt_bad_${crypto.randomBytes(3).toString('hex')}`, tempTestSecret);
  recordAudit(actor, 'WEBHOOK_SELF_TEST', eventId, `Valid=${goodRes.ok}, DupIgnored=${Boolean(dupRes.duplicate)}, BadRejected=${!badRes.ok}`);
  res.json({
    eventId,
    usedTemporaryDemoSecret: true,
    validAccepted: goodRes.ok && !goodRes.duplicate,
    duplicateSafelyIgnored: dupRes.ok && dupRes.duplicate === true,
    tamperedSignatureRejected: !badRes.ok,
  });
});

// Backup docs endpoint (read restricted to administrator / security_administrator)
app.get('/api/security/backup-doc', async (req, res) => {
  const actor = await resolveActor(req);
  const authz = canAccessAuditLogs(actor);
  if (!authz.allowed) return res.status(403).json({ error: authz.reason });
  const docPath = path.resolve(process.cwd(), 'docs', 'BACKUP_AND_RECOVERY.md');
  if (!fs.existsSync(docPath)) return res.status(404).json({ error: 'Runbook not found.' });
  res.json({ content: fs.readFileSync(docPath, 'utf8') });
});

// -----------------------------------------------------------------------------
// Static / Vite Integration
// -----------------------------------------------------------------------------
const port = Number(process.env.PORT || 3000);

async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Copperline server listening on http://0.0.0.0:${port}`);
  });
}

start();
