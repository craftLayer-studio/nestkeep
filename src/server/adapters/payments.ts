import { buildUpiUri, type Paise } from "@/domain";

/**
 * Payment links. The free interim path is a UPI intent link straight to the owner's VPA
 * (money never passes through NestKeep). A gateway adapter (Razorpay/Cashfree Autopay)
 * would implement the same interface and confirm payments by webhook.
 */
export interface PaymentLinks {
  rentLink(params: { vpa: string; payeeName: string; amount: Paise; note: string; reference: string }): string;
}

export const upiIntentLinks: PaymentLinks = {
  rentLink: ({ vpa, payeeName, amount, note, reference }) => buildUpiUri({ vpa, payeeName, amount, note, reference }),
};
