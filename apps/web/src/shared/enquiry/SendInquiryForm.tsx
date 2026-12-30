import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { Mail, X } from 'lucide-react';
import { ApiError } from '@cabmora/api-client';
import { CABMORA_EVENT_TYPES } from '@cabmora/ui';
import { useAuth } from '@/shared/auth';

import { submitEnquiry } from './api';
import { DEFAULT_DIAL_ISO, composePhone } from './countries';
import { PhoneField } from './PhoneField';
import { SlotPicker } from './SlotPicker';
import type { Enquiry } from './types';

/**
 * The select stores a slug; the API stores `event_type` as the words an admin
 * reads in the pipeline.
 */
export const EVENT_TYPE_LABEL: Record<string, string> = {
  wedding: 'Weddings & Engagements',
  corporate: 'Corporate & Business Events',
  editorial: 'Media & Creative Productions',
  general: 'Other Events',
  ...Object.fromEntries(CABMORA_EVENT_TYPES.map((t) => [t, t])),
};

/**
 * Best-effort mapping from a creator category or package title to one of the
 * standard Cabmora event categories.
 */
export function inferInquirySubject(label?: string | null): string {
  if (!label) return '';
  const lower = label.toLowerCase();
  if (lower.includes('wedding') || lower.includes('bridal') || lower.includes('engage')) {
    return 'Weddings & Engagements';
  }
  if (lower.includes('corporate') || lower.includes('business') || lower.includes('summit') || lower.includes('conference')) {
    return 'Corporate & Business Events';
  }
  if (lower.includes('birthday') || lower.includes('private') || lower.includes('anniversary')) {
    return 'Birthday & Private Celebrations';
  }
  if (lower.includes('church') || lower.includes('relig') || lower.includes('gospel')) {
    return 'Religious & Church Events';
  }
  if (lower.includes('concert') || lower.includes('party') || lower.includes('social') || lower.includes('entertain')) {
    return 'Entertainment & Social Events';
  }
  if (lower.includes('school') || lower.includes('graduat') || lower.includes('educat')) {
    return 'Educational Events';
  }
  if (lower.includes('politic') || lower.includes('community') || lower.includes('charity')) {
    return 'Political & Community Events';
  }
  if (lower.includes('sport') || lower.includes('match') || lower.includes('tournament')) {
    return 'Sports Events';
  }
  if (
    lower.includes('editorial') ||
    lower.includes('commercial') ||
    lower.includes('fashion') ||
    lower.includes('campaign') ||
    lower.includes('brand') ||
    lower.includes('film') ||
    lower.includes('video') ||
    lower.includes('media') ||
    lower.includes('creative')
  ) {
    return 'Media & Creative Productions';
  }
  return 'Other Events';
}

export interface SendInquiryFormProps {
  /** Surface tone — `'light'` matches the main Contact page; `'dark'` blends into dark creator surfaces. */
  tone?: 'light' | 'dark';
  /** Optional studio name for tailored confirmation copy on creator landing/profile pages. */
  studioName?: string;
  /** Optional target creator user ID so the enquiry routes exclusively to that creator's pipeline. */
  creatorId?: string;
  /** Optional pre-selected package badge (e.g. when a visitor clicks "Book {Package}" on a creator landing page). */
  selectedPackage?: string | null;
  onClearPackage?: () => void;
  /** Optional pre-selected Inquiry Type slug (`wedding` | `corporate` | `editorial` | `general`). */
  initialSubject?: string;
  /** Optional prefix so multiple instances on the same document keep unique field IDs. */
  idPrefix?: string;
  /** Omit outer card chrome when rendered inside an existing modal or panel. */
  bare?: boolean;
  /** Hide the inner "Send an Inquiry" heading when an outer Modal already supplies it. */
  hideHeading?: boolean;
  /** Override the submit button classes (e.g. to match a creator landing accent). */
  submitButtonClassName?: string;
  /** Called immediately after the API returns `201 Created` with the persisted enquiry. */
  onSubmitted?: (enquiry: Enquiry) => void;
}

export function SendInquiryForm({
  tone = 'light',
  studioName,
  creatorId,
  selectedPackage,
  onClearPackage,
  initialSubject,
  idPrefix = '',
  bare = false,
  hideHeading = false,
  submitButtonClassName,
  onSubmitted,
}: SendInquiryFormProps) {
  const isDark = tone === 'dark';
  const { user } = useAuth();
  const isClient = user?.role === 'customer';

  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    whatsapp: '',
    subject: initialSubject ?? '',
    message: '',
  });
  const [phoneIso, setPhoneIso] = useState(DEFAULT_DIAL_ISO);
  const [whatsappIso, setWhatsappIso] = useState(DEFAULT_DIAL_ISO);
  const [whatsappSameAsPhone, setWhatsappSameAsPhone] = useState(true);
  const [preferredSlot, setPreferredSlot] = useState<string | null>(null);
  const [eventDate, setEventDate] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isClient || !user) return;
    setFormData((prev) => ({
      ...prev,
      first_name: prev.first_name || user.first_name,
      last_name: prev.last_name || user.last_name,
      email: prev.email || user.email,
    }));
  }, [isClient, user]);

  useEffect(() => {
    if (!initialSubject) return;
    setFormData((prev) => ({ ...prev, subject: initialSubject }));
  }, [initialSubject]);

  const fieldId = (name: string) => (idPrefix ? `${idPrefix}-${name}` : name);

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const trimmedMessage = formData.message.trim();
      const contextPrefix = selectedPackage ? `[Package: ${selectedPackage}]\n\n` : '';
      const created = await submitEnquiry({
        first_name: formData.first_name.trim(),
        last_name: formData.last_name.trim(),
        email: formData.email.trim(),
        phone: composePhone(phoneIso, formData.phone),
        whatsapp: whatsappSameAsPhone
          ? composePhone(phoneIso, formData.phone)
          : composePhone(whatsappIso, formData.whatsapp),
        event_type: EVENT_TYPE_LABEL[formData.subject] ?? formData.subject,
        message: `${contextPrefix}${trimmedMessage}`,
        event_date: eventDate ? `${eventDate}T00:00:00Z` : undefined,
        preferred_slot: preferredSlot ?? undefined,
        creator_id: creatorId || undefined,
      });
      setIsSubmitted(true);
      setFormData({
        first_name: isClient && user ? user.first_name : '',
        last_name: isClient && user ? user.last_name : '',
        email: isClient && user ? user.email : '',
        phone: '',
        whatsapp: '',
        subject: initialSubject ?? '',
        message: '',
      });
      setWhatsappSameAsPhone(true);
      setPreferredSlot(null);
      setEventDate('');
      onSubmitted?.(created);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'We could not send that just now. Please try again, or email us directly.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const wrapperClass = bare
    ? ''
    : isDark
      ? 'bg-panel-800/90 border border-canvas/10 p-8 lg:p-10 rounded-3xl shadow-2xl text-canvas'
      : 'bg-white border border-ink/5 p-8 lg:p-12 shadow-sm text-ink';

  const labelClass = isDark
    ? 'block text-[12px] tracking-[0.14em] uppercase text-canvas/70 font-medium mb-3'
    : 'block text-[12px] tracking-[0.14em] uppercase text-ink/60 font-medium mb-3';

  const inputClass = isDark
    ? 'w-full bg-panel-900 text-canvas placeholder:text-canvas/35 border border-canvas/15 px-4 py-3 text-[16px] outline-none focus:border-gold transition-colors duration-300'
    : 'w-full bg-canvas text-ink border border-ink/10 px-4 py-3 text-[16px] outline-none focus:border-gold transition-colors duration-300';

  const defaultButtonClass = isDark
    ? 'w-full bg-gold text-ink py-4 text-[12px] tracking-[0.16em] uppercase font-semibold hover:bg-gold-dark transition-colors duration-300 disabled:opacity-70 flex items-center justify-center gap-3 cursor-pointer'
    : 'w-full bg-ink text-canvas py-4 text-[12px] tracking-[0.16em] uppercase font-semibold hover:bg-gold transition-colors duration-300 disabled:opacity-70 flex items-center justify-center gap-3 cursor-pointer';

  if (isSubmitted) {
    return (
      <div
        className={`${
          bare
            ? 'p-6 text-center flex flex-col items-center justify-center min-h-[340px]'
            : `${wrapperClass} text-center h-full flex flex-col items-center justify-center min-h-[400px]`
        }`}
      >
        <div className="w-16 h-16 rounded-full bg-gold/15 text-gold flex items-center justify-center mb-6">
          <Mail size={28} strokeWidth={1.5} />
        </div>
        <h3 className={`font-serif text-3xl mb-4 ${isDark ? 'text-white' : 'text-ink'}`}>
          Message Received
        </h3>
        <p
          className={`text-[17px] leading-[1.6] max-w-md mx-auto ${
            isDark ? 'text-canvas/70' : 'text-ink/60'
          }`}
        >
          Thank you for reaching out{studioName ? ` to ${studioName}` : ''}. Our team will review
          your inquiry and get back to you within 24-48 hours.
        </p>
        <button
          type="button"
          onClick={() => setIsSubmitted(false)}
          className={`mt-8 text-[12px] tracking-[0.16em] uppercase font-semibold border-b pb-1 hover:text-gold hover:border-gold transition-colors duration-300 cursor-pointer ${
            isDark ? 'text-canvas border-canvas' : 'text-ink border-ink'
          }`}
        >
          Send Another Message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={wrapperClass}>
      {!hideHeading && (
        <h3 className={`font-serif text-[28px] mb-2 ${isDark ? 'text-white' : 'text-ink'}`}>
          Send an Inquiry
        </h3>
      )}

      {selectedPackage && (
        <div
          className={`mb-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-medium border ${
            isDark
              ? 'bg-gold/15 border-gold/35 text-gold'
              : 'bg-gold/10 border-gold/30 text-ink'
          }`}
        >
          <span>Selected package: {selectedPackage}</span>
          {onClearPackage && (
            <button
              type="button"
              onClick={onClearPackage}
              aria-label="Clear selected package"
              className="hover:opacity-75 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {isClient && user ? (
        <p
          className={`text-[13.5px] mb-8 leading-relaxed ${
            isDark ? 'text-canvas/65' : 'text-ink/60'
          }`}
        >
          Signed in as {user.first_name} {user.last_name} — this comes through as a new booking on
          your account, alongside the work we are already doing for you.
        </p>
      ) : (
        <div className="mb-8" />
      )}

      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor={fieldId('first_name')} className={labelClass}>
              First Name
            </label>
            <input
              type="text"
              id={fieldId('first_name')}
              name="first_name"
              required
              autoComplete="given-name"
              value={formData.first_name}
              onChange={handleChange}
              className={inputClass}
              placeholder="Jane"
            />
          </div>
          <div>
            <label htmlFor={fieldId('last_name')} className={labelClass}>
              Last Name
            </label>
            <input
              type="text"
              id={fieldId('last_name')}
              name="last_name"
              required
              autoComplete="family-name"
              value={formData.last_name}
              onChange={handleChange}
              className={inputClass}
              placeholder="Doe"
            />
          </div>
          <div>
            <label htmlFor={fieldId('email')} className={labelClass}>
              Email Address
            </label>
            <input
              type="email"
              id={fieldId('email')}
              name="email"
              required
              value={formData.email}
              onChange={handleChange}
              className={inputClass}
              placeholder="jane@example.com"
            />
          </div>
        </div>

        <div className="space-y-4">
          <PhoneField
            id={fieldId('phone')}
            label="Phone Number"
            hint="(optional)"
            autoComplete="tel"
            placeholder="7700 900000"
            dialIso={phoneIso}
            onDialChange={setPhoneIso}
            number={formData.phone}
            onNumberChange={(value) => setFormData((prev) => ({ ...prev, phone: value }))}
            tone={tone}
          />

          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={whatsappSameAsPhone}
              onChange={(e) => setWhatsappSameAsPhone(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-gold cursor-pointer"
            />
            <span
              className={`text-[14px] leading-snug ${isDark ? 'text-canvas/70' : 'text-ink/60'}`}
            >
              This is also my WhatsApp number
            </span>
          </label>

          {!whatsappSameAsPhone && (
            <PhoneField
              id={fieldId('whatsapp')}
              label="WhatsApp Number"
              hint="(optional)"
              placeholder="7700 900000"
              dialIso={whatsappIso}
              onDialChange={setWhatsappIso}
              number={formData.whatsapp}
              onNumberChange={(value) => setFormData((prev) => ({ ...prev, whatsapp: value }))}
              tone={tone}
            />
          )}
        </div>

        <div>
          <label htmlFor={fieldId('subject')} className={labelClass}>
            Inquiry Type
          </label>
          <select
            id={fieldId('subject')}
            name="subject"
            required
            value={formData.subject}
            onChange={handleChange}
            className={`${inputClass} appearance-none rounded-none`}
          >
            <option value="" disabled className={isDark ? 'bg-panel-900 text-canvas/60' : ''}>
              Select an event type
            </option>
            {CABMORA_EVENT_TYPES.map((eventType) => (
              <option
                key={eventType}
                value={eventType}
                className={isDark ? 'bg-panel-900 text-canvas' : ''}
              >
                {eventType}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor={fieldId('event_date')} className={labelClass}>
            When is your event?{' '}
            <span
              className={`normal-case tracking-normal ${
                isDark ? 'text-canvas/45' : 'text-ink/40'
              }`}
            >
              if you know
            </span>
          </label>
          <input
            id={fieldId('event_date')}
            name="event_date"
            type="date"
            value={eventDate}
            onChange={(event) => setEventDate(event.target.value)}
            min={new Date().toISOString().slice(0, 10)}
            className={`${inputClass} rounded-none`}
          />
          <p className={`text-[12px] mt-2 ${isDark ? 'text-canvas/50' : 'text-ink/45'}`}>
            It helps us tell you straight away whether we are free.
          </p>
        </div>

        <SlotPicker value={preferredSlot} onChange={setPreferredSlot} tone={tone} />

        <div>
          <label htmlFor={fieldId('message')} className={labelClass}>
            Project Details
          </label>
          <textarea
            id={fieldId('message')}
            name="message"
            required
            value={formData.message}
            onChange={handleChange}
            rows={6}
            className={`${inputClass} resize-none`}
            placeholder="Please share details about your event, location, date, and any specific requests..."
          />
        </div>

        {error && (
          <p
            role="alert"
            className="border border-danger/40 bg-danger/10 text-danger px-4 py-3 text-[13px]"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className={submitButtonClassName ?? defaultButtonClass}
        >
          {isSubmitting ? 'Sending...' : 'Submit Inquiry'}
        </button>
      </div>
    </form>
  );
}
