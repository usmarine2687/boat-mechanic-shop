export function formatPhoneNumber(value?: string | null): string {
  const phone = value?.trim() ?? '';
  const enteredDigits = phone.replace(/\D/g, '');
  const digits = enteredDigits.length === 11 && enteredDigits.startsWith('1')
    ? enteredDigits.slice(1)
    : enteredDigits;
  if (digits.length !== 10) return phone;
  return `(${digits.slice(0, 3)})${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function formatPhoneInput(value: string): string {
  const enteredDigits = value.replace(/\D/g, '');
  const digits = enteredDigits.length === 11 && enteredDigits.startsWith('1')
    ? enteredDigits.slice(1)
    : enteredDigits.slice(0, 10);
  if (!digits) return '';
  if (digits.length <= 3) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 3)})${digits.slice(3)}`;
  return `(${digits.slice(0, 3)})${digits.slice(3, 6)}-${digits.slice(6)}`;
}
