import { createHash } from 'crypto';

export function createDeterministicUuid(input: string): string {
  const hex = createHash('sha256').update(input).digest('hex').slice(0, 32).split('');

  hex[12] = '5';
  const variant = (parseInt(hex[16], 16) & 0x3) | 0x8;
  hex[16] = variant.toString(16);

  return [
    hex.slice(0, 8).join(''),
    hex.slice(8, 12).join(''),
    hex.slice(12, 16).join(''),
    hex.slice(16, 20).join(''),
    hex.slice(20, 32).join(''),
  ].join('-');
}
