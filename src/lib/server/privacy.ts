const EMAIL = /[A-Z0-9._%+-]+@([A-Z0-9-]+\.)+[A-Z]{2,}/gi;
/** Built-in developer teams use invented addresses, so they stay readable. */
const SAMPLE_DOMAIN = "@briefly-ai.demo";

export function maskEmails(text: string): string {
  return text.replace(EMAIL, (email) =>
    email.toLowerCase().endsWith(SAMPLE_DOMAIN) ? email : `${email[0]}•••@•••`,
  );
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length < 4 ? "•••" : `•••••• ${digits.slice(-2)}`;
}

/** Returns a copy of a JSON value with email addresses and phone numbers hidden. */
export function maskContactDetails(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    if (!value) return value;
    return /phone|mobile/i.test(key) ? maskPhone(value) : maskEmails(value);
  }
  if (Array.isArray(value)) return value.map((item) => maskContactDetails(item, key));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, maskContactDetails(item, name)]),
    );
  }
  return value;
}
