import Stripe from "stripe";
export function sandbox() {
  const key = process.env.STRIPE_SECRET_KEY;
  return key?.startsWith("sk_test_")
    ? new Stripe(key, { timeout: 12000, maxNetworkRetries: 1 })
    : null;
}
