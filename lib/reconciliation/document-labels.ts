// Document-type labels the product understands. This is a closed, general
// vocabulary: whole labels whose qualifier names the issuer or the tax status,
// never another role. It is not a dictionary of any party's own codes; a code
// such as "RV" or "TX-07" stays Unknown and is never guessed. The same words
// open a description only as a conflict check, never as evidence for a match.
export const DOCUMENT_LABELS = {
  Invoice:
    /(?:(?:ap |tax |vendor |supplier |purchase )?(?:invoice|invoice line)|ap tax invoice|(?:vendor |supplier )?bill|فاتور[ةه](?: (?:ضريبي[ةه]|مشتريات|شراء|مورد)(?: (?:[آا]جل[ةه]?|نقدي[ةه]?))?)?)/
      .source,
  'Credit Note':
    /(?:(?:ap |tax |vendor |supplier )?(?:credit note|credit memo)|(?:bill|vendor|supplier) credit|إشعار دائن|اشعار دائن)/
      .source,
  Payment:
    /(?:payment|receipt|supplier payment|vendor payment|bill payment|سند (?:صرف|قبض|دفع)|دفعة|سداد|دفع|قبض)/
      .source,
  Journal: /(?:journal|adjustment|journal entry|قيد|تسوية)/.source,
} as const;
