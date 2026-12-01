# WhatsApp templates to submit for approval

Create one template per step and language in Meta Business Manager (WhatsApp Manager > Message templates).

- **Category:** Utility (payment reminder for an existing transaction)
- **Name:** `paynudge_<step>` (for example `paynudge_clear`), the same name for every language
- **Language:** the code shown below
- **Body:** copy the text exactly. Variables must stay in this order: {{1}} = customer, {{2}} = business, {{3}} = number, {{4}} = amount, {{5}} = due, {{6}} = link
- **Footer (optional):** the opt-out line

Meta must approve every template before it can be sent outside a 24-hour chat window. Keep the wording polite and transactional, with no marketing.

## paynudge_pre_due (-3 days from due date)

**English** (`en`)

> Hi {{1}}, a friendly reminder from {{2}}: invoice {{3}} for {{4}} is due on {{5}}. Pay here: {{6}}

**Deutsch** (`de`)

> Guten Tag {{1}}, eine freundliche Erinnerung von {{2}}: Die Rechnung {{3}} über {{4}} ist am {{5}} fällig. Bezahlen: {{6}}

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}} থেকে একটি স্মরণ: ইনভয়েস {{3}} ({{4}}) পরিশোধের শেষ তারিখ {{5}}। পেমেন্ট: {{6}}

**العربية** (`ar`)

> السلام عليكم {{1}}، تذكير ودي من {{2}}: الفاتورة رقم {{3}} بقيمة {{4}} مستحقة بتاريخ {{5}}. رابط الدفع: {{6}}

**हिन्दी** (`hi`)

> नमस्ते {{1}}, {{2}} की ओर से याद दिलाना: इनवॉइस {{3}} ({{4}}) की देय तिथि {{5}} है। भुगतान करें: {{6}}

## paynudge_due (0 days from due date)

**English** (`en`)

> Hi {{1}}, invoice {{3}} for {{4}} from {{2}} is due today. Pay here: {{6}}. Thank you!

**Deutsch** (`de`)

> Guten Tag {{1}}, die Rechnung {{3}} über {{4}} von {{2}} ist heute fällig. Bezahlen: {{6}}. Vielen Dank!

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}}-এর ইনভয়েস {{3}} ({{4}}) আজ পরিশোধের শেষ দিন। পেমেন্ট: {{6}}। ধন্যবাদ!

**العربية** (`ar`)

> السلام عليكم {{1}}، الفاتورة رقم {{3}} بقيمة {{4}} من {{2}} مستحقة اليوم. رابط الدفع: {{6}}. شكراً لكم.

**हिन्दी** (`hi`)

> नमस्ते {{1}}, {{2}} का इनवॉइस {{3}} ({{4}}) आज देय है। भुगतान करें: {{6}}। धन्यवाद!

## paynudge_check (+3 days from due date)

**English** (`en`)

> Hi {{1}}, just checking that you received invoice {{3}} for {{4}} from {{2}} (due {{5}}). Happy to resend it. Pay here: {{6}}

**Deutsch** (`de`)

> Guten Tag {{1}}, ist die Rechnung {{3}} über {{4}} von {{2}} (fällig am {{5}}) bei Ihnen angekommen? Wir senden sie gerne erneut. Bezahlen: {{6}}

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}}-এর ইনভয়েস {{3}} ({{4}}, শেষ তারিখ {{5}}) কি আপনি পেয়েছেন? প্রয়োজনে আবার পাঠাতে পারি। পেমেন্ট: {{6}}

**العربية** (`ar`)

> السلام عليكم {{1}}، هل وصلتكم الفاتورة رقم {{3}} بقيمة {{4}} من {{2}} (تاريخ الاستحقاق {{5}})؟ يسعدنا إعادة إرسالها. رابط الدفع: {{6}}

**हिन्दी** (`hi`)

> नमस्ते {{1}}, क्या आपको {{2}} का इनवॉइस {{3}} ({{4}}, देय तिथि {{5}}) मिल गया है? ज़रूरत हो तो हम दोबारा भेज सकते हैं। भुगतान करें: {{6}}

## paynudge_clear (+7 days from due date)

**English** (`en`)

> Hi {{1}}, invoice {{3}} for {{4}} from {{2}} is now 7 days overdue. Could you let us know when it will be paid? Pay here: {{6}}. If you have already paid, just reply "paid".

**Deutsch** (`de`)

> Guten Tag {{1}}, die Rechnung {{3}} über {{4}} von {{2}} ist seit 7 Tagen überfällig. Dürfen wir Sie um einen Zahlungstermin bitten? Bezahlen: {{6}}. Falls bereits bezahlt, antworten Sie einfach „bezahlt“.

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}}-এর ইনভয়েস {{3}} ({{4}}) ৭ দিন ধরে বকেয়া আছে। কবে পরিশোধ করতে পারবেন, একটু জানাবেন? পেমেন্ট: {{6}}। ইতিমধ্যে দিয়ে থাকলে শুধু "paid" লিখে উত্তর দিন।

**العربية** (`ar`)

> السلام عليكم {{1}}، الفاتورة رقم {{3}} بقيمة {{4}} من {{2}} متأخرة منذ 7 أيام. نرجو إفادتنا بموعد السداد. رابط الدفع: {{6}}. إذا تم السداد، يرجى الرد بكلمة "تم".

**हिन्दी** (`hi`)

> नमस्ते {{1}}, {{2}} का इनवॉइस {{3}} ({{4}}) 7 दिनों से बकाया है। कृपया बताएं कि भुगतान कब होगा। भुगतान करें: {{6}}। अगर भुगतान हो चुका है, तो बस "paid" लिखें।

## paynudge_firm (+14 days from due date)

**English** (`en`)

> Hello {{1}}, invoice {{3}} for {{4}} from {{2}} was due on {{5}} and is still open. Please arrange payment or reply with a payment date. Pay here: {{6}}

**Deutsch** (`de`)

> Guten Tag {{1}}, die Rechnung {{3}} über {{4}} von {{2}} war am {{5}} fällig und ist weiterhin offen. Bitte veranlassen Sie die Zahlung oder nennen Sie uns einen Zahlungstermin. Bezahlen: {{6}}

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}}-এর ইনভয়েস {{3}} ({{4}}) এর শেষ তারিখ ছিল {{5}}, এখনও বকেয়া আছে। অনুগ্রহ করে পরিশোধ করুন অথবা একটি তারিখ জানান। পেমেন্ট: {{6}}

**العربية** (`ar`)

> السلام عليكم {{1}}، الفاتورة رقم {{3}} بقيمة {{4}} من {{2}} كانت مستحقة بتاريخ {{5}} ولا تزال مفتوحة. نرجو السداد أو إبلاغنا بموعد الدفع. رابط الدفع: {{6}}

**हिन्दी** (`hi`)

> नमस्ते {{1}}, {{2}} का इनवॉइस {{3}} ({{4}}) {{5}} को देय था और अभी भी बकाया है। कृपया भुगतान करें या भुगतान की तारीख बताएं। भुगतान करें: {{6}}

## paynudge_final (+30 days from due date)

**English** (`en`)

> Hello {{1}}, this is a final reminder from {{2}}: invoice {{3}} for {{4}} is 30 days overdue. Please pay now or contact us today to agree on next steps. Pay here: {{6}}

**Deutsch** (`de`)

> Guten Tag {{1}}, dies ist eine letzte Erinnerung von {{2}}: Die Rechnung {{3}} über {{4}} ist seit 30 Tagen überfällig. Bitte zahlen Sie umgehend oder kontaktieren Sie uns heute, um das weitere Vorgehen abzustimmen. Bezahlen: {{6}}

**বাংলা** (`bn`)

> আসসালামু আলাইকুম {{1}}, {{2}} থেকে শেষ স্মরণ: ইনভয়েস {{3}} ({{4}}) ৩০ দিন ধরে বকেয়া। অনুগ্রহ করে আজই পরিশোধ করুন অথবা আমাদের সাথে যোগাযোগ করুন। পেমেন্ট: {{6}}

**العربية** (`ar`)

> السلام عليكم {{1}}، هذا تذكير أخير من {{2}}: الفاتورة رقم {{3}} بقيمة {{4}} متأخرة منذ 30 يوماً. نرجو السداد الآن أو التواصل معنا اليوم للاتفاق على الخطوات التالية. رابط الدفع: {{6}}

**हिन्दी** (`hi`)

> नमस्ते {{1}}, {{2}} की ओर से अंतिम अनुस्मारक: इनवॉइस {{3}} ({{4}}) 30 दिनों से बकाया है। कृपया आज ही भुगतान करें या हमसे संपर्क करें। भुगतान करें: {{6}}
