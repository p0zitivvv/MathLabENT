export interface AccessContactConfig {
  sellerName: string;
  priceText: string;
  telegramUrl: string;
  instagramUrl: string;
  whatsappUrl: string;
  email: string;
  phone: string;
}

export const ACCESS_CONTACT: AccessContactConfig = {
  sellerName: '',
  priceText: '',
  telegramUrl: 'https://t.me/l0wkeyboy',
  instagramUrl: 'https://instagram.com/alim_qwx',
  whatsappUrl: '',
  email: '',
  phone: '',
};

export function getAccessContactLink(): string | null {
  if (ACCESS_CONTACT.telegramUrl) return ACCESS_CONTACT.telegramUrl;
  if (ACCESS_CONTACT.whatsappUrl) return ACCESS_CONTACT.whatsappUrl;
  if (ACCESS_CONTACT.email) return `mailto:${ACCESS_CONTACT.email}`;
  if (ACCESS_CONTACT.phone) return `tel:${ACCESS_CONTACT.phone.replace(/[^\d+]/g, '')}`;
  return null;
}

export function hasAccessContact(): boolean {
  return Boolean(getAccessContactLink());
}
