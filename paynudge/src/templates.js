// Reminder texts for every step and language.
// Each WhatsApp text must match a template approved in Meta Business Manager:
// the placeholders {customer} {business} {number} {amount} {due} {link}
// become {{1}}..{{6}} in that order (see docs/whatsapp-templates.md).

export const STEPS = [
  { key: "pre_due", offsetDays: -3 },
  { key: "due", offsetDays: 0 },
  { key: "check", offsetDays: 3 },
  { key: "clear", offsetDays: 7 },
  { key: "firm", offsetDays: 14 },
  { key: "final", offsetDays: 30 },
];

export const PLACEHOLDERS = ["customer", "business", "number", "amount", "due", "link"];

export const LANGS = {
  en: { locale: "en-GB", waCode: "en", name: "English" },
  de: { locale: "de-DE", waCode: "de", name: "Deutsch" },
  bn: { locale: "bn-BD", waCode: "bn", name: "বাংলা" },
  ar: { locale: "ar-AE", waCode: "ar", name: "العربية" },
  hi: { locale: "hi-IN", waCode: "hi", name: "हिन्दी" },
};

const T = {
  en: {
    pre_due: "Hi {customer}, a friendly reminder from {business}: invoice {number} for {amount} is due on {due}. Pay here: {link}",
    due: "Hi {customer}, invoice {number} for {amount} from {business} is due today. Pay here: {link}. Thank you!",
    check: "Hi {customer}, just checking that you received invoice {number} for {amount} from {business} (due {due}). Happy to resend it. Pay here: {link}",
    clear: "Hi {customer}, invoice {number} for {amount} from {business} is now 7 days overdue. Could you let us know when it will be paid? Pay here: {link}. If you have already paid, just reply \"paid\".",
    firm: "Hello {customer}, invoice {number} for {amount} from {business} was due on {due} and is still open. Please arrange payment or reply with a payment date. Pay here: {link}",
    final: "Hello {customer}, this is a final reminder from {business}: invoice {number} for {amount} is 30 days overdue. Please pay now or contact us today to agree on next steps. Pay here: {link}",
    optOut: "Reply STOP to opt out.",
    subject: "Invoice {number} from {business}: payment reminder",
  },
  de: {
    pre_due: "Guten Tag {customer}, eine freundliche Erinnerung von {business}: Die Rechnung {number} über {amount} ist am {due} fällig. Bezahlen: {link}",
    due: "Guten Tag {customer}, die Rechnung {number} über {amount} von {business} ist heute fällig. Bezahlen: {link}. Vielen Dank!",
    check: "Guten Tag {customer}, ist die Rechnung {number} über {amount} von {business} (fällig am {due}) bei Ihnen angekommen? Wir senden sie gerne erneut. Bezahlen: {link}",
    clear: "Guten Tag {customer}, die Rechnung {number} über {amount} von {business} ist seit 7 Tagen überfällig. Dürfen wir Sie um einen Zahlungstermin bitten? Bezahlen: {link}. Falls bereits bezahlt, antworten Sie einfach „bezahlt“.",
    firm: "Guten Tag {customer}, die Rechnung {number} über {amount} von {business} war am {due} fällig und ist weiterhin offen. Bitte veranlassen Sie die Zahlung oder nennen Sie uns einen Zahlungstermin. Bezahlen: {link}",
    final: "Guten Tag {customer}, dies ist eine letzte Erinnerung von {business}: Die Rechnung {number} über {amount} ist seit 30 Tagen überfällig. Bitte zahlen Sie umgehend oder kontaktieren Sie uns heute, um das weitere Vorgehen abzustimmen. Bezahlen: {link}",
    optOut: "Abmelden: STOP",
    subject: "Rechnung {number} von {business}: Zahlungserinnerung",
  },
  bn: {
    pre_due: "আসসালামু আলাইকুম {customer}, {business} থেকে একটি স্মরণ: ইনভয়েস {number} ({amount}) পরিশোধের শেষ তারিখ {due}। পেমেন্ট: {link}",
    due: "আসসালামু আলাইকুম {customer}, {business}-এর ইনভয়েস {number} ({amount}) আজ পরিশোধের শেষ দিন। পেমেন্ট: {link}। ধন্যবাদ!",
    check: "আসসালামু আলাইকুম {customer}, {business}-এর ইনভয়েস {number} ({amount}, শেষ তারিখ {due}) কি আপনি পেয়েছেন? প্রয়োজনে আবার পাঠাতে পারি। পেমেন্ট: {link}",
    clear: "আসসালামু আলাইকুম {customer}, {business}-এর ইনভয়েস {number} ({amount}) ৭ দিন ধরে বকেয়া আছে। কবে পরিশোধ করতে পারবেন, একটু জানাবেন? পেমেন্ট: {link}। ইতিমধ্যে দিয়ে থাকলে শুধু \"paid\" লিখে উত্তর দিন।",
    firm: "আসসালামু আলাইকুম {customer}, {business}-এর ইনভয়েস {number} ({amount}) এর শেষ তারিখ ছিল {due}, এখনও বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন অথবা একটি তারিখ জানান। পেমেন্ট: {link}",
    final: "আসসালামু আলাইকুম {customer}, {business} থেকে শেষ স্মরণ: ইনভয়েস {number} ({amount}) ৩০ দিন ধরে বকেয়া। অনুগ্রহ করে আজই পরিশোধ করুন অথবা আমাদের সাথে যোগাযোগ করুন। পেমেন্ট: {link}",
    optOut: "বন্ধ করতে STOP লিখুন।",
    subject: "{business}-এর ইনভয়েস {number}: পেমেন্ট স্মরণ",
  },
  ar: {
    pre_due: "السلام عليكم {customer}، تذكير ودي من {business}: الفاتورة رقم {number} بقيمة {amount} مستحقة بتاريخ {due}. رابط الدفع: {link}",
    due: "السلام عليكم {customer}، الفاتورة رقم {number} بقيمة {amount} من {business} مستحقة اليوم. رابط الدفع: {link}. شكراً لكم.",
    check: "السلام عليكم {customer}، هل وصلتكم الفاتورة رقم {number} بقيمة {amount} من {business} (تاريخ الاستحقاق {due})؟ يسعدنا إعادة إرسالها. رابط الدفع: {link}",
    clear: "السلام عليكم {customer}، الفاتورة رقم {number} بقيمة {amount} من {business} متأخرة منذ 7 أيام. نرجو إفادتنا بموعد السداد. رابط الدفع: {link}. إذا تم السداد، يرجى الرد بكلمة \"تم\".",
    firm: "السلام عليكم {customer}، الفاتورة رقم {number} بقيمة {amount} من {business} كانت مستحقة بتاريخ {due} ولا تزال مفتوحة. نرجو السداد أو إبلاغنا بموعد الدفع. رابط الدفع: {link}",
    final: "السلام عليكم {customer}، هذا تذكير أخير من {business}: الفاتورة رقم {number} بقيمة {amount} متأخرة منذ 30 يوماً. نرجو السداد الآن أو التواصل معنا اليوم للاتفاق على الخطوات التالية. رابط الدفع: {link}",
    optOut: "لإيقاف الرسائل أرسل STOP",
    subject: "الفاتورة {number} من {business}: تذكير بالدفع",
  },
  hi: {
    pre_due: "नमस्ते {customer}, {business} की ओर से याद दिलाना: इनवॉइस {number} ({amount}) की देय तिथि {due} है। भुगतान करें: {link}",
    due: "नमस्ते {customer}, {business} का इनवॉइस {number} ({amount}) आज देय है। भुगतान करें: {link}। धन्यवाद!",
    check: "नमस्ते {customer}, क्या आपको {business} का इनवॉइस {number} ({amount}, देय तिथि {due}) मिल गया है? ज़रूरत हो तो हम दोबारा भेज सकते हैं। भुगतान करें: {link}",
    clear: "नमस्ते {customer}, {business} का इनवॉइस {number} ({amount}) 7 दिनों से बकाया है। कृपया बताएं कि भुगतान कब होगा। भुगतान करें: {link}। अगर भुगतान हो चुका है, तो बस \"paid\" लिखें।",
    firm: "नमस्ते {customer}, {business} का इनवॉइस {number} ({amount}) {due} को देय था और अभी भी बकाया है। कृपया भुगतान करें या भुगतान की तारीख बताएं। भुगतान करें: {link}",
    final: "नमस्ते {customer}, {business} की ओर से अंतिम अनुस्मारक: इनवॉइस {number} ({amount}) 30 दिनों से बकाया है। कृपया आज ही भुगतान करें या हमसे संपर्क करें। भुगतान करें: {link}",
    optOut: "बंद करने के लिए STOP लिखें।",
    subject: "{business} का इनवॉइस {number}: भुगतान अनुस्मारक",
  },
};

export function formatAmount(amountCents, currency, lang) {
  const locale = (LANGS[lang] || LANGS.en).locale;
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amountCents / 100);
  } catch {
    return `${(amountCents / 100).toFixed(2)} ${currency}`;
  }
}

export function formatDate(isoDate, lang) {
  const locale = (LANGS[lang] || LANGS.en).locale;
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
}

// Values in placeholder order, used both for local text and WhatsApp template parameters.
export function templateValues({ customer, business, invoice }) {
  const lang = LANGS[customer.lang] ? customer.lang : "en";
  return {
    customer: customer.name,
    business,
    number: invoice.number,
    amount: formatAmount(invoice.amount_cents, invoice.currency, lang),
    due: formatDate(invoice.due_date, lang),
    link: invoice.payment_url || "-",
  };
}

function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? String(values[k]) : m));
}

export function renderMessage({ stepKey, customer, business, invoice, channel }) {
  const lang = T[customer.lang] ? customer.lang : "en";
  const values = templateValues({ customer, business, invoice });
  let body = fill(T[lang][stepKey], values);
  if (channel === "whatsapp") body += "\n" + T[lang].optOut;
  return { lang, body, subject: fill(T[lang].subject, values), values };
}

export function rawTemplate(lang, stepKey) {
  return T[lang]?.[stepKey];
}
