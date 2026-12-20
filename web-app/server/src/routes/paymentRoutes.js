const express = require('express');
const Stripe = require('stripe');
const Appointment = require('../models/Appointment');
const Payment = require('../models/Payment');
const { authenticate, requireRole } = require('../middleware/auth');
const { recordAudit } = require('../utils/audit');

const router = express.Router();

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  if (!key || key.includes('replace_with')) {
    return null;
  }
  return new Stripe(key);
}

/**
 * Idempotently mark a payment as paid for a verified Stripe session/intent (FR-32, FR-35).
 */
async function markOnlinePaymentPaid({ paymentId, providerReference, stripeSessionId, actorRole = 'provider', actorId = null }) {
  const existingByRef = await Payment.findOne({ providerReference });
  if (existingByRef) {
    return existingByRef; // Idempotent: already processed
  }

  const payment = await Payment.findById(paymentId);
  if (!payment) return null;
  if (payment.status === 'paid') return payment;

  const beforeStatus = payment.status;
  payment.method = 'online';
  payment.provider = 'stripe';
  payment.status = 'paid';
  payment.providerReference = providerReference;
  if (stripeSessionId) payment.stripeSessionId = stripeSessionId;
  payment.paidAt = new Date();
  await payment.save();

  await recordAudit({
    actorId,
    actorRole,
    entityType: 'Payment',
    entityId: payment._id,
    action: 'stripe_verified_paid',
    beforeState: { status: beforeStatus },
    afterState: { status: 'paid', providerReference },
  });

  return payment;
}

// FR-32, FR-35: Stripe Webhook (mounted with express.raw in index.js)
async function handleStripeWebhook(req, res) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!stripe || !webhookSecret || webhookSecret.includes('replace_with')) {
    return res.status(400).send('Stripe webhook not configured');
  }

  let event;
  try {
    const sig = req.headers['stripe-signature'];
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook signature error: ${err.message}`);
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const paymentId = session.metadata?.paymentId;
      const providerRef = session.payment_intent || session.id;
      if (paymentId && session.payment_status === 'paid') {
        await markOnlinePaymentPaid({
          paymentId,
          providerReference: String(providerRef),
          stripeSessionId: session.id,
        });
      }
    } else if (event.type === 'checkout.session.expired') {
      const session = event.data.object;
      const paymentId = session.metadata?.paymentId;
      if (paymentId) {
        await Payment.findOneAndUpdate(
          { _id: paymentId, status: 'pending' },
          { status: 'expired', failureReason: 'Checkout session expired' }
        );
      }
    } else if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object;
      const paymentId = intent.metadata?.paymentId;
      if (paymentId) {
        await Payment.findOneAndUpdate(
          { _id: paymentId, status: { $ne: 'paid' } },
          { status: 'failed', failureReason: intent.last_payment_error?.message || 'Payment failed' }
        );
      }
    }
    return res.json({ received: true });
  } catch (err) {
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
}

router.use(authenticate);

// FR-31, FR-44: Create Stripe Test Mode Checkout Session
router.post('/create-checkout', requireRole('customer'), async (req, res) => {
  try {
    const { appointmentId } = req.body;
    const appt = await Appointment.findOne({ _id: appointmentId, customerId: req.user._id });
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });
    if (appt.status === 'cancelled') {
      return res.status(400).json({ error: 'Cannot pay for a cancelled appointment' });
    }

    const payment = await Payment.findOne({ appointmentId: appt._id });
    if (!payment) return res.status(404).json({ error: 'Payment record not found' });
    if (payment.status === 'paid') {
      return res.status(400).json({ error: 'This booking is already paid' });
    }

    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(400).json({
        error:
          'Stripe Test Mode key (STRIPE_SECRET_KEY) is not configured in web-app/server/.env. Add your sk_test_... key or use Cash at Shop.',
      });
    }

    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: appt.selectedServices.map((svc) => ({
        price_data: {
          currency: (payment.currency || 'USD').toLowerCase(),
          product_data: { name: svc.name },
          unit_amount: Math.round(svc.priceSnapshot * 100),
        },
        quantity: 1,
      })),
      metadata: {
        appointmentId: String(appt._id),
        paymentId: String(payment._id),
        bookingRef: appt.bookingRef,
      },
      success_url: `${clientUrl}/customer?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/customer?payment=cancelled&bookingRef=${encodeURIComponent(appt.bookingRef)}`,
    });

    payment.method = 'online';
    payment.provider = 'stripe';
    payment.status = 'pending';
    payment.stripeSessionId = session.id;
    payment.mode = process.env.PAYMENT_MODE || 'sandbox';
    await payment.save();

    return res.json({
      checkoutUrl: session.url,
      sessionId: session.id,
      mode: payment.mode,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to create Stripe checkout' });
  }
});

// FR-32, FR-33: Verify Stripe Checkout Session server-side after redirect
router.post('/verify-session', requireRole('customer'), async (req, res) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) return res.status(400).json({ error: 'sessionId is required' });

    const stripe = getStripeClient();
    if (!stripe) return res.status(400).json({ error: 'Stripe is not configured' });

    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const paymentId = session.metadata?.paymentId;
    if (!paymentId) return res.status(400).json({ error: 'Missing payment metadata on session' });

    if (session.payment_status === 'paid') {
      const providerRef = String(session.payment_intent || session.id);
      const updated = await markOnlinePaymentPaid({
        paymentId,
        providerReference: providerRef,
        stripeSessionId: session.id,
        actorRole: 'customer',
        actorId: req.user._id,
      });
      return res.json({ verified: true, payment: updated });
    }

    return res.json({
      verified: false,
      status: session.payment_status,
      message: 'Payment has not settled yet.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Verification failed' });
  }
});

// FR-34: Receipt data for customer, barber, or admin
router.get('/receipt/:appointmentId', async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.appointmentId)
      .populate('customerId', 'name email phone')
      .populate('barberId', 'name barberProfile');
    if (!appt) return res.status(404).json({ error: 'Appointment not found' });

    if (
      req.user.role === 'customer' &&
      String(appt.customerId?._id || appt.customerId) !== String(req.user._id)
    ) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const payment = await Payment.findOne({ appointmentId: appt._id }).populate(
      'collectedBy',
      'name role'
    );

    return res.json({
      receipt: {
        bookingRef: appt.bookingRef,
        status: appt.status,
        createdAt: appt.createdAt,
        startAt: appt.startAt,
        plannedEndAt: appt.plannedEndAt,
        customerName: appt.isWalkIn ? appt.walkInCustomerName : appt.customerId?.name,
        barberName: appt.barberId?.name,
        services: appt.selectedServices,
        serviceMinutes: appt.serviceMinutes,
        cleanupBufferMinutes: appt.cleanupBufferMinutes,
        allocatedMinutes: appt.allocatedMinutes,
        totalAmount: appt.totalPriceSnapshot,
        payment: payment
          ? {
              method: payment.method,
              status: payment.status,
              mode: payment.mode,
              provider: payment.provider,
              providerReference: payment.providerReference,
              paidAt: payment.paidAt,
              collectedBy: payment.collectedBy?.name || null,
            }
          : null,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load receipt' });
  }
});

module.exports = { router, handleStripeWebhook };
