import React from 'react';
import { useForm, ValidationError } from '@formspree/react';
import { CheckCircle2, Loader2, Send, Mail, MessageSquare } from 'lucide-react';

export const FORMSPREE_FORM_ID = 'xqpbqwbd';
export const FORMSPREE_ENDPOINT = `https://formspree.io/f/${FORMSPREE_FORM_ID}`;

interface FormspreeContactFormProps {
  defaultTopic?: string;
}

export const FormspreeContactForm: React.FC<FormspreeContactFormProps> = ({
  defaultTopic = 'Product & Remedy Inquiry',
}) => {
  const [state, handleSubmit, reset] = useForm(FORMSPREE_FORM_ID, {
    data: {
      store: 'Karar Matab Unani Herbal Care',
    },
  });

  if (state.succeeded) {
    return (
      <div className="rounded-2xl border border-[#BCEAA8] dark:border-emerald-800 bg-[#F7FBF6] dark:bg-[#0D2112] p-6 sm:p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-[#0AA725]" />
        <h3 className="mt-3 text-xl font-extrabold text-[#023F12] dark:text-[#86EFAC]">
          Message Sent Successfully
        </h3>
        <p className="mt-2 text-sm text-gray-700 dark:text-emerald-100/80 max-w-md mx-auto">
          Thank you for reaching out to Karar Matab. Our Unani support team has received your
          message and will reply to your email shortly.
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#023F12] hover:bg-[#055719] px-5 py-2.5 text-xs font-bold text-white transition-colors cursor-pointer"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Send Another Message</span>
        </button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-gray-200 dark:border-emerald-900 bg-white dark:bg-[#0D2112] p-5 sm:p-7 shadow-sm space-y-4"
    >
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 dark:border-emerald-900/70 pb-3.5">
        <div>
          <h2 className="text-lg font-extrabold text-[#023F12] dark:text-[#86EFAC] flex items-center gap-2">
            <Mail className="h-5 w-5 text-[#0AA725]" />
            <span>Send Us a Message</span>
          </h2>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-emerald-200/75">
            Questions about remedies, orders, or Unani guidance? Write to us directly.
          </p>
        </div>
      </div>

      <ValidationError
        errors={state.errors}
        className="rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="block text-xs font-bold text-gray-700 dark:text-emerald-100"
          >
            Your Name
          </label>
          <input
            id="contact-name"
            type="text"
            name="name"
            required
            placeholder="Full Name"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#081A0D] px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-[#0AA725] focus:outline-none"
          />
          <ValidationError
            prefix="Name"
            field="name"
            errors={state.errors}
            className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400"
          />
        </div>

        <div>
          <label
            htmlFor="contact-email"
            className="block text-xs font-bold text-gray-700 dark:text-emerald-100"
          >
            Your Email
          </label>
          <input
            id="contact-email"
            type="email"
            name="email"
            required
            placeholder="you@example.com"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#081A0D] px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-[#0AA725] focus:outline-none"
          />
          <ValidationError
            prefix="Email"
            field="email"
            errors={state.errors}
            className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-phone"
            className="block text-xs font-bold text-gray-700 dark:text-emerald-100"
          >
            Phone / WhatsApp (Optional)
          </label>
          <input
            id="contact-phone"
            type="tel"
            name="phone"
            placeholder="03XX-XXXXXXX"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#081A0D] px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-[#0AA725] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="contact-topic"
            className="block text-xs font-bold text-gray-700 dark:text-emerald-100"
          >
            Topic
          </label>
          <select
            id="contact-topic"
            name="topic"
            defaultValue={defaultTopic}
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#081A0D] px-3 py-2 text-sm text-gray-900 dark:text-white focus:border-[#0AA725] focus:outline-none"
          >
            <option value="Product & Remedy Inquiry">Product &amp; Remedy Inquiry</option>
            <option value="Order & Delivery Support">Order &amp; Delivery Support</option>
            <option value="Hakeem Consultation">Hakeem Consultation</option>
            <option value="Wholesale / Bulk Order">Wholesale / Bulk Order</option>
            <option value="Feedback & Suggestions">Feedback &amp; Suggestions</option>
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="block text-xs font-bold text-gray-700 dark:text-emerald-100"
        >
          Your Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={4}
          placeholder="Write your question, order ID, or herbal inquiry..."
          className="mt-1 w-full rounded-lg border border-gray-300 dark:border-emerald-800 bg-white dark:bg-[#081A0D] px-3 py-2 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-[#0AA725] focus:outline-none"
        />
        <ValidationError
          prefix="Message"
          field="message"
          errors={state.errors}
          className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400"
        />
      </div>

      <button
        type="submit"
        disabled={state.submitting}
        className="btn-sheen flex w-full items-center justify-center gap-2 rounded-lg bg-[#0AA725] hover:bg-[#098d20] disabled:opacity-60 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors cursor-pointer"
      >
        {state.submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Sending...</span>
          </>
        ) : (
          <>
            <Send className="h-4 w-4" />
            <span>Send Message</span>
          </>
        )}
      </button>
    </form>
  );
};
